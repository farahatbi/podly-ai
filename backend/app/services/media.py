import re
import shutil
import subprocess
from pathlib import Path
from typing import Optional
import imageio_ffmpeg


def get_ffmpeg_exe() -> str:
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def _run_ffmpeg(args: list[str], timeout: int = 300) -> subprocess.CompletedProcess:
    exe = get_ffmpeg_exe()
    cmd = [exe, "-y", *args]
    return subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )


def probe_media(file_path: Path) -> dict:
    """Inspect media duration, dimensions, and whether it has a video stream."""
    exe = get_ffmpeg_exe()
    proc = subprocess.run(
        [exe, "-i", str(file_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
    )
    stderr = proc.stderr or ""

    duration_seconds = 0.0
    dur_match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", stderr)
    if dur_match:
        h, m, s = float(dur_match.group(1)), float(dur_match.group(2)), float(dur_match.group(3))
        duration_seconds = h * 3600 + m * 60 + s

    video_match = re.search(r"Stream\s+#\d+:\d+.*?Video:.*?,\s*(\d+)x(\d+)", stderr)
    has_video = video_match is not None
    width = int(video_match.group(1)) if video_match else 0
    height = int(video_match.group(2)) if video_match else 0

    return {
        "duration_seconds": round(duration_seconds, 2),
        "has_video": has_video,
        "media_type": "video" if has_video else "audio",
        "width": width,
        "height": height,
    }


def extract_audio_for_whisper(source_path: Path, output_path: Path) -> Path:
    """Extract 16kHz mono MP3 audio suitable for Whisper transcription."""
    proc = _run_ffmpeg(
        [
            "-i",
            str(source_path),
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "64k",
            str(output_path),
        ],
        timeout=300,
    )
    if proc.returncode != 0 or not output_path.exists():
        raise RuntimeError(f"FFmpeg audio extraction failed: {proc.stderr[-500:]}")
    return output_path


def extract_thumbnail(
    source_path: Path,
    output_path: Path,
    timestamp: float = 1.5,
    has_video: bool = True,
) -> Optional[Path]:
    """Extract a thumbnail frame from video or generate a waveform thumbnail for audio."""
    if has_video:
        proc = _run_ffmpeg(
            [
                "-ss",
                f"{max(0.0, timestamp):.2f}",
                "-i",
                str(source_path),
                "-frames:v",
                "1",
                "-q:v",
                "2",
                str(output_path),
            ],
            timeout=60,
        )
        if proc.returncode == 0 and output_path.exists():
            return output_path

    # Audio-only or fallback: generate waveform image on dark navy background
    proc = _run_ffmpeg(
        [
            "-i",
            str(source_path),
            "-filter_complex",
            "color=c=#080B2A:s=1280x720[bg];[0:a]showwavespic=s=1280x720:colors=#A33CFF|#3CDAFF[fg];[bg][fg]overlay=format=auto",
            "-frames:v",
            "1",
            str(output_path),
        ],
        timeout=60,
    )
    if proc.returncode == 0 and output_path.exists():
        return output_path
    return None


def _format_ass_time(seconds: float) -> str:
    seconds = max(0.0, seconds)
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = seconds % 60
    centis = int(round((secs - int(secs)) * 100))
    whole_secs = int(secs)
    if centis >= 100:
        centis = 99
    return f"{hours}:{minutes:02d}:{whole_secs:02d}.{centis:02d}"


def _escape_ass_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", "\\N")


def build_ass_subtitles(
    captions: list[dict],
    clip_start: float,
    style_name: str,
    font_size: int,
    width: int,
    height: int,
    output_path: Path,
) -> Path:
    """Create an ASS subtitle file with Podly AI caption styling."""
    # ASS colors are &HAABBGGRR
    styles = {
        "bold-pop": {
            "primary": "&H00FFFFFF",
            "outline_color": "&H002A0B08",
            "back_color": "&H80A82035",
            "border_style": 1,
            "outline": 4,
            "shadow": 2,
            "bold": -1,
        },
        "minimal-clean": {
            "primary": "&H00FFFFFF",
            "outline_color": "&H0018120B",
            "back_color": "&H00000000",
            "border_style": 1,
            "outline": 2,
            "shadow": 1,
            "bold": 0,
        },
        "neon-glow": {
            "primary": "&H00FFDA3C",  # Electric blue #3CDAFF in BGR
            "outline_color": "&H00FF3CA3",  # Neon purple #A33CFF in BGR
            "back_color": "&H40000000",
            "border_style": 1,
            "outline": 4,
            "shadow": 3,
            "bold": -1,
        },
        "karaoke-box": {
            "primary": "&H00FFFFFF",
            "outline_color": "&H00000000",
            "back_color": "&H992A0B08",
            "border_style": 3,
            "outline": 8,
            "shadow": 0,
            "bold": -1,
        },
    }
    cfg = styles.get(style_name, styles["bold-pop"])
    margin_v = int(height * 0.14)
    scaled_size = max(24, min(96, int(font_size * (width / 1080.0))))

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,{scaled_size},{cfg['primary']},&H000000FF,{cfg['outline_color']},{cfg['back_color']},{cfg['bold']},0,0,0,100,100,0,0,{cfg['border_style']},{cfg['outline']},{cfg['shadow']},2,60,60,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    for seg in captions:
        raw_start = float(seg.get("start", 0.0))
        raw_end = float(seg.get("end", raw_start + 2.0))
        text = str(seg.get("text", "")).strip()
        if not text:
            continue
        # Support both clip-relative or source-absolute timestamps gracefully
        rel_start = raw_start - clip_start if raw_start >= clip_start - 0.5 else raw_start
        rel_end = raw_end - clip_start if raw_end >= clip_start - 0.5 else raw_end
        rel_start = max(0.0, rel_start)
        rel_end = max(rel_start + 0.35, rel_end)
        lines.append(
            f"Dialogue: 0,{_format_ass_time(rel_start)},{_format_ass_time(rel_end)},Default,,0,0,0,,{_escape_ass_text(text)}"
        )

    output_path.write_text("\n".join(lines), encoding="utf-8")
    return output_path


def _ffmpeg_filter_path(path: Path) -> str:
    """Escape path for FFmpeg libass filter on Windows/POSIX."""
    p = str(path.resolve()).replace("\\", "/")
    if len(p) >= 2 and p[1] == ":":
        p = p[0] + "\\:" + p[2:]
    return p.replace("'", "\\'")


def render_clip(
    source_path: Path,
    output_path: Path,
    subtitle_path: Path,
    start_time: float,
    end_time: float,
    aspect_ratio: str,
    has_video: bool,
    source_width: int,
    source_height: int,
) -> Path:
    """Cut, reframe to target aspect ratio, burn subtitles, and export MP4."""
    duration = max(1.0, end_time - start_time)

    dimensions = {
        "9:16": (1080, 1920),
        "1:1": (1080, 1080),
        "16:9": (1920, 1080),
    }
    target_w, target_h = dimensions.get(aspect_ratio, (1080, 1920))
    ass_escaped = _ffmpeg_filter_path(subtitle_path)

    if has_video:
        # If landscape video -> vertical 9:16, use blurred background + centered video so no speakers are cropped out
        is_landscape = source_width > source_height
        if aspect_ratio == "9:16" and is_landscape:
            vf = (
                f"split[bg][fg];"
                f"[bg]scale={target_w}:{target_h}:force_original_aspect_ratio=increase,"
                f"crop={target_w}:{target_h},boxblur=22:6[bgb];"
                f"[fg]scale={target_w}:-2[fgb];"
                f"[bgb][fgb]overlay=(W-w)/2:(H-h)/2,"
                f"ass='{ass_escaped}'"
            )
        else:
            vf = (
                f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase,"
                f"crop={target_w}:{target_h},"
                f"ass='{ass_escaped}'"
            )

        args = [
            "-ss",
            f"{start_time:.3f}",
            "-t",
            f"{duration:.3f}",
            "-i",
            str(source_path),
            "-vf",
            vf,
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
    else:
        # Audio-only podcast: render sleek dark-navy video with animated audio waveform + burned captions
        vf = (
            f"color=c=#080B2A:s={target_w}x{target_h}:d={duration:.3f}[bg];"
            f"[0:a]showwaves=s={target_w}x{int(target_h * 0.28)}:mode=cline:rate=25:colors=#A33CFF|#3CDAFF[wave];"
            f"[bg][wave]overlay=0:{int(target_h * 0.36)}:shortest=1,ass='{ass_escaped}'[v]"
        )
        args = [
            "-ss",
            f"{start_time:.3f}",
            "-t",
            f"{duration:.3f}",
            "-i",
            str(source_path),
            "-filter_complex",
            vf,
            "-map",
            "[v]",
            "-map",
            "0:a",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-shortest",
            "-movflags",
            "+faststart",
            str(output_path),
        ]

    proc = _run_ffmpeg(args, timeout=300)
    if proc.returncode != 0 or not output_path.exists():
        raise RuntimeError(f"FFmpeg render failed: {proc.stderr[-600:]}")
    return output_path
