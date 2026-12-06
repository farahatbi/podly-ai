import {
  CaptionSegment,
  ChatMessage,
  ClipItem,
  DashboardStats,
  DiscoverFavorite,
  DiscoverPlaylist,
  DiscoverMessage,
  DiscoverSession,
  DiscoveryRecommendation,
  ProjectItem,
  SystemStatus,
  MusicRecognitionResult,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8001";

const ACCESS_CODE_STORAGE_KEY = "podly_access_code";
let accessCodePrompt: Promise<string> | null = null;

function cachedAccessCode(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(ACCESS_CODE_STORAGE_KEY) || "";
}

async function requestAccessCode(): Promise<string> {
  if (typeof window === "undefined") throw new Error("Access code required");
  const cached = cachedAccessCode();
  if (cached) return cached;
  if (accessCodePrompt) return accessCodePrompt;

  const promptPromise = new Promise<string>((resolve, reject) => {
    const overlay = document.createElement("div");
    overlay.className =
      "fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm";
    overlay.innerHTML = `
      <section role="dialog" aria-modal="true" aria-labelledby="podly-access-title"
        class="surface-card modal-shadow w-full max-w-md rounded-3xl border border-cyan-400/20 p-6 sm:p-8">
        <div class="mb-5 flex items-start justify-between gap-4">
          <div>
            <p class="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Podly AI</p>
            <h2 id="podly-access-title" class="text-xl font-bold text-white">Accès à l’assistant</h2>
          </div>
          <button type="button" data-cancel aria-label="Fermer"
            class="rounded-xl px-3 py-2 text-slate-400 hover:bg-white/5 hover:text-white">✕</button>
        </div>
        <p class="mb-5 text-sm leading-6 text-slate-300">
          Saisis le code d’accès partagé par la personne qui t’a invité. Aucune clé API ne sera demandée.
        </p>
        <form>
          <label for="podly-access-input" class="mb-2 block text-sm font-semibold text-slate-200">Code d’accès</label>
          <input id="podly-access-input" type="password" autocomplete="current-password" required
            class="mb-3 w-full rounded-2xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
            placeholder="Entre le code ici" />
          <p data-error role="alert" class="mb-3 hidden text-sm text-rose-300"></p>
          <div class="flex justify-end gap-3">
            <button type="button" data-cancel
              class="rounded-2xl border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5">Annuler</button>
            <button type="submit"
              class="btn-primary rounded-2xl px-5 py-3 text-sm font-bold disabled:cursor-wait disabled:opacity-60">Continuer</button>
          </div>
        </form>
      </section>`;

    const form = overlay.querySelector("form");
    const input = overlay.querySelector<HTMLInputElement>("#podly-access-input");
    const error = overlay.querySelector<HTMLElement>("[data-error]");
    const submit = overlay.querySelector<HTMLButtonElement>('button[type="submit"]');
    const finish = (error?: Error) => {
      overlay.remove();
      if (error) reject(error);
    };

    overlay.querySelectorAll<HTMLButtonElement>("[data-cancel]").forEach((button) => {
      button.addEventListener("click", () => finish(new Error("Access code entry cancelled")));
    });
    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = input?.value.trim() || "";
      if (!code || !submit || !error) return;
      submit.disabled = true;
      submit.textContent = "Vérification…";
      error.classList.add("hidden");
      try {
        const response = await fetch(`${API_BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!response.ok) throw new Error("Invalid access code");
        window.sessionStorage.setItem(ACCESS_CODE_STORAGE_KEY, code);
        finish();
        resolve(code);
      } catch {
        error.textContent = "Code incorrect. Vérifie-le et réessaie.";
        error.classList.remove("hidden");
        submit.disabled = false;
        submit.textContent = "Continuer";
        input?.focus();
      }
    });

    document.body.appendChild(overlay);
    input?.focus();
  });
  accessCodePrompt = promptPromise;

  try {
    return await promptPromise;
  } finally {
    if (accessCodePrompt === promptPromise) accessCodePrompt = null;
  }
}

function withMediaAccessCode(url: string): string {
  const code = cachedAccessCode();
  if (!code) return url;
  return `${url}${url.includes("?") ? "&" : "?"}access_code=${encodeURIComponent(code)}`;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const makeRequest = (accessCode = "") => fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(accessCode ? { "X-Podly-Access": accessCode } : {}),
      ...(init?.headers || {}),
    },
  });
  let res = await makeRequest(cachedAccessCode());
  if (res.status === 401) {
    const errorBody = await res.clone().json().catch(() => null);
    if (errorBody?.detail === "Access code required") {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(ACCESS_CODE_STORAGE_KEY);
      }
      res = await makeRequest(await requestAccessCode());
    }
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  getStatus: () => apiFetch<SystemStatus>("/api/status"),
  identifyMusic: (audio: Blob) => {
    const form = new FormData();
    form.append("file", audio, "podly-capture.webm");
    return apiFetch<MusicRecognitionResult>("/api/music/identify", {
      method: "POST",
      body: form,
    });
  },
  saveApiKey: (provider: "groq" | "openai" | "gemini" | "audd", apiKey: string) =>
    apiFetch<SystemStatus>("/api/settings/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, api_key: apiKey }),
    }),
  getStats: () => apiFetch<DashboardStats>("/api/stats"),
  listProjects: (q?: string, status?: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status && status !== "all") params.set("status", status);
    const qs = params.toString();
    return apiFetch<ProjectItem[]>(`/api/projects${qs ? `?${qs}` : ""}`);
  },
  getProject: (id: string) => apiFetch<ProjectItem>(`/api/projects/${id}`),
  deleteProject: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),
  updateProjectSettings: (
    id: string,
    payload: Partial<
      Pick<
        ProjectItem,
        | "title"
        | "caption_style"
        | "caption_font_size"
        | "aspect_ratio"
        | "target_platform"
      >
    >
  ) =>
    apiFetch<ProjectItem>(`/api/projects/${id}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  analyzeProject: (id: string, instruction = "", count = 4) =>
    apiFetch<ProjectItem>(`/api/projects/${id}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instruction, count }),
    }),
  renderProject: (id: string) =>
    apiFetch<ProjectItem>(`/api/projects/${id}/render`, { method: "POST" }),
  updateClip: (
    clipId: string,
    payload: {
      title?: string;
      start_time?: number;
      end_time?: number;
      captions?: CaptionSegment[];
      is_selected?: boolean;
      hooks?: string[];
      social_title?: string;
      social_description?: string;
      hashtags?: string[];
    }
  ) =>
    apiFetch<ClipItem>(`/api/clips/${clipId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  regenerateClip: (clipId: string) =>
    apiFetch<ClipItem>(`/api/clips/${clipId}/regenerate`, { method: "POST" }),
  regenerateClipHooks: (clipId: string) =>
    apiFetch<ClipItem>(`/api/clips/${clipId}/hooks`, { method: "POST" }),
  getChatHistory: (projectId?: string | null) => {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    return apiFetch<ChatMessage[]>(`/api/chat${qs}`);
  },
  sendChat: (message: string, projectId?: string | null) =>
    apiFetch<{
      assistant_message: ChatMessage;
      project: ProjectItem | null;
      clips: ClipItem[];
    }>("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, project_id: projectId || null }),
    }),
  getDiscoverSessions: () =>
    apiFetch<DiscoverSession[]>("/api/discover/sessions"),
  getDiscoverSession: (sessionId: string) =>
    apiFetch<{ session: DiscoverSession; messages: DiscoverMessage[] }>(
      `/api/discover/sessions/${sessionId}`
    ),
  deleteDiscoverSession: (sessionId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/discover/sessions/${sessionId}`, {
      method: "DELETE",
    }),
  listFavorites: () =>
    apiFetch<DiscoverFavorite[]>("/api/discover/favorites"),
  exploreRecommendations: (kind: "music" | "podcast", query: string) => {
    const params = new URLSearchParams({ kind, q: query, limit: "8" });
    return apiFetch<DiscoveryRecommendation[]>(`/api/discover/explore?${params}`);
  },
  addFavorite: (rec: DiscoveryRecommendation) =>
    apiFetch<DiscoverFavorite>("/api/discover/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: rec.kind,
        title: rec.title,
        creator: rec.creator,
        url: rec.url,
        source: rec.source,
        artwork_url: rec.artwork_url || "",
        preview_url: rec.preview_url || "",
        duration_label: rec.duration_label || "",
        reason: rec.reason || "",
      }),
    }),
  deleteFavorite: (favId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/discover/favorites/${favId}`, {
      method: "DELETE",
    }),
  listPlaylists: () =>
    apiFetch<DiscoverPlaylist[]>("/api/discover/playlists"),
  savePlaylist: (playlist: {
    title: string;
    mood: string;
    items: DiscoveryRecommendation[];
  }) =>
    apiFetch<DiscoverPlaylist>("/api/discover/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(playlist),
    }),
  deletePlaylist: (playlistId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/discover/playlists/${playlistId}`, {
      method: "DELETE",
    }),
  getDiscoverChat: (sessionId?: string | null) => {
    const qs = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : "";
    return apiFetch<DiscoverMessage[]>(`/api/discover/chat${qs}`);
  },
  sendDiscoverChat: (
    message: string,
    sessionId?: string | null,
    mode: "all" | "music" | "podcast" = "all",
    mood?: string
  ) =>
    apiFetch<{ session: DiscoverSession; assistant_message: DiscoverMessage }>(
      "/api/discover/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          session_id: sessionId || null,
          mode,
          mood: mood || null,
        }),
      }
    ),
  clearDiscoverChat: () =>
    apiFetch<{ cleared: boolean }>("/api/discover/chat", { method: "DELETE" }),
  uploadPodcast: async (
    file: File,
    onProgress: (pct: number) => void,
    targetPlatform = "TikTok"
  ): Promise<ProjectItem> => {
    // Resolve the optional shared access gate before opening the progress-aware upload.
    await api.getStatus();
    const accessCode = cachedAccessCode();
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE}/api/projects/upload`);
      if (accessCode) xhr.setRequestHeader("X-Podly-Access", accessCode);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error("Invalid response from server"));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.detail || `Upload failed (${xhr.status})`));
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        }
      };
      xhr.onerror = () => reject(new Error("Network error during upload"));
      const form = new FormData();
      form.append("file", file);
      form.append("target_platform", targetPlatform);
      xhr.send(form);
    });
  },
  projectThumbUrl: (projectId: string) =>
    withMediaAccessCode(`${API_BASE}/api/media/project-thumbnail/${projectId}`),
  projectSourceUrl: (projectId: string) =>
    withMediaAccessCode(`${API_BASE}/api/media/project-source/${projectId}`),
  clipThumbUrl: (clipId: string, cacheBust?: string) =>
    withMediaAccessCode(`${API_BASE}/api/media/clip-thumbnail/${clipId}${cacheBust ? `?v=${cacheBust}` : ""}`),
  clipVideoUrl: (clipId: string, download = false, cacheBust?: string) => {
    const params = new URLSearchParams();
    if (download) params.set("download", "true");
    if (cacheBust) params.set("v", cacheBust);
    const qs = params.toString();
    return withMediaAccessCode(`${API_BASE}/api/media/clip-video/${clipId}${qs ? `?${qs}` : ""}`);
  },
  downloadAllUrl: (projectId: string) =>
    withMediaAccessCode(`${API_BASE}/api/projects/${projectId}/download-all`),
};

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
