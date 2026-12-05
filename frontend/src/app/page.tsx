"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Send,
  Sparkles,
  Headphones,
  Music,
  Mic,
  ExternalLink,
  Plus,
  KeyRound,
  Play,
  Pause,
  Clock,
  Heart,
  Save,
  History,
  Menu,
  X,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  Compass,
  RefreshCw,
} from "lucide-react";
import ApiKeyModal from "@/components/ApiKeyModal";
import SplashScreen from "@/components/SplashScreen";
import {
  DiscoverFavorite,
  DiscoverMessage,
  DiscoverPlaylist,
  DiscoverSession,
  DiscoveryRecommendation,
  MusicRecognitionResult,
  SystemStatus,
} from "@/lib/types";
import { api } from "@/lib/api";

const MUSIC_PROMPTS = [
  "Je cherche une musique calme pour étudier.",
  "Propose-moi du lo-fi doux pour lire le soir.",
  "Une playlist énergique pour courir.",
];

const PODCAST_PROMPTS = [
  "Je veux un podcast drôle en français.",
  "Trouve un podcast motivant pour le sport.",
  "Un podcast sur les études d’environ 20 minutes.",
];

const MOOD_PLAYLISTS = [
  {
    label: "Calme",
    emoji: "🌙",
    prompt: "Crée une playlist de 4 morceaux calmes pour me détendre.",
  },
  {
    label: "Triste",
    emoji: "🌧️",
    prompt: "Crée une playlist de 4 morceaux doux et mélancoliques.",
  },
  {
    label: "Joyeuse",
    emoji: "☀️",
    prompt: "Crée une playlist de 4 morceaux joyeux et positifs.",
  },
  {
    label: "Concentrée",
    emoji: "🎧",
    prompt: "Crée une playlist de 4 morceaux instrumentaux pour rester concentré.",
  },
];

const EXPLORE_SHELVES = [
  { id: "podcasts-now", title: "À écouter maintenant", subtitle: "Des podcasts francophones à découvrir", kind: "podcast" as const, query: "podcast français" },
  { id: "podcasts-culture", title: "Histoires & culture", subtitle: "Des idées et des récits qui intriguent", kind: "podcast" as const, query: "culture histoire société podcast français" },
  { id: "podcasts-fun", title: "Humour en français", subtitle: "Pour une pause qui fait du bien", kind: "podcast" as const, query: "humour comédie podcast français" },
  { id: "music-chill", title: "Ambiance chill", subtitle: "Des sons doux pour ralentir", kind: "music" as const, query: "chill lo-fi" },
  { id: "music-fr", title: "Hits francophones", subtitle: "À écouter et à redécouvrir", kind: "music" as const, query: "hits français pop" },
  { id: "music-focus", title: "Mode concentration", subtitle: "Instrumental pour rester dans le flow", kind: "music" as const, query: "focus instrumental" },
];

type ExploreFilter = "all" | "music" | "podcast";

