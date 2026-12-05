import sqlite3
import json
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Optional
from .config import DB_PATH


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                source_filename TEXT NOT NULL,
                source_path TEXT NOT NULL,
                file_size INTEGER NOT NULL DEFAULT 0,
                duration_seconds REAL NOT NULL DEFAULT 0,
                media_type TEXT NOT NULL DEFAULT 'video',
                status TEXT NOT NULL DEFAULT 'uploaded',
                progress_message TEXT NOT NULL DEFAULT 'Uploaded and ready',
                processing_time_seconds REAL NOT NULL DEFAULT 0,
                thumbnail_path TEXT,
                transcript_json TEXT,
                caption_style TEXT NOT NULL DEFAULT 'bold-pop',
                caption_font_size INTEGER NOT NULL DEFAULT 52,
                aspect_ratio TEXT NOT NULL DEFAULT '9:16',
                target_platform TEXT NOT NULL DEFAULT 'TikTok',
                error_message TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS clips (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                clip_index INTEGER NOT NULL,
                title TEXT NOT NULL,
                hook_reason TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'Highlight',
                start_time REAL NOT NULL,
                end_time REAL NOT NULL,
                duration REAL NOT NULL,
                captions_json TEXT NOT NULL DEFAULT '[]',
                is_selected INTEGER NOT NULL DEFAULT 1,
                hooks_json TEXT NOT NULL DEFAULT '[]',
                social_title TEXT NOT NULL DEFAULT '',
                social_description TEXT NOT NULL DEFAULT '',
                hashtags_json TEXT NOT NULL DEFAULT '[]',
                video_path TEXT,
                thumbnail_path TEXT,
                status TEXT NOT NULL DEFAULT 'pending_review',
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                project_id TEXT,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                attachment_json TEXT,
                action_json TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS discover_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'all',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS discover_favorites (
                id TEXT PRIMARY KEY,
                item_key TEXT NOT NULL UNIQUE,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                creator TEXT NOT NULL,
                url TEXT NOT NULL,
                source TEXT NOT NULL,
                artwork_url TEXT NOT NULL DEFAULT '',
                preview_url TEXT NOT NULL DEFAULT '',
                duration_label TEXT NOT NULL DEFAULT '',
                reason TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS discover_playlists (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                mood TEXT NOT NULL,
                items_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        # Safe incremental migrations for existing databases
        existing_cols = {
            row[1]
            for row in conn.execute("PRAGMA table_info(clips)").fetchall()
        }
        migrations = [
            ("is_selected", "INTEGER NOT NULL DEFAULT 1"),
            ("hooks_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("social_title", "TEXT NOT NULL DEFAULT ''"),
            ("social_description", "TEXT NOT NULL DEFAULT ''"),
            ("hashtags_json", "TEXT NOT NULL DEFAULT '[]'"),
        ]
        for col_name, col_def in migrations:
            if col_name not in existing_cols:
                conn.execute(f"ALTER TABLE clips ADD COLUMN {col_name} {col_def}")

        conn.commit()


@contextmanager
def get_conn():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    d = dict(row)
    for json_field in (
        "transcript_json",
        "captions_json",
        "attachment_json",
        "action_json",
        "hooks_json",
        "hashtags_json",
    ):
        if json_field in d and isinstance(d[json_field], str):
            try:
                d[json_field] = json.loads(d[json_field])
            except json.JSONDecodeError:
                pass
    return d
