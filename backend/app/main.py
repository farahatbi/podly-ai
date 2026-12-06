import asyncio
import hmac
import io
import json
import time
import uuid
import zipfile

import httpx
from pathlib import Path
from typing import Any, Optional

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel

from .config import (
    AUDIO_DIR,
    CLIPS_DIR,
    ENV_PATH,
    SUBTITLES_DIR,
    THUMBNAILS_DIR,
    UPLOADS_DIR,
    settings,
)
from .database import get_conn, init_db, row_to_dict, utc_now
from .services.ai_pipeline import (
    AIConfigError,
    chat_with_agent,
    discover_chat,
    generate_clip_hooks,
    get_ai_status,
    select_highlights,
    transcribe_audio,
)
from .services.media import (
    build_ass_subtitles,
    extract_audio_for_whisper,
    extract_thumbnail,
    get_ffmpeg_exe,
    probe_media,
    render_clip,
)
from .services.discovery import search_music, search_podcasts

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".mp3", ".wav"}

app = FastAPI(title="Podly AI Backend", version="1.0.0")


class AccessCodeLogin(BaseModel):
    code: str


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/login")
def login_with_access_code(payload: AccessCodeLogin) -> dict[str, bool]:
    expected = settings.PODLY_ACCESS_CODE
    if not expected or not hmac.compare_digest(payload.code, expected):
        raise HTTPException(status_code=401, detail="Invalid access code")
    return {"authenticated": True}


@app.middleware("http")
async def require_shared_access_code(request: Request, call_next):
    expected = settings.PODLY_ACCESS_CODE
    if (
        not expected
        or request.method == "OPTIONS"
        or request.url.path in {"/api/health", "/api/auth/login"}
        or not request.url.path.startswith("/api/")
    ):
        return await call_next(request)

    supplied = request.headers.get("x-podly-access", "")
    if not supplied:
        supplied = request.query_params.get("access_code", "")
    if not hmac.compare_digest(supplied, expected):
        return JSONResponse(status_code=401, content={"detail": "Access code required"})
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if "*" in settings.CORS_ORIGINS else settings.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


# ---------- Pydantic Models ----------


class ProjectSettingsUpdate(BaseModel):
    title: Optional[str] = None
    caption_style: Optional[str] = None
    caption_font_size: Optional[int] = None
    aspect_ratio: Optional[str] = None
    target_platform: Optional[str] = None


class AnalyzeRequest(BaseModel):
    instruction: str = ""
    count: int = 4


class ClipUpdateRequest(BaseModel):
    title: Optional[str] = None
    start_time: Optional[float] = None
    end_time: Optional[float] = None
    captions: Optional[list[dict[str, Any]]] = None
    is_selected: Optional[bool] = None
    hooks: Optional[list[str]] = None
    social_title: Optional[str] = None
    social_description: Optional[str] = None
    hashtags: Optional[list[str]] = None


class ChatRequest(BaseModel):
    project_id: Optional[str] = None
    message: str


class ApiKeyUpdateRequest(BaseModel):
    provider: str  # "groq" | "openai" | "gemini" | "audd"
    api_key: str


# ---------- Helpers ----------


def _get_project_or_404(project_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    project = row_to_dict(row)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


def _get_project_clips(project_id: str) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM clips WHERE project_id = ? ORDER BY clip_index ASC",
            (project_id,),
        ).fetchall()
    return [row_to_dict(r) for r in rows if r is not None]