export default function HomePage() {
  const [showSplash, setShowSplash] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeView, setActiveView] = useState<"chat" | "favorites" | "explore">("chat");
  const [mode, setMode] = useState<"music" | "podcast">("music");
  const [exploreFilter, setExploreFilter] = useState<ExploreFilter>("all");
  const [exploreItems, setExploreItems] = useState<Record<string, DiscoveryRecommendation[]>>({});
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreError, setExploreError] = useState(false);

  const [sessions, setSessions] = useState<DiscoverSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DiscoverMessage[]>([]);
  const [favorites, setFavorites] = useState<DiscoverFavorite[]>([]);
  const [playlists, setPlaylists] = useState<DiscoverPlaylist[]>([]);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(
    null
  );
  const [savingPlaylistId, setSavingPlaylistId] = useState<string | null>(null);
  const [savedPlaylistMessageIds, setSavedPlaylistMessageIds] = useState<string[]>([]);
  const [musicRecognitionState, setMusicRecognitionState] = useState<"idle" | "recording" | "searching">("idle");
  const [musicRecognitionError, setMusicRecognitionError] = useState<string | null>(null);
  const [identifiedTrack, setIdentifiedTrack] = useState<MusicRecognitionResult | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Play opening logo animation once on initial load (~2 seconds)
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  const refreshSidebarData = useCallback(async () => {
    try {
      const [sessList, favList, playlistList, st] = await Promise.all([
        api.getDiscoverSessions(),
        api.listFavorites(),
        api.listPlaylists(),
        api.getStatus(),
      ]);
      setSessions(sessList);
      setFavorites(favList);
      setPlaylists(playlistList);
      setStatus(st);
    } catch {
      // Backend might be starting
    }
  }, []);

  const loadExplore = useCallback(async () => {
    setExploreLoading(true);
    setExploreError(false);
    const results = await Promise.allSettled(
      EXPLORE_SHELVES.map(async (shelf) => [
        shelf.id,
        await api.exploreRecommendations(shelf.kind, shelf.query),
      ] as const)
    );
    const nextItems: Record<string, DiscoveryRecommendation[]> = {};
    let failed = false;
    for (let index = 0; index < results.length; index += 1) {
      const result = results[index];
      if (result.status === "fulfilled") nextItems[result.value[0]] = result.value[1];
      else failed = true;
    }
    setExploreItems(nextItems);
    setExploreError(failed && Object.values(nextItems).every((items) => items.length === 0));
    setExploreLoading(false);
  }, []);

  useEffect(() => {
    refreshSidebarData();
  }, [refreshSidebarData]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const llmReady = Boolean(status?.llm_configured);

  const handleNewChat = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingPreviewUrl(null);
    }
    setActiveSessionId(null);
    setMessages([]);
    setIdentifiedTrack(null);
    setMusicRecognitionError(null);
    setActiveView("chat");
    setMobileSidebarOpen(false);
  };

  const handleSelectSession = async (session: DiscoverSession) => {
    try {
      const data = await api.getDiscoverSession(session.id);
      setActiveSessionId(session.id);
      setMessages(data.messages);
      if (session.mode === "music" || session.mode === "podcast") {
        setMode(session.mode);
      }
      setActiveView("chat");
      setMobileSidebarOpen(false);
    } catch {
      // ignore
    }
  };

  const handleDeleteSession = async (
    e: React.MouseEvent,
    sessionId: string
  ) => {
    e.stopPropagation();
    await api.deleteDiscoverSession(sessionId);
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setMessages([]);
    }
    await refreshSidebarData();
  };

  const handleSend = async (
    textOverride?: string,
    playlistMood?: string,
    modeOverride?: "music" | "podcast"
  ) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    if (!textOverride) setInput("");
    setActiveView("chat");

    const tempId = `temp-${Date.now()}`;
    const userMsg: DiscoverMessage = {
      id: tempId,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await api.sendDiscoverChat(text, activeSessionId, modeOverride || mode, playlistMood);
      setActiveSessionId(res.session.id);
      setMessages((prev) => [...prev, res.assistant_message]);
      await refreshSidebarData();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Impossible de contacter Podly AI pour le moment.",
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSavePlaylist = async (
    messageId: string,
    mood: string,
    recommendations: DiscoveryRecommendation[]
  ) => {
    if (savingPlaylistId) return;
    setSavingPlaylistId(messageId);
    try {
      await api.savePlaylist({
        title: `Playlist ${mood.toLowerCase()}`,
        mood,
        items: recommendations.filter((item) => item.kind === "music"),
      });
      setSavedPlaylistMessageIds((prev) => [...prev, messageId]);
      await refreshSidebarData();
    } catch {
      // Keep the recommendations available if saving fails.
    } finally {
      setSavingPlaylistId(null);
    }
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    await api.deletePlaylist(playlistId);
    setPlaylists((prev) => prev.filter((playlist) => playlist.id !== playlistId));
  };

  const toggleFavorite = async (rec: DiscoveryRecommendation) => {
    const existing = favorites.find((f) => f.item_key === rec.url);
    if (existing) {
      await api.deleteFavorite(existing.id);
      setFavorites((prev) => prev.filter((f) => f.id !== existing.id));
    } else {
      const created = await api.addFavorite(rec);
      setFavorites((prev) => [created, ...prev]);
    }
  };

  const removeFavorite = async (favId: string) => {
    await api.deleteFavorite(favId);
    setFavorites((prev) => prev.filter((f) => f.id !== favId));
  };

  const togglePreview = (previewUrl?: string) => {
    if (!previewUrl) return;
    if (playingPreviewUrl === previewUrl && audioRef.current) {
      audioRef.current.pause();
      setPlayingPreviewUrl(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(previewUrl);
    audio.onended = () => setPlayingPreviewUrl(null);
    audio.play().catch(() => setPlayingPreviewUrl(null));
    audioRef.current = audio;
    setPlayingPreviewUrl(previewUrl);
  };

  const handleIdentifyMusic = async () => {
    if (musicRecognitionState !== "idle") return;
    setMusicRecognitionError(null);
    setIdentifiedTrack(null);
    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("L’enregistrement audio n’est pas disponible dans ce navigateur.");
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      setMusicRecognitionState("recording");
      const sample = await new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
        recorder.onerror = () => reject(new Error("L’enregistrement a échoué. Réessaie."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
        recorder.start();
        window.setTimeout(() => {
          if (recorder.state === "recording") {
            setMusicRecognitionState("searching");
            recorder.stop();
          }
        }, 8000);
      });
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
      if (!sample.size) throw new Error("Aucun son n’a été enregistré. Réessaie près de la musique.");
      setMusicRecognitionState("searching");
      const result = await api.identifyMusic(sample);
      setIdentifiedTrack(result);
    } catch (err) {
      setMusicRecognitionError(err instanceof Error ? err.message : "Impossible d’identifier cette musique.");
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      setMusicRecognitionState("idle");
    }
  };

  const starterPrompts = mode === "music" ? MUSIC_PROMPTS : PODCAST_PROMPTS;

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-5 overflow-y-auto pr-1">
        {/* New Chat Action */}
        <button
          type="button"
          onClick={handleNewChat}
          className="btn-cyan flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs"
        >
          <Plus className="h-4 w-4" />
          Nouveau chat
        </button>

        {/* Favorites Tab */}
        <button
          type="button"
          onClick={() => {
            setActiveView("explore");
            setMobileSidebarOpen(false);
            if (!exploreLoading && Object.keys(exploreItems).length === 0) void loadExplore();
          }}
          className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 font-ui text-xs font-semibold transition-all ${
            activeView === "explore"
              ? "border-cyan-electric/45 bg-slate-surface text-softwhite"
              : "border-transparent text-muted hover:bg-slate-surface/60 hover:text-softwhite"
          }`}
        >
          <Compass className={`h-4 w-4 ${activeView === "explore" ? "text-cyan-electric" : "text-muted"}`} />
          Explorer
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveView("favorites");
            setMobileSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 font-ui text-xs font-semibold transition-all ${
            activeView === "favorites"
              ? "border-cyan-electric/45 bg-slate-surface text-softwhite"
              : "border-transparent text-muted hover:bg-slate-surface/60 hover:text-softwhite"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Heart
              className={`h-4 w-4 ${
                activeView === "favorites"
                  ? "text-cyan-electric"
                  : "text-muted"
              }`}
            />
            Favoris
          </span>
          <span className="rounded-full bg-midnight px-2 py-0.5 text-[10px] text-mint border border-mint/25">
            {favorites.length}
          </span>
        </button>

        {/* History Section */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted/80 font-ui">
            <History className="h-3.5 w-3.5" />
            Historique
          </div>

          {sessions.length === 0 ? (
            <p className="px-2 text-xs text-muted/70">
              Aucune conversation enregistrée.
            </p>
          ) : (
            <div className="space-y-1">
              {sessions.map((sess) => {
                const isSelected =
                  activeView === "chat" && activeSessionId === sess.id;
                return (
                  <div
                    key={sess.id}
                    onClick={() => handleSelectSession(sess)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSelectSession(sess);
                    }}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-slate-surface border border-cyan-electric/35 text-softwhite"
                        : "text-muted hover:bg-slate-surface/60 hover:text-softwhite border border-transparent"
                    }`}
                  >
                    <span className="truncate font-ui">{sess.title}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, sess.id)}
                      className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-muted hover:text-rose-300 transition"
                      aria-label="Supprimer la conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-softwhite/[0.08]">
        <button
          type="button"
          onClick={() => setKeyModalOpen(true)}
          className="flex w-full items-center justify-between rounded-xl border border-softwhite/[0.08] bg-slate-surface/70 px-3 py-2.5 font-ui text-xs text-muted hover:border-cyan-electric/35 hover:text-softwhite transition-colors"
        >
          <span className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-cyan-electric" />
            Source IA
          </span>
          <span className="text-[11px] text-mint font-semibold">
            {llmReady ? "Actif" : "Configurer"}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      {/* Opening Splash Screen (~2s, once per initial load) */}
      <AnimatePresence>{showSplash && <SplashScreen />}</AnimatePresence>

      <div className="flex min-h-screen bg-transparent">
        {/* Desktop Collapsible Sidebar */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 260, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="hidden lg:block shrink-0 overflow-hidden border-r border-softwhite/[0.08] bg-midnight/95"
            >
              <div className="h-screen w-[260px] p-4">{sidebarBody}</div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Mobile Drawer Sidebar */}
        <AnimatePresence>
          {mobileSidebarOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileSidebarOpen(false)}
                className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
              />
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="fixed inset-y-0 left-0 z-50 w-72 border-r border-softwhite/[0.08] bg-midnight p-4 lg:hidden"
              >
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-softwhite/[0.08]">
                  <span className="font-display text-sm font-semibold text-softwhite">
                    Podly <span className="text-cyan-electric">AI</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileSidebarOpen(false)}
                    className="rounded-lg p-1.5 text-muted hover:text-softwhite"
                    aria-label="Fermer le menu"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
                <div className="h-[calc(100%-3.5rem)]">{sidebarBody}</div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Futuristic Header */}
          <header className="sticky top-0 z-30 border-b border-softwhite/[0.08] bg-midnight/85 backdrop-blur-xl">
            <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
              <div className="flex items-center gap-3">
                {/* Mobile sidebar toggle */}
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(true)}
                  className="rounded-xl border border-softwhite/[0.08] bg-slate-surface p-2 text-muted hover:text-softwhite lg:hidden"
                  aria-label="Ouvrir la barre latérale"
                >
                  <Menu className="h-4.5 w-4.5" />
                </button>

                {/* Desktop sidebar toggle */}
                <button
                  type="button"
                  onClick={() => setSidebarOpen((v) => !v)}
                  className="hidden lg:inline-flex rounded-xl border border-softwhite/[0.08] bg-slate-surface p-2 text-muted hover:text-softwhite transition-colors"
                  aria-label="Replier ou ouvrir la barre latérale"
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </button>

                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-surface border border-cyan-electric/35 shadow-[0_0_18px_-6px_rgba(34,211,238,0.5)]">
                  <Headphones className="h-4.5 w-4.5 text-cyan-electric" />
                </div>

                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-base font-semibold tracking-tight text-softwhite sm:text-lg">
                    Podly <span className="text-cyan-electric">AI</span>
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/35 bg-mint/10 px-2.5 py-0.5 font-ui text-[10px] font-bold tracking-wider text-mint">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint" />
                    </span>
                    ONLINE
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setKeyModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-ui text-xs font-medium transition-all ${
                  llmReady
                    ? "border-softwhite/10 bg-slate-surface text-muted hover:border-cyan-electric/40 hover:text-softwhite"
                    : "border-cyan-electric/45 bg-cyan-electric/10 text-cyan-electric hover:bg-cyan-electric/20"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {llmReady ? "API Ready" : "Configure Key"}
                </span>
              </button>
            </div>
          </header>

          {activeView === "favorites" ? (
            /* FAVORITES VIEW */
            <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-semibold text-softwhite">
                    Mes Favoris
                  </h2>
                  <p className="text-xs text-muted mt-1">
                    Vos musiques et podcasts enregistrés.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("chat")}
                  className="rounded-xl border border-softwhite/10 bg-slate-surface px-3.5 py-2 font-ui text-xs font-medium text-softwhite hover:border-cyan-electric/40 transition"
                >
                  Retour au chat
                </button>
              </div>

              {favorites.length === 0 && playlists.length === 0 ? (
                <div className="surface-card rounded-2xl p-10 text-center space-y-2">
                  <p className="text-sm text-muted">
                    Aucun favori pour l’instant. Cliquez sur le cœur d’une
                    recommandation pour l’enregistrer ici.
                  </p>
                </div>
              ) : (
                <div className="space-y-8">
                  {playlists.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-softwhite">Mes playlists par humeur</h3>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {playlists.map((playlist) => (
                          <div key={playlist.id} className="surface-card-interactive rounded-2xl p-4 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h4 className="font-display text-sm font-semibold text-softwhite">{playlist.title}</h4>
                                <p className="mt-1 font-ui text-xs text-mint">Humeur : {playlist.mood}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeletePlaylist(playlist.id)}
                                className="rounded-lg p-1.5 text-muted hover:text-rose-300 transition"
                                aria-label="Supprimer la playlist"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <ol className="space-y-2">
                              {playlist.items.map((item, index) => (
                                <li key={`${playlist.id}-${item.id}`} className="flex items-center gap-2 text-xs">
                                  <span className="w-4 shrink-0 text-muted">{index + 1}.</span>
                                  <span className="min-w-0 flex-1 truncate text-softwhite/90">{item.title} · {item.creator}</span>
                                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-cyan-electric hover:underline">Écouter</a>
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {favorites.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-softwhite">Morceaux et podcasts favoris</h3>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {favorites.map((fav) => {
                          const isPlaying = playingPreviewUrl === fav.preview_url;
                          return (
                            <div key={fav.id} className="surface-card-interactive flex flex-col justify-between rounded-2xl p-4 space-y-3">
                              <div className="flex items-start gap-3.5">
                                {fav.artwork_url ? (
                                  <img src={fav.artwork_url} alt={fav.title} className="h-14 w-14 shrink-0 rounded-xl object-cover border border-softwhite/10" />
                                ) : (
                                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-midnight border border-softwhite/10 text-cyan-electric">
                                    {fav.kind === "podcast" ? <Mic className="h-5 w-5" /> : <Music className="h-5 w-5" />}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <span className="inline-flex items-center rounded-full bg-mint/10 border border-mint/30 px-2 py-0.5 font-ui text-[10px] font-semibold text-mint">{fav.kind === "podcast" ? "Podcast" : "Musique"}</span>
                                  <h3 className="font-display text-sm font-semibold text-softwhite line-clamp-1">{fav.title}</h3>
                                  <p className="font-ui text-xs text-muted line-clamp-1">{fav.creator} · {fav.source}</p>
                                </div>
                              </div>
                              {fav.reason && <p className="text-xs text-softwhite/85 leading-relaxed">{fav.reason}</p>}
                              <div className="flex items-center gap-2 pt-1">
                                {fav.preview_url && (
                                  <button type="button" onClick={() => togglePreview(fav.preview_url)} className="inline-flex items-center gap-1.5 rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 font-ui text-xs font-medium text-softwhite hover:border-mint/40 hover:text-mint transition-colors">
                                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}Extrait
                                  </button>
                                )}
                                <a href={fav.url} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-electric/15 border border-cyan-electric/35 px-3 py-2 font-ui text-xs font-semibold text-cyan-electric hover:bg-cyan-electric/25 transition-colors">Écouter<ExternalLink className="h-3.5 w-3.5" /></a>
                                <button type="button" onClick={() => removeFavorite(fav.id)} className="rounded-xl border border-rose-400/20 bg-midnight p-2 text-rose-300 hover:bg-rose-500/15 transition-colors" aria-label="Retirer des favoris"><Trash2 className="h-3.5 w-3.5" /></button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </main>
          ) : activeView === "explore" ? (
            <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-7 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-electric/20 bg-cyan-electric/5 px-3 py-1 font-ui text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-electric">
                    <Sparkles className="h-3.5 w-3.5" /> Sélection Podly
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-softwhite sm:text-3xl">Explorer</h2>
                  <p className="mt-1 text-sm text-muted">Des podcasts et de la musique à découvrir, réunis au même endroit.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadExplore()}
                  disabled={exploreLoading}
                  className="inline-flex items-center gap-2 rounded-xl border border-softwhite/10 bg-slate-surface px-3.5 py-2 font-ui text-xs font-medium text-softwhite transition hover:border-cyan-electric/40 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${exploreLoading ? "animate-spin" : ""}`} />
                  Actualiser
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["all", "music", "podcast"] as ExploreFilter[]).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setExploreFilter(filter)}
                    className={`rounded-full border px-4 py-2 font-ui text-xs font-semibold transition ${exploreFilter === filter ? "border-cyan-electric/50 bg-cyan-electric/10 text-cyan-electric" : "border-softwhite/10 bg-slate-surface text-muted hover:text-softwhite"}`}
                  >
                    {filter === "all" ? "Tout" : filter === "music" ? "Musique" : "Podcasts"}
                  </button>
                ))}
              </div>

              {exploreError && (
                <div className="surface-card rounded-2xl p-5 text-sm text-muted">
                  Les recommandations ne sont pas disponibles pour le moment. Vérifie que le serveur est lancé, puis réessaie.
                </div>
              )}

              <div className="space-y-9">
                {EXPLORE_SHELVES.filter((shelf) => exploreFilter === "all" || shelf.kind === exploreFilter).map((shelf) => {
                  const items = exploreItems[shelf.id] || [];
                  return (
                    <section key={shelf.id} className="space-y-3">
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-semibold text-softwhite">{shelf.title}</h3>
                          <p className="mt-0.5 font-ui text-xs text-muted">{shelf.subtitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setMode(shelf.kind); setActiveView("chat"); void handleSend(shelf.kind === "music" ? `Propose-moi de la musique : ${shelf.query}` : `Trouve-moi des podcasts : ${shelf.query}`, undefined, shelf.kind); }}
                          className="shrink-0 font-ui text-xs font-semibold text-cyan-electric hover:text-softwhite"
                        >
                          Demander à Podly <span aria-hidden="true">→</span>
                        </button>
                      </div>

                      {exploreLoading && items.length === 0 ? (
                        <div className="flex gap-3 overflow-hidden pb-2">
                          {[0, 1, 2, 3, 4].map((n) => <div key={n} className="h-56 w-40 shrink-0 animate-pulse rounded-2xl border border-softwhite/[0.06] bg-slate-surface/70" />)}
                        </div>
                      ) : items.length === 0 ? (
                        <p className="rounded-xl border border-softwhite/[0.07] bg-slate-surface/40 px-4 py-5 text-xs text-muted">Aucun résultat pour cette rangée.</p>
                      ) : (
                        <div className="flex gap-3 overflow-x-auto pb-3">
                          {items.map((rec) => {
                            const isPlaying = playingPreviewUrl === rec.preview_url;
                            const isFavorite = favorites.some((favorite) => favorite.item_key === rec.url);
                            return (
                              <article key={`${shelf.id}-${rec.url}`} className="surface-card-interactive group w-40 shrink-0 overflow-hidden rounded-2xl">
                                <div className="relative aspect-square overflow-hidden bg-midnight">
                                  {rec.artwork_url ? (
                                    <img src={rec.artwork_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                                  ) : (
                                    <div className="flex h-full items-center justify-center text-cyan-electric">{rec.kind === "music" ? <Music className="h-9 w-9" /> : <Mic className="h-9 w-9" />}</div>
                                  )}
                                  <button type="button" onClick={() => void toggleFavorite(rec)} aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"} className="absolute right-2 top-2 rounded-full border border-white/10 bg-midnight/80 p-2 text-white backdrop-blur hover:text-rose-300">
                                    <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-rose-400 text-rose-400" : ""}`} />
                                  </button>
                                  {rec.preview_url && (
                                    <button type="button" onClick={() => togglePreview(rec.preview_url)} aria-label={isPlaying ? "Mettre en pause" : "Écouter un extrait"} className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-cyan-electric text-midnight shadow-lg transition hover:scale-105">
                                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                    </button>
                                  )}
                                </div>
                                <div className="space-y-1.5 p-3">
                                  <p className="line-clamp-2 min-h-9 font-display text-xs font-semibold leading-4 text-softwhite">{rec.title}</p>
                                  <p className="truncate font-ui text-[10px] text-muted">{rec.creator}</p>
                                  <a href={rec.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 pt-1 font-ui text-[10px] font-semibold text-cyan-electric hover:text-softwhite">Écouter <ExternalLink className="h-3 w-3" /></a>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </main>
          ) : (
            /* CHAT VIEW */
            <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pt-5 pb-4 sm:px-6">
              {/* Top of Chat: Musique / Podcasts Mode Switcher */}
              <div className="mb-5 flex justify-center">
                <div className="inline-flex rounded-full border border-softwhite/10 bg-slate-surface p-1">
                  <button
                    type="button"
                    onClick={() => setMode("music")}
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-1.5 font-ui text-xs font-semibold transition-all ${
                      mode === "music"
                        ? "bg-cyan-electric text-midnight shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]"
                        : "text-muted hover:text-softwhite"
                    }`}
                  >
                    <Music className="h-3.5 w-3.5" />
                    Musique
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("podcast")}
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-1.5 font-ui text-xs font-semibold transition-all ${
                      mode === "podcast"
                        ? "bg-cyan-electric text-midnight shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]"
                        : "text-muted hover:text-softwhite"
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Podcasts
                  </button>
                </div>
              </div>

              {mode === "music" && (
                <section className="mb-5 rounded-2xl border border-softwhite/10 bg-slate-surface/70 px-4 py-3.5">
                  <div className="mb-3 text-center">
                    <h2 className="font-display text-sm font-semibold text-softwhite">Playlist selon mon humeur</h2>
                    <p className="mt-1 font-ui text-[11px] text-muted">Choisis une humeur pour découvrir plusieurs morceaux.</p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {MOOD_PLAYLISTS.map((mood) => (
                      <button
                        key={mood.label}
                        type="button"
                        onClick={() => handleSend(mood.prompt, mood.label)}
                        disabled={sending}
                        className="rounded-full border border-cyan-electric/20 bg-midnight px-3.5 py-2 font-ui text-xs font-medium text-softwhite hover:border-cyan-electric/55 hover:bg-cyan-electric/10 disabled:opacity-50 transition-all"
                      >
                        <span className="mr-1.5" aria-hidden="true">{mood.emoji}</span>{mood.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <div className="flex-1 space-y-6 pb-6">
                {messages.length === 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="surface-card rounded-3xl p-6 sm:p-8 text-center space-y-6"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-midnight border border-cyan-electric/35 text-cyan-electric shadow-[0_0_24px_-6px_rgba(34,211,238,0.45)]">
                      <Sparkles className="h-5 w-5" />
                    </div>

                    <div className="space-y-2 max-w-lg mx-auto">
                      <h2 className="font-display text-xl font-semibold text-softwhite sm:text-2xl">
                        {mode === "music"
                          ? "Quelle musique cherchez-vous ?"
                          : "Quel podcast voulez-vous écouter ?"}
                      </h2>
                      <p className="text-sm text-muted leading-relaxed">
                        Décrivez votre envie naturellement. Podly AI trouve de
                        vrais titres avec leur lien d’écoute.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {starterPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleSend(prompt)}
                          className="rounded-2xl border border-softwhite/10 bg-midnight/80 px-4 py-2.5 text-left font-ui text-xs text-softwhite/90 hover:border-cyan-electric/45 hover:bg-slate-elevated transition-all"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}

                <AnimatePresence initial={false}>
                  {messages.map((msg) => {
                    const recs = msg.action_json?.recommendations || [];
                    const suggestions = msg.action_json?.suggestions || [];

                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                        className={`flex flex-col gap-3 ${
                          msg.role === "user" ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                            msg.role === "user"
                              ? "bg-cyan-electric/15 border border-cyan-electric/35 text-softwhite rounded-br-md"
                              : "surface-card text-softwhite rounded-bl-md"
                          }`}
                        >
                          {msg.content}
                        </div>

                        {recs.length > 0 && (
                          <div className="grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2">
                            {recs.map((rec) => {
                              const isPlaying =
                                playingPreviewUrl === rec.preview_url;
                              const isFav = favorites.some(
                                (f) => f.item_key === rec.url
                              );

                              return (
                                <div
                                  key={rec.id}
                                  className="surface-card-interactive flex flex-col justify-between rounded-2xl p-4 space-y-3"
                                >
                                  <div className="flex items-start gap-3.5">
                                    {rec.artwork_url ? (
                                      <img
                                        src={rec.artwork_url}
                                        alt={rec.title}
                                        className="h-14 w-14 shrink-0 rounded-xl object-cover border border-softwhite/10"
                                      />
                                    ) : (
                                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-midnight border border-softwhite/10 text-cyan-electric">
                                        {rec.kind === "podcast" ? (
                                          <Mic className="h-5 w-5" />
                                        ) : (
                                          <Music className="h-5 w-5" />
                                        )}
                                      </div>
                                    )}

                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <span className="inline-flex items-center rounded-full bg-mint/10 border border-mint/30 px-2 py-0.5 font-ui text-[10px] font-semibold text-mint">
                                            {rec.kind === "podcast"
                                              ? "Podcast"
                                              : "Musique"}
                                          </span>
                                          {rec.duration_label && (
                                            <span className="inline-flex items-center gap-1 font-ui text-[10px] text-muted">
                                              <Clock className="h-2.5 w-2.5" />
                                              {rec.duration_label}
                                            </span>
                                          )}
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => toggleFavorite(rec)}
                                          className={`rounded-lg p-1.5 transition-colors ${
                                            isFav
                                              ? "text-cyan-electric bg-cyan-electric/15"
                                              : "text-muted hover:text-softwhite"
                                          }`}
                                          aria-label="Ajouter aux favoris"
                                        >
                                          <Heart
                                            className="h-4 w-4"
                                            fill={isFav ? "currentColor" : "none"}
                                          />
                                        </button>
                                      </div>

                                      <h3 className="font-display text-sm font-semibold text-softwhite line-clamp-1">
                                        {rec.title}
                                      </h3>
                                      <p className="font-ui text-xs text-muted line-clamp-1">
                                        {rec.creator} · {rec.source}
                                      </p>
                                    </div>
                                  </div>

                                  {rec.reason && (
                                    <p className="text-xs text-softwhite/85 leading-relaxed">
                                      {rec.reason}
                                    </p>
                                  )}

                                  <div className="flex items-center gap-2 pt-1">
                                    {rec.preview_url && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          togglePreview(rec.preview_url)
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 font-ui text-xs font-medium text-softwhite hover:border-mint/40 hover:text-mint transition-colors"
                                      >
                                        {isPlaying ? (
                                          <>
                                            <Pause className="h-3.5 w-3.5" />
                                            Pause
                                          </>
                                        ) : (
                                          <>
                                            <Play className="h-3.5 w-3.5" />
                                            Extrait
                                          </>
                                        )}
                                      </button>
                                    )}

                                    <a
                                      href={rec.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-electric/15 border border-cyan-electric/35 px-3 py-2 font-ui text-xs font-semibold text-cyan-electric hover:bg-cyan-electric/25 transition-colors"
                                    >
                                      Écouter
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {msg.role === "assistant" &&
                          msg.action_json?.playlist_mood &&
                          recs.filter((rec) => rec.kind === "music").length > 1 && (
                            <button
                              type="button"
                              disabled={savingPlaylistId === msg.id || savedPlaylistMessageIds.includes(msg.id)}
                              onClick={() =>
                                handleSavePlaylist(
                                  msg.id,
                                  msg.action_json?.playlist_mood || "",
                                  recs.filter((rec) => rec.kind === "music")
                                )
                              }
                              className="inline-flex items-center gap-2 self-start rounded-xl border border-mint/30 bg-mint/10 px-3.5 py-2 font-ui text-xs font-semibold text-mint hover:bg-mint/15 disabled:opacity-60 transition-colors"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {savedPlaylistMessageIds.includes(msg.id)
                                ? "Playlist enregistrée"
                                : savingPlaylistId === msg.id
                                  ? "Enregistrement..."
                                  : "Enregistrer cette playlist"}
                            </button>
                          )}

                        {suggestions.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {suggestions.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => handleSend(s)}
                                className="rounded-full border border-softwhite/10 bg-slate-surface px-3 py-1.5 font-ui text-xs text-muted hover:border-cyan-electric/45 hover:text-softwhite transition-colors"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                <AnimatePresence>
                  {sending && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="flex items-start"
                    >
                      <div className="surface-card inline-flex items-center gap-2 rounded-2xl rounded-bl-md px-4 py-3">
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-electric animate-bounce" />
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-mint animate-bounce"
                          style={{ animationDelay: "0.15s" }}
                        />
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-cyan-electric animate-bounce"
                          style={{ animationDelay: "0.3s" }}
                        />
                        <span className="font-ui text-xs text-muted ml-1">
                          Recherche en cours...
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div ref={chatEndRef} />
              </div>

              {/* Rounded Input Bar */}
              <div className="sticky bottom-3 z-20 pt-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="surface-card flex items-center gap-2 rounded-full p-2 pl-5 border-softwhite/15 focus-within:border-cyan-electric/50 transition-colors"
                >
                  {mode === "music" && (
                    <button
                      type="button"
                      onClick={() => void handleIdentifyMusic()}
                      disabled={musicRecognitionState !== "idle"}
                      title="Enregistre 8 secondes et envoie l’extrait à AudD pour identification."
                      aria-label="Identifier une musique avec AudD"
                      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-cyan-electric/25 bg-cyan-electric/10 px-3 text-cyan-electric transition hover:border-cyan-electric/60 hover:bg-cyan-electric/15 disabled:opacity-60"
                    >
                      {musicRecognitionState === "idle" ? <Music className="h-4 w-4" /> : <RefreshCw className="h-4 w-4 animate-spin" />}
                      <span className="hidden text-xs font-semibold sm:inline">
                        {musicRecognitionState === "recording" ? "Écoute…" : musicRecognitionState === "searching" ? "Recherche…" : "Identifier"}
                      </span>
                    </button>
                  )}
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      mode === "music"
                        ? "Ex: Je cherche une musique calme pour étudier..."
                        : "Ex: Je veux un podcast drôle en français..."
                    }
                    className="flex-1 bg-transparent text-sm text-softwhite placeholder:text-muted/70 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    className="btn-cyan flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
                    aria-label="Envoyer"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
                {mode === "music" && (
                  <div className="mt-2 space-y-2 px-3">
                    <p className="text-center font-ui text-[10px] text-muted/75">Le micro écoute 8 secondes ; l’extrait est envoyé à AudD pour trouver le titre.</p>
                    {musicRecognitionError && (
                      <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{musicRecognitionError}</p>
                    )}
                    {identifiedTrack && (
                      identifiedTrack.matched ? (
                        <div className="flex items-center gap-3 rounded-xl border border-mint/25 bg-slate-surface px-3 py-2.5">
                          {identifiedTrack.artwork_url ? <img src={identifiedTrack.artwork_url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-midnight text-cyan-electric"><Music className="h-5 w-5" /></div>}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-softwhite">{identifiedTrack.title}</p>
                            <p className="truncate text-[11px] text-muted">{identifiedTrack.artist}{identifiedTrack.album ? ` · ${identifiedTrack.album}` : ""}</p>
                          </div>
                          {identifiedTrack.song_link && <a href={identifiedTrack.song_link} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-electric px-3 py-2 text-[11px] font-semibold text-midnight">Écouter <ExternalLink className="h-3 w-3" /></a>}
                        </div>
                      ) : (
                        <p className="rounded-xl border border-softwhite/10 bg-slate-surface px-3 py-2 text-xs text-muted">{identifiedTrack.message || "Aucune musique reconnue. Essaie un extrait plus clair."}</p>
                      )
                    )}
                  </div>
                )}
              </div>
            </main>
          )}
        </div>

        <AnimatePresence>
          {keyModalOpen && (
            <ApiKeyModal
              status={status}
              onClose={() => setKeyModalOpen(false)}
              onSaved={(newStatus) => setStatus(newStatus)}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
