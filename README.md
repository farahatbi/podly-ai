# Podly AI — Podcast Clipper Agent

Podly AI is a full-stack AI Podcast Clipper platform that lets creators upload full podcast episodes (MP4, MOV, MP3, WAV), chat naturally with an AI agent, review 4 AI-selected highlights, and export captioned 9:16 short videos for TikTok, Instagram Reels, and YouTube Shorts.

## Architecture

- **Frontend (`frontend/`)**: Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend (`backend/`)**: Python, FastAPI, SQLite (`podly.db`), FFmpeg (`imageio-ffmpeg`), Whisper + LLM API
- **Storage (`backend/storage/`)**: Organized folders for `uploads/`, `audio/`, `clips/`, `thumbnails/`, and `subtitles/`

## Setup

### 1. Configure Backend Environment

Copy `backend/.env.example` to `backend/.env` and add at least one AI provider key (never expose API keys in frontend code):

```env
OPENAI_API_KEY=sk-...
# or
GROQ_API_KEY=gsk_...
# or
GEMINI_API_KEY=AIza...
```

### 2. Run Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Run Frontend (Next.js)

```powershell
cd frontend
npm run dev
```

Open `http://localhost:3000`.