def _update_project(project_id: str, **fields: Any) -> None:
    if not fields:
        return
    fields["updated_at"] = utc_now()
    cols = ", ".join(f"{k} = ?" for k in fields.keys())
    vals = list(fields.values()) + [project_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE projects SET {cols} WHERE id = ?", vals)


def _insert_chat_message(
    project_id: Optional[str],
    role: str,
    content: str,
    attachment: Optional[dict] = None,
    action: Optional[dict] = None,
) -> dict[str, Any]:
    msg_id = str(uuid.uuid4())
    now = utc_now()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO chat_messages (id, project_id, role, content, attachment_json, action_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg_id,
                project_id,
                role,
                content,
                json.dumps(attachment) if attachment else None,
                json.dumps(action) if action else None,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM chat_messages WHERE id = ?", (msg_id,)).fetchone()
    return row_to_dict(row)  # type: ignore


# ---------- Background Workers ----------


def _run_analysis_pipeline(project_id: str, instruction: str, count: int) -> None:
    started = time.perf_counter()
    try:
        project = _get_project_or_404(project_id)
        source_path = Path(project["source_path"])

        # Step 1: Extract audio if not already transcribed
        transcript = project.get("transcript_json")
        if not transcript:
            _update_project(
                project_id,
                status="transcribing",
                progress_message="Extracting audio with FFmpeg...",
                error_message=None,
            )
            audio_path = AUDIO_DIR / f"{project_id}.mp3"
            if not audio_path.exists():
                extract_audio_for_whisper(source_path, audio_path)

            _update_project(
                project_id,
                status="transcribing",
                progress_message="Transcribing speech with Whisper...",
            )
            transcript = transcribe_audio(audio_path)
            _update_project(project_id, transcript_json=json.dumps(transcript))

        # Step 2: Analyze transcript with LLM
        _update_project(
            project_id,
            status="analyzing",
            progress_message="Analyzing transcript for top engaging moments...",
        )
        highlights = select_highlights(
            transcript_segments=transcript,
            duration=float(project["duration_seconds"]),
            user_instruction=instruction,
            target_platform=project["target_platform"],
            count=count,
        )

        # Save 4 clips in SQLite for user review
        now = utc_now()
        with get_conn() as conn:
            conn.execute("DELETE FROM clips WHERE project_id = ?", (project_id,))
            for h in highlights:
                clip_id = str(uuid.uuid4())
                conn.execute(
                    """
                    INSERT INTO clips (
                        id, project_id, clip_index, title, hook_reason, category,
                        start_time, end_time, duration, captions_json,
                        is_selected, hooks_json, social_title, social_description, hashtags_json,
                        status, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 'pending_review', ?)
                    """,
                    (
                        clip_id,
                        project_id,
                        h["clip_index"],
                        h["title"],
                        h["hook_reason"],
                        h["category"],
                        h["start_time"],
                        h["end_time"],
                        h["duration"],
                        json.dumps(h["captions"]),
                        json.dumps(h.get("hooks", [])),
                        h.get("social_title", h["title"]),
                        h.get("social_description", h["hook_reason"]),
                        json.dumps(h.get("hashtags", [])),
                        now,
                    ),
                )

        elapsed = round(time.perf_counter() - started, 2)
        _update_project(
            project_id,
            status="review_ready",
            progress_message="4 engaging moments identified. Review and export clips.",
            processing_time_seconds=round(float(project["processing_time_seconds"]) + elapsed, 2),
        )
    except Exception as exc:
        _update_project(
            project_id,
            status="error",
            progress_message="Analysis failed",
            error_message=str(exc),
        )


def _render_single_clip_sync(project: dict[str, Any], clip: dict[str, Any]) -> None:
    source_path = Path(project["source_path"])
    probe = probe_media(source_path)

    dimensions = {
        "9:16": (1080, 1920),
        "1:1": (1080, 1080),
        "16:9": (1920, 1080),
    }
    w, h = dimensions.get(project["aspect_ratio"], (1080, 1920))

    clip_id = clip["id"]
    sub_path = SUBTITLES_DIR / f"{clip_id}.ass"
    out_video = CLIPS_DIR / f"{clip_id}.mp4"
    out_thumb = THUMBNAILS_DIR / f"{clip_id}.jpg"

    captions = clip.get("captions_json") or []
    build_ass_subtitles(
        captions=captions,
        clip_start=float(clip["start_time"]),
        style_name=project["caption_style"],
        font_size=int(project["caption_font_size"]),
        width=w,
        height=h,
        output_path=sub_path,
    )

    render_clip(
        source_path=source_path,
        output_path=out_video,
        subtitle_path=sub_path,
        start_time=float(clip["start_time"]),
        end_time=float(clip["end_time"]),
        aspect_ratio=project["aspect_ratio"],
        has_video=probe["has_video"],
        source_width=probe["width"],
        source_height=probe["height"],
    )

    extract_thumbnail(
        source_path=out_video,
        output_path=out_thumb,
        timestamp=min(1.0, float(clip["duration"]) * 0.3),
        has_video=True,
    )

    with get_conn() as conn:
        conn.execute(
            """
            UPDATE clips SET video_path = ?, thumbnail_path = ?, status = 'completed'
            WHERE id = ?
            """,
            (str(out_video), str(out_thumb) if out_thumb.exists() else None, clip_id),
        )


def _run_render_pipeline(project_id: str) -> None:
    started = time.perf_counter()
    try:
        project = _get_project_or_404(project_id)
        clips = [c for c in _get_project_clips(project_id) if c.get("is_selected", 1)]
        if not clips:
            raise RuntimeError("No clips selected to render. Select at least one moment.")

        total = len(clips)
        for idx, clip in enumerate(clips, start=1):
            _update_project(
                project_id,
                status="rendering",
                progress_message=f"Rendering clip {idx} of {total} ({project['aspect_ratio']})...",
            )
            with get_conn() as conn:
                conn.execute("UPDATE clips SET status = 'rendering' WHERE id = ?", (clip["id"],))
            _render_single_clip_sync(project, clip)

        elapsed = round(time.perf_counter() - started, 2)
        _update_project(
            project_id,
            status="completed",
            progress_message=f"All {total} clips rendered and ready to download.",
            processing_time_seconds=round(float(project["processing_time_seconds"]) + elapsed, 2),
        )
    except Exception as exc:
        _update_project(
            project_id,
            status="error",
            progress_message="Rendering failed",
            error_message=str(exc),
        )


# ---------- Routes ----------


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok"}


@app.get("/api/status")
def system_status() -> dict[str, Any]:
    settings.reload()
    ffmpeg_ok = False
    ffmpeg_path = ""
    try:
        ffmpeg_path = get_ffmpeg_exe()
        ffmpeg_ok = bool(ffmpeg_path)
    except Exception:
        ffmpeg_ok = False

    ai = get_ai_status()
    return {
        "ffmpeg_ready": ffmpeg_ok,
        "ffmpeg_binary": Path(ffmpeg_path).name if ffmpeg_path else None,
        "audd_configured": bool(settings.AUDD_API_TOKEN),
        **ai,
    }


@app.post("/api/settings/keys")
def save_api_key(body: ApiKeyUpdateRequest) -> dict[str, Any]:
    provider_map = {
        "groq": "GROQ_API_KEY",
        "openai": "OPENAI_API_KEY",
        "gemini": "GEMINI_API_KEY",
        "audd": "AUDD_API_TOKEN",
    }
    env_var = provider_map.get(body.provider.lower().strip())
    if not env_var:
        raise HTTPException(
            status_code=400,
            detail="Invalid provider. Choose groq, openai, gemini, or audd.",
        )
    key_val = body.api_key.strip()
    if not key_val:
        raise HTTPException(status_code=400, detail="API key cannot be empty.")

    # Read existing .env or .env.example as template
    template_path = ENV_PATH if ENV_PATH.exists() else ENV_PATH.parent / ".env.example"
    lines = (
        template_path.read_text(encoding="utf-8").splitlines()
        if template_path.exists()
        else []
    )

    updated = False
    new_lines = []
    for line in lines:
        if line.strip().startswith(f"{env_var}="):
            new_lines.append(f"{env_var}={key_val}")
            updated = True
        else:
            new_lines.append(line)
    if not updated:
        new_lines.append(f"{env_var}={key_val}")

    ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    settings.reload()
    return system_status()


@app.get("/api/stats")
def dashboard_stats() -> dict[str, Any]:
    with get_conn() as conn:
        total_projects = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
        clips_generated = conn.execute(
            "SELECT COUNT(*) FROM clips WHERE status = 'completed'"
        ).fetchone()[0]
        total_time = conn.execute(
            "SELECT COALESCE(SUM(processing_time_seconds), 0) FROM projects"
        ).fetchone()[0]
    return {
        "total_projects": int(total_projects),
        "clips_generated": int(clips_generated),
        "processing_time_seconds": round(float(total_time), 1),
    }


@app.get("/api/projects")
def list_projects(q: Optional[str] = None, status: Optional[str] = None) -> list[dict[str, Any]]:
    query = "SELECT * FROM projects WHERE 1=1"
    params: list[Any] = []
    if q:
        query += " AND (LOWER(title) LIKE ? OR LOWER(source_filename) LIKE ?)"
        like = f"%{q.lower()}%"
        params.extend([like, like])
    if status and status != "all":
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY created_at DESC"

    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
        results = []
        for row in rows:
            p = row_to_dict(row)
            if p:
                clip_count = conn.execute(
                    "SELECT COUNT(*) FROM clips WHERE project_id = ?", (p["id"],)
                ).fetchone()[0]
                p["clip_count"] = int(clip_count)
                results.append(p)
    return results


@app.post("/api/projects/upload")
async def upload_podcast(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    target_platform: str = Form("TikTok"),
) -> dict[str, Any]:
    filename = file.filename or "podcast.mp4"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Allowed: MP4, MOV, MP3, WAV.",
        )

    project_id = str(uuid.uuid4())
    dest_path = UPLOADS_DIR / f"{project_id}{ext}"

    total_bytes = 0
    with open(dest_path, "wb") as out:
        while chunk := await file.read(1024 * 1024):
            total_bytes += len(chunk)
            out.write(chunk)

    try:
        probe = probe_media(dest_path)
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"Could not read media file: {exc}")

    thumb_path = THUMBNAILS_DIR / f"{project_id}.jpg"
    extracted_thumb = extract_thumbnail(
        source_path=dest_path,
        output_path=thumb_path,
        timestamp=min(2.0, max(0.2, probe["duration_seconds"] * 0.15)),
        has_video=probe["has_video"],
    )

    clean_title = (title or Path(filename).stem).strip() or "Untitled Podcast"
    now = utc_now()

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO projects (
                id, title, source_filename, source_path, file_size,
                duration_seconds, media_type, status, progress_message,
                thumbnail_path, target_platform, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded', 'Uploaded and ready for AI analysis', ?, ?, ?, ?)
            """,
            (
                project_id,
                clean_title,
                filename,
                str(dest_path),
                total_bytes,
                probe["duration_seconds"],
                probe["media_type"],
                str(extracted_thumb) if extracted_thumb else None,
                target_platform,
                now,
                now,
            ),
        )

    project = _get_project_or_404(project_id)
    _insert_chat_message(
        project_id=project_id,
        role="assistant",
        content=(
            f"I've loaded **{clean_title}** ({probe['duration_seconds']:.1f}s, {probe['media_type']}). "
            "Tell me what moments to look for—like funniest moments, boldest hooks, or click **Analyze & Find 4 Clips** to start."
        ),
        attachment={
            "filename": filename,
            "file_size": total_bytes,
            "duration_seconds": probe["duration_seconds"],
            "media_type": probe["media_type"],
        },
    )
    return project


@app.get("/api/projects/{project_id}")
def get_project(project_id: str) -> dict[str, Any]:
    project = _get_project_or_404(project_id)
    project["clips"] = _get_project_clips(project_id)
    return project


@app.patch("/api/projects/{project_id}/settings")
def update_project_settings(project_id: str, body: ProjectSettingsUpdate) -> dict[str, Any]:
    _get_project_or_404(project_id)
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if "caption_font_size" in updates:
        updates["caption_font_size"] = max(24, min(96, int(updates["caption_font_size"])))
    _update_project(project_id, **updates)
    project = _get_project_or_404(project_id)
    project["clips"] = _get_project_clips(project_id)
    return project


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str) -> dict[str, Any]:
    project = _get_project_or_404(project_id)
    clips = _get_project_clips(project_id)

    # Clean up stored files
    for path_str in [project.get("source_path"), project.get("thumbnail_path")]:
        if path_str:
            Path(path_str).unlink(missing_ok=True)
    (AUDIO_DIR / f"{project_id}.mp3").unlink(missing_ok=True)

    for c in clips:
        for path_str in [c.get("video_path"), c.get("thumbnail_path")]:
            if path_str:
                Path(path_str).unlink(missing_ok=True)
        (SUBTITLES_DIR / f"{c['id']}.ass").unlink(missing_ok=True)

    with get_conn() as conn:
        conn.execute("DELETE FROM chat_messages WHERE project_id = ?", (project_id,))
        conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))

    return {"deleted": True, "id": project_id}


@app.post("/api/projects/{project_id}/analyze")
def analyze_project(
    project_id: str,
    background_tasks: BackgroundTasks,
    body: AnalyzeRequest = AnalyzeRequest(),
) -> dict[str, Any]:
    _get_project_or_404(project_id)
    ai_status = get_ai_status()
    if not ai_status["whisper_configured"] or not ai_status["llm_configured"]:
        raise HTTPException(
            status_code=400,
            detail=(
                "AI pipeline requires a configured Whisper and LLM provider. "
                "Add OPENAI_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY to backend/.env and restart the backend."
            ),
        )

    _update_project(
        project_id,
        status="transcribing",
        progress_message="Starting AI transcription & highlight analysis...",
        error_message=None,
    )
    background_tasks.add_task(_run_analysis_pipeline, project_id, body.instruction, body.count)
    return _get_project_or_404(project_id)


@app.post("/api/projects/{project_id}/render")
def render_project_clips(project_id: str, background_tasks: BackgroundTasks) -> dict[str, Any]:
    _get_project_or_404(project_id)
    clips = _get_project_clips(project_id)
    if not clips:
        raise HTTPException(status_code=400, detail="No clips found to render. Run analysis first.")

    _update_project(
        project_id,
        status="rendering",
        progress_message="Queued FFmpeg rendering for your clips...",
        error_message=None,
    )
    background_tasks.add_task(_run_render_pipeline, project_id)
    return _get_project_or_404(project_id)


@app.patch("/api/clips/{clip_id}")
def update_clip(clip_id: str, body: ClipUpdateRequest) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    clip = row_to_dict(row)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    updates: dict[str, Any] = {}
    if body.title is not None:
        updates["title"] = body.title.strip()
    start_t = body.start_time if body.start_time is not None else float(clip["start_time"])
    end_t = body.end_time if body.end_time is not None else float(clip["end_time"])
    if end_t <= start_t + 1.0:
        raise HTTPException(status_code=400, detail="End time must be at least 1s after start time.")
    updates["start_time"] = round(start_t, 2)
    updates["end_time"] = round(end_t, 2)
    updates["duration"] = round(end_t - start_t, 2)

    if body.captions is not None:
        updates["captions_json"] = json.dumps(body.captions)
    if body.is_selected is not None:
        updates["is_selected"] = 1 if body.is_selected else 0
    if body.hooks is not None:
        updates["hooks_json"] = json.dumps(body.hooks)
    if body.social_title is not None:
        updates["social_title"] = body.social_title.strip()
    if body.social_description is not None:
        updates["social_description"] = body.social_description.strip()
    if body.hashtags is not None:
        updates["hashtags_json"] = json.dumps(body.hashtags)

    cols = ", ".join(f"{k} = ?" for k in updates.keys())
    vals = list(updates.values()) + [clip_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE clips SET {cols} WHERE id = ?", vals)
        updated = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    return row_to_dict(updated)  # type: ignore


@app.post("/api/clips/{clip_id}/hooks")
def regenerate_clip_hooks(clip_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    clip = row_to_dict(row)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    project = _get_project_or_404(clip["project_id"])
    try:
        generated = generate_clip_hooks(
            clip_title=clip["title"],
            captions=clip.get("captions_json") or [],
            target_platform=project["target_platform"],
        )
    except AIConfigError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate hooks: {exc}")

    with get_conn() as conn:
        conn.execute(
            """
            UPDATE clips
            SET hooks_json = ?, social_title = ?, social_description = ?, hashtags_json = ?
            WHERE id = ?
            """,
            (
                json.dumps(generated["hooks"]),
                generated["social_title"],
                generated["social_description"],
                json.dumps(generated["hashtags"]),
                clip_id,
            ),
        )
        updated = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    return row_to_dict(updated)  # type: ignore


@app.post("/api/clips/{clip_id}/regenerate")
def regenerate_clip(clip_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    clip = row_to_dict(row)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    project = _get_project_or_404(clip["project_id"])
    try:
        _render_single_clip_sync(project, clip)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to regenerate clip: {exc}")

    with get_conn() as conn:
        updated = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    return row_to_dict(updated)  # type: ignore


# ---------- Media Streaming & Downloads ----------


@app.get("/api/media/project-thumbnail/{project_id}")
def get_project_thumbnail(project_id: str):
    project = _get_project_or_404(project_id)
    thumb = project.get("thumbnail_path")
    if not thumb or not Path(thumb).exists():
        raise HTTPException(status_code=404, detail="Thumbnail not found")
    return FileResponse(thumb, media_type="image/jpeg")


@app.get("/api/media/project-source/{project_id}")
def get_project_source(project_id: str):
    project = _get_project_or_404(project_id)
    src = project.get("source_path")
    if not src or not Path(src).exists():
        raise HTTPException(status_code=404, detail="Source media not found")
    ext = Path(src).suffix.lower()
    mime_map = {
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
    }
    return FileResponse(src, media_type=mime_map.get(ext, "application/octet-stream"))


@app.get("/api/media/clip-thumbnail/{clip_id}")
def get_clip_thumbnail(clip_id: str):
    with get_conn() as conn:
        row = conn.execute("SELECT thumbnail_path FROM clips WHERE id = ?", (clip_id,)).fetchone()
    if not row or not row["thumbnail_path"] or not Path(row["thumbnail_path"]).exists():
        raise HTTPException(status_code=404, detail="Clip thumbnail not found")
    return FileResponse(row["thumbnail_path"], media_type="image/jpeg")


@app.get("/api/media/clip-video/{clip_id}")
def get_clip_video(clip_id: str, download: bool = False):
    with get_conn() as conn:
        row = conn.execute("SELECT video_path, title FROM clips WHERE id = ?", (clip_id,)).fetchone()
    if not row or not row["video_path"] or not Path(row["video_path"]).exists():
        raise HTTPException(status_code=404, detail="Rendered clip video not found")
    safe_name = "".join(ch if ch.isalnum() or ch in (" ", "-", "_") else "_" for ch in row["title"]).strip()
    filename = f"{safe_name or clip_id}.mp4"
    headers = {"Content-Disposition": f'attachment; filename="{filename}"'} if download else {}
    return FileResponse(row["video_path"], media_type="video/mp4", headers=headers)


@app.get("/api/projects/{project_id}/download-all")
def download_all_clips(project_id: str):
    project = _get_project_or_404(project_id)
    clips = _get_project_clips(project_id)
    completed = [c for c in clips if c.get("video_path") and Path(c["video_path"]).exists()]
    if not completed:
        raise HTTPException(status_code=400, detail="No rendered clips available to download.")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for c in completed:
            safe_title = "".join(
                ch if ch.isalnum() or ch in (" ", "-", "_") else "_" for ch in c["title"]
            ).strip()
            arcname = f"clip_{c['clip_index']}_{safe_title or c['id']}.mp4"
            zf.write(c["video_path"], arcname=arcname)
    buf.seek(0)

    zip_name = f"{project['title'].replace(' ', '_')}_clips.zip"
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{zip_name}"'},
    )


class DiscoverChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    mode: str = "all"
    mood: Optional[str] = None


class FavoriteCreateRequest(BaseModel):
    kind: str
    title: str
    creator: str
    url: str
    source: str
    artwork_url: str = ""
    preview_url: str = ""
    duration_label: str = ""
    reason: str = ""


class PlaylistCreateRequest(BaseModel):
    title: str
    mood: str
    items: list[dict[str, Any]]


@app.get("/api/discover/sessions")
def list_discover_sessions() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM discover_sessions ORDER BY updated_at DESC"
        ).fetchall()
    return [row_to_dict(r) for r in rows if r is not None]


@app.get("/api/discover/sessions/{session_id}")
def get_discover_session_messages(session_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        sess = conn.execute(
            "SELECT * FROM discover_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not sess:
            raise HTTPException(status_code=404, detail="Conversation not found")
        rows = conn.execute(
            "SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at ASC",
            (f"discover:{session_id}",),
        ).fetchall()
    return {
        "session": row_to_dict(sess),
        "messages": [row_to_dict(r) for r in rows if r is not None],
    }


@app.delete("/api/discover/sessions/{session_id}")
def delete_discover_session(session_id: str) -> dict[str, bool]:
    with get_conn() as conn:
        conn.execute(
            "DELETE FROM chat_messages WHERE project_id = ?",
            (f"discover:{session_id}",),
        )
        conn.execute("DELETE FROM discover_sessions WHERE id = ?", (session_id,))
    return {"deleted": True}


@app.get("/api/discover/favorites")
def list_discover_favorites() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM discover_favorites ORDER BY created_at DESC"
        ).fetchall()
    return [row_to_dict(r) for r in rows if r is not None]


@app.post("/api/discover/favorites")
def add_discover_favorite(body: FavoriteCreateRequest) -> dict[str, Any]:
    fav_id = str(uuid.uuid4())
    now = utc_now()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT * FROM discover_favorites WHERE item_key = ?", (body.url,)
        ).fetchone()
        if existing:
            return row_to_dict(existing)  # type: ignore
        conn.execute(
            """
            INSERT INTO discover_favorites (
                id, item_key, kind, title, creator, url, source,
                artwork_url, preview_url, duration_label, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fav_id,
                body.url,
                body.kind,
                body.title,
                body.creator,
                body.url,
                body.source,
                body.artwork_url,
                body.preview_url,
                body.duration_label,
                body.reason,
                now,
            ),
        )


        row = conn.execute(
            "SELECT * FROM discover_favorites WHERE id = ?", (fav_id,)
        ).fetchone()
    return row_to_dict(row)  # type: ignore


