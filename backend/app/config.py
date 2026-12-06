import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

STORAGE_DIR = BASE_DIR / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
AUDIO_DIR = STORAGE_DIR / "audio"
CLIPS_DIR = STORAGE_DIR / "clips"
THUMBNAILS_DIR = STORAGE_DIR / "thumbnails"
SUBTITLES_DIR = STORAGE_DIR / "subtitles"
DB_PATH = BASE_DIR / "podly.db"

for directory in [
    STORAGE_DIR,
    UPLOADS_DIR,
    AUDIO_DIR,
    CLIPS_DIR,
    THUMBNAILS_DIR,
    SUBTITLES_DIR,
]:
    directory.mkdir(parents=True, exist_ok=True)


class Settings:
    OPENAI_API_KEY: str = ""
    OPENAI_LLM_MODEL: str = "gpt-4o-mini"
    OPENAI_WHISPER_MODEL: str = "whisper-1"

    GROQ_API_KEY: str = ""
    GROQ_LLM_MODEL: str = "openai/gpt-oss-120b"
    GROQ_WHISPER_MODEL: str = "whisper-large-v3-turbo"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    AUDD_API_TOKEN: str = ""

    LOCAL_WHISPER_MODEL: str = "base"
    PREFER_LOCAL_WHISPER: bool = False
    PODLY_ACCESS_CODE: str = ""

    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    def reload(self) -> None:
        if ENV_PATH.exists():
            load_dotenv(ENV_PATH, override=True)
        self.OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
        self.OPENAI_LLM_MODEL = os.getenv("OPENAI_LLM_MODEL", "gpt-4o-mini").strip()
        self.OPENAI_WHISPER_MODEL = os.getenv("OPENAI_WHISPER_MODEL", "whisper-1").strip()

        self.GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
        self.GROQ_LLM_MODEL = os.getenv("GROQ_LLM_MODEL", "openai/gpt-oss-120b").strip()
        self.GROQ_WHISPER_MODEL = os.getenv("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo").strip()

        self.GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
        self.GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

        self.AUDD_API_TOKEN = os.getenv("AUDD_API_TOKEN", "").strip()

        self.LOCAL_WHISPER_MODEL = os.getenv("LOCAL_WHISPER_MODEL", "base").strip()
        self.PREFER_LOCAL_WHISPER = os.getenv("PREFER_LOCAL_WHISPER", "false").lower() == "true"
        self.PODLY_ACCESS_CODE = os.getenv("PODLY_ACCESS_CODE", "").strip()

        self.CORS_ORIGINS = [
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
            ).split(",")
            if origin.strip()
        ]


settings = Settings()
settings.reload()