@app.post("/api/music/identify")
async def identify_music(file: UploadFile = File(...)) -> dict[str, Any]:
    """Recognize a short user-recorded audio sample with AudD."""
    settings.reload()
    if not settings.AUDD_API_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="Configure AUDD_API_TOKEN dans Source IA pour identifier une musique.",
        )
    if file.content_type and not file.content_type.lower().startswith("audio/"):
        raise HTTPException(status_code=415, detail="Le fichier reçu n’est pas un extrait audio.")

    raw_audio = await file.read(5_000_001)
    if not raw_audio:
        raise HTTPException(status_code=400, detail="Aucun son n’a été enregistré.")
    if len(raw_audio) > 5_000_000:
        raise HTTPException(status_code=413, detail="L’extrait audio dépasse la taille autorisée.")

    try:
        process = await asyncio.create_subprocess_exec(
            get_ffmpeg_exe(),
            "-hide_banner", "-loglevel", "error",
            "-i", "pipe:0", "-t", "12", "-vn",
            "-ac", "1", "-ar", "44100", "-acodec", "pcm_s16le",
            "-f", "wav", "pipe:1",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        wav_audio, ffmpeg_error = await asyncio.wait_for(process.communicate(raw_audio), timeout=20)
    except asyncio.TimeoutError as exc:
        if "process" in locals() and process.returncode is None:
            process.kill()
            await process.wait()
        raise HTTPException(status_code=408, detail="La préparation de l’extrait a pris trop de temps.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Impossible de préparer l’extrait audio.") from exc
    if process.returncode != 0 or not wav_audio:
        raise HTTPException(status_code=400, detail="Le navigateur n’a pas fourni un extrait audio lisible.")

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                "https://api.audd.io/",
                data={"api_token": settings.AUDD_API_TOKEN, "return": "apple_music,spotify,deezer"},
                files={"file": ("podly-capture.wav", wav_audio, "audio/wav")},
            )
            response.raise_for_status()
            payload = response.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="AudD met trop de temps à identifier l’extrait. Réessaie.") from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Le service AudD est momentanément indisponible.") from exc

    if payload.get("status") != "success":
        raise HTTPException(status_code=502, detail="AudD n’a pas pu traiter cet extrait. Réessaie avec un son plus clair.")
    result = payload.get("result")
    if not isinstance(result, dict):
        return {"matched": False, "message": "Aucune musique reconnue. Essaie un extrait plus clair."}

    metadata = result.get("external_metadata") or {}
    apple = result.get("apple_music") or metadata.get("apple_music") or {}
    apple_track = apple.get("track") or apple
    apple_album = apple.get("album") or apple
    spotify = result.get("spotify") or metadata.get("spotify") or {}
    spotify_track = spotify.get("track") or spotify
    spotify_link = (spotify_track.get("external_urls") or {}).get("spotify")
    deezer = result.get("deezer") or metadata.get("deezer") or {}
    deezer_track = deezer.get("track") or deezer
    artwork = (apple_album.get("artwork") or {}).get("url") or (deezer_track.get("album") or {}).get("cover") or ""
    if artwork:
        artwork = artwork.replace("{w}", "300").replace("{h}", "300")
    return {
        "matched": True,
        "title": result.get("title") or apple_track.get("name") or "Titre inconnu",
        "artist": result.get("artist") or apple_track.get("artistName") or apple_album.get("artistName") or "Artiste inconnu",
        "album": result.get("album") or apple_track.get("albumName") or apple_album.get("name") or "",
        "release_date": result.get("release_date") or apple_track.get("releaseDate") or "",
        "artwork_url": artwork,
        "song_link": result.get("song_link") or apple_track.get("url") or spotify_link or deezer_track.get("link") or "",
        "source": "AudD",
    }


@app.get("/api/discover/explore")
def explore_discover(kind: str, q: str, limit: int = 8) -> list[dict[str, Any]]:
    """Return real music or podcast recommendations for the Explore shelves."""
    normalized_kind = kind.strip().lower()
    query = q.strip()
    if normalized_kind not in {"music", "podcast"}:
        raise HTTPException(status_code=400, detail="kind must be music or podcast")
    if not query:
        raise HTTPException(status_code=400, detail="q must not be empty")
    bounded_limit = max(1, min(limit, 12))
    if normalized_kind == "music":
        return search_music(query, limit=bounded_limit)
    return search_podcasts(query, limit=bounded_limit)


@app.delete("/api/discover/favorites/{fav_id}")
def delete_discover_favorite(fav_id: str) -> dict[str, bool]:
    with get_conn() as conn:
        conn.execute("DELETE FROM discover_favorites WHERE id = ?", (fav_id,))
    return {"deleted": True}


@app.get("/api/discover/playlists")
def list_discover_playlists() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM discover_playlists ORDER BY created_at DESC"
        ).fetchall()
    playlists = []
    for row in rows:
        item = row_to_dict(row)
        if not item:
            continue
        try:
            item["items"] = json.loads(item.pop("items_json"))
        except (TypeError, json.JSONDecodeError):
            item["items"] = []
        playlists.append(item)
    return playlists


@app.post("/api/discover/playlists")
def save_discover_playlist(body: PlaylistCreateRequest) -> dict[str, Any]:
    items = [
        item for item in body.items
        if isinstance(item, dict) and item.get("url") and item.get("kind") == "music"
    ]
    if not items:
        raise HTTPException(status_code=400, detail="La playlist doit contenir au moins un morceau valide.")
    playlist_id = str(uuid.uuid4())
    created_at = utc_now()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO discover_playlists (id, title, mood, items_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (playlist_id, body.title.strip()[:80] or "Ma playlist", body.mood.strip()[:40], json.dumps(items), created_at),
        )
        row = conn.execute(
            "SELECT * FROM discover_playlists WHERE id = ?", (playlist_id,)
        ).fetchone()
    result = row_to_dict(row)
    if not result:
        raise HTTPException(status_code=500, detail="Impossible d’enregistrer la playlist.")
    result["items"] = json.loads(result.pop("items_json"))
    return result


@app.delete("/api/discover/playlists/{playlist_id}")
def delete_discover_playlist(playlist_id: str) -> dict[str, bool]:
    with get_conn() as conn:
        conn.execute("DELETE FROM discover_playlists WHERE id = ?", (playlist_id,))
    return {"deleted": True}


@app.get("/api/discover/chat")
def get_discover_history(session_id: Optional[str] = None) -> list[dict[str, Any]]:
    pid = f"discover:{session_id}" if session_id else "discover"
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at ASC",
            (pid,),
        ).fetchall()
    return [row_to_dict(r) for r in rows if r is not None]


@app.delete("/api/discover/chat")
def clear_discover_history() -> dict[str, bool]:
    with get_conn() as conn:
        conn.execute("DELETE FROM chat_messages WHERE project_id = 'discover'")
    return {"cleared": True}


@app.post("/api/discover/chat")
def post_discover_chat(body: DiscoverChatRequest) -> dict[str, Any]:
    msg_text = body.message.strip()
    if not msg_text:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    now = utc_now()
    session_id = body.session_id
    if not session_id:
        session_id = str(uuid.uuid4())
        title = msg_text[:48].strip() + ("..." if len(msg_text) > 48 else "")
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO discover_sessions (id, title, mode, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (session_id, title, body.mode, now, now),
            )
    else:
        with get_conn() as conn:
            conn.execute(
                "UPDATE discover_sessions SET updated_at = ?, mode = ? WHERE id = ?",
                (now, body.mode, session_id),
            )

    pid = f"discover:{session_id}"
    _insert_chat_message(project_id=pid, role="user", content=msg_text)
    history = get_discover_history(session_id)

    try:
        res = discover_chat(
            history=history,
            user_message=msg_text,
            preferred_mode=body.mode,
        )
        reply = res["reply"]
        payload = {
            "recommendations": res.get("recommendations", []),
            "suggestions": res.get("suggestions", []),
            "playlist_mood": body.mood,
        }
    except AIConfigError as exc:
        reply = (
            f"Aucune clé API IA n'est configurée ({exc}). "
            "Clique sur « Configure Key » en haut à droite pour enregistrer ta clé localement dans backend/.env."
        )
        payload = {"recommendations": [], "suggestions": []}
    except Exception as exc:
        reply = f"Erreur lors de la recherche : {exc}"
        payload = {"recommendations": [], "suggestions": []}

    assistant_msg = _insert_chat_message(
        project_id=pid,
        role="assistant",
        content=reply,
        action=payload,
    )
    with get_conn() as conn:
        sess_row = conn.execute(
            "SELECT * FROM discover_sessions WHERE id = ?", (session_id,)
        ).fetchone()
    return {
        "session": row_to_dict(sess_row),
        "assistant_message": assistant_msg,
    }


# ---------- AI Agent Chat ----------


@app.get("/api/chat")
def get_chat_history(project_id: Optional[str] = None) -> list[dict[str, Any]]:
    with get_conn() as conn:
        if project_id:
            rows = conn.execute(
                "SELECT * FROM chat_messages WHERE project_id = ? ORDER BY created_at ASC",
                (project_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM chat_messages WHERE project_id IS NULL ORDER BY created_at ASC"
            ).fetchall()
    return [row_to_dict(r) for r in rows if r is not None]


@app.post("/api/chat")
def post_chat_message(body: ChatRequest, background_tasks: BackgroundTasks) -> dict[str, Any]:
    msg_text = body.message.strip()
    if not msg_text:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    project = _get_project_or_404(body.project_id) if body.project_id else None
    clips = _get_project_clips(body.project_id) if body.project_id else []

    _insert_chat_message(project_id=body.project_id, role="user", content=msg_text)
    history = get_chat_history(body.project_id)

    try:
        agent_res = chat_with_agent(history=history, user_message=msg_text, project=project, clips=clips)
        reply = agent_res["reply"]
        action = agent_res.get("action") or {"type": "none"}
    except AIConfigError as exc:
        reply = (
            f"I need an AI API key configured to process natural-language instructions. {exc} "
            "You can still upload podcasts, adjust caption/aspect settings in the studio, and test FFmpeg."
        )
        action = {"type": "none"}
    except Exception as exc:
        reply = f"I encountered an issue reaching the AI model: {exc}"
        action = {"type": "none"}

    # Execute structured action returned by the AI agent
    action_type = action.get("type", "none")
    if project and action_type == "update_settings":
        updates: dict[str, Any] = {}
        for field in ("caption_font_size", "caption_style", "aspect_ratio", "target_platform"):
            if action.get(field) is not None:
                updates[field] = action[field]
        if updates:
            _update_project(project["id"], **updates)
    elif project and action_type == "analyze_and_clip":
        ai_status = get_ai_status()
        if ai_status["whisper_configured"] and ai_status["llm_configured"]:
            _update_project(
                project["id"],
                status="transcribing",
                progress_message="Starting AI transcription & highlight analysis...",
                error_message=None,
            )
            background_tasks.add_task(
                _run_analysis_pipeline,
                project["id"],
                action.get("instruction") or msg_text,
                4,
            )
        else:
            reply += "\n\n(Note: Add OPENAI_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY in backend/.env to run Whisper + LLM analysis.)"
    elif project and action_type == "render_clips" and clips:
        _update_project(
            project["id"],
            status="rendering",
            progress_message="Rendering your 4 clips with FFmpeg...",
            error_message=None,
        )
        background_tasks.add_task(_run_render_pipeline, project["id"])

    assistant_msg = _insert_chat_message(
        project_id=body.project_id,
        role="assistant",
        content=reply,
        action=action,
    )

    updated_project = _get_project_or_404(body.project_id) if body.project_id else None
    updated_clips = _get_project_clips(body.project_id) if body.project_id else []
    return {
        "assistant_message": assistant_msg,
        "project": updated_project,
        "clips": updated_clips,
    }
