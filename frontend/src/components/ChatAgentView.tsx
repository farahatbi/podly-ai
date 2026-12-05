"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Send,
  Paperclip,
  Mic,
  MicOff,
  UploadCloud,
  Film,
  Music,
  Trash2,
  RefreshCw,
  Download,
  Edit3,
  Play,
  Pause,
  Loader2,
  Plus,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Eye,
} from "lucide-react";
import {
  AspectRatio,
  CaptionStyle,
  ChatMessage,
  ClipItem,
  ProjectItem,
  TargetPlatform,
} from "@/lib/types";
import { api, formatBytes, formatDuration } from "@/lib/api";
import ClipEditorModal from "./ClipEditorModal";
import HooksTitlesModal from "./HooksTitlesModal";
import { StatusBadge } from "./DashboardView";

interface ChatAgentViewProps {
  project: ProjectItem | null;
  onProjectChange: (project: ProjectItem | null) => void;
  onRefreshProjects: () => Promise<void>;
  onCreateNewProject: () => void;
}

const QUICK_PROMPTS = [
  "Find the most interesting moments in my podcast.",
  "Find the funniest moments.",
  "Make the captions bigger.",
  "Format for TikTok.",
];

const WAVE_HEIGHTS = [38, 72, 54, 90, 44, 82, 60, 96, 48, 76, 58, 86, 40, 68];

export default function ChatAgentView({
  project,
  onProjectChange,
  onRefreshProjects,
  onCreateNewProject,
}: ChatAgentViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [listening, setListening] = useState(false);
  const [showSourcePreview, setShowSourcePreview] = useState(false);
  const [mobilePane, setMobilePane] = useState<"chat" | "studio">("chat");
  const [editingClip, setEditingClip] = useState<ClipItem | null>(null);
  const [hooksClip, setHooksClip] = useState<ClipItem | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [previewingMomentId, setPreviewingMomentId] = useState<string | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const momentPreviewRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    let active = true;
    api
      .getChatHistory(project?.id || null)
      .then((msgs) => {
        if (active) setMessages(msgs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [project?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    if (
      !project ||
      !["transcribing", "analyzing", "rendering"].includes(project.status)
    ) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const fresh = await api.getProject(project.id);
        onProjectChange(fresh);
        if (["review_ready", "completed", "error"].includes(fresh.status)) {
          onRefreshProjects();
        }
      } catch {
        // ignore transient poll
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [project?.id, project?.status]);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["mp4", "mov", "mp3", "wav"].includes(ext)) {
      setUploadError("Supported formats: MP4, MOV, MP3, WAV.");
      return;
    }

    setUploadFileName(file.name);
    setUploadPct(0);
    try {
      const created = await api.uploadPodcast(
        file,
        (pct) => setUploadPct(pct),
        project?.target_platform || "TikTok"
      );
      setUploadPct(null);
      setUploadFileName(null);
      setShowSourcePreview(false);
      onProjectChange(created);
      await onRefreshProjects();
      const msgs = await api.getChatHistory(created.id);
      setMessages(msgs);
    } catch (err) {
      setUploadPct(null);
      setUploadFileName(null);
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handleRemovePodcast = async () => {
    if (!project) return;
    await api.deleteProject(project.id);
    setShowSourcePreview(false);
    onProjectChange(null);
    setMessages([]);
    await onRefreshProjects();
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    if (!textOverride) setInput("");
    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      project_id: project?.id || null,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await api.sendChat(text, project?.id || null);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        { ...optimisticUser, id: `user-${Date.now()}` },
        res.assistant_message,
      ]);
      if (res.project) {
        onProjectChange({ ...res.project, clips: res.clips });
        onRefreshProjects();
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Unable to reach the AI agent.",
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleStartAnalysis = async (instruction = "") => {
    if (!project) return;
    setUploadError(null);
    try {
      const updated = await api.analyzeProject(project.id, instruction, 4);
      onProjectChange(updated);
      setMobilePane("studio");
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Could not start analysis"
      );
    }
  };

  const handleRenderClips = async () => {
    if (!project) return;
    setUploadError(null);
    try {
      const updated = await api.renderProject(project.id);
      onProjectChange(updated);
      setMobilePane("studio");
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Could not start rendering"
      );
    }
  };

  const handleSettingChange = async (
    patch: Partial<
      Pick<
        ProjectItem,
        "caption_style" | "caption_font_size" | "aspect_ratio" | "target_platform"
      >
    >
  ) => {
    if (!project) return;
    const updated = await api.updateProjectSettings(project.id, patch);
    onProjectChange(updated);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setUploadError("Voice input is not supported in this browser.");
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const togglePlayClip = (clipId: string) => {
    const vid = videoRefs.current[clipId];
    if (!vid) return;
    if (vid.paused) {
      Object.entries(videoRefs.current).forEach(([id, el]) => {
        if (id !== clipId && el && !el.paused) el.pause();
      });
      vid.play();
      setPlayingClipId(clipId);
    } else {
      vid.pause();
      setPlayingClipId(null);
    }
  };

  const togglePreviewMoment = (clip: ClipItem) => {
    const el = momentPreviewRefs.current[clip.id];
    if (!el) return;
    if (!el.paused) {
      el.pause();
      setPreviewingMomentId(null);
      return;
    }
    Object.entries(momentPreviewRefs.current).forEach(([id, media]) => {
      if (id !== clip.id && media && !media.paused) media.pause();
    });
    el.currentTime = clip.start_time;
    el.play();
    setPreviewingMomentId(clip.id);
  };

  const toggleSelectClip = async (clip: ClipItem) => {
    if (!project) return;
    const nextVal = !Boolean(clip.is_selected);
    const updated = await api.updateClip(clip.id, { is_selected: nextVal });
    onProjectChange({
      ...project,
      clips: (project.clips || []).map((c) =>
        c.id === clip.id ? updated : c
      ),
    });
  };

  const clips = project?.clips || [];
  const selectedCount = clips.filter((c) => Boolean(c.is_selected)).length;
  const isProcessing = Boolean(
    project &&
      ["transcribing", "analyzing", "rendering"].includes(project.status)
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Mobile Switcher */}
      <div className="flex rounded-xl border border-softwhite/[0.08] bg-slate-surface p-1 lg:hidden">
        <button
          onClick={() => setMobilePane("chat")}
          className={`flex-1 rounded-lg py-2 font-ui text-xs font-semibold transition-colors ${
            mobilePane === "chat"
              ? "bg-lavender text-midnight"
              : "text-muted"
          }`}
        >
          AI Agent
        </button>
        <button
          onClick={() => setMobilePane("studio")}
          className={`flex-1 rounded-lg py-2 font-ui text-xs font-semibold transition-colors ${
            mobilePane === "studio"
              ? "bg-lavender text-midnight"
              : "text-muted"
          }`}
        >
          Clip Gallery {clips.length > 0 ? `(${clips.length})` : ""}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT: Conversational Workspace & Compact Upload */}
        <div
          className={`surface-card flex flex-col rounded-2xl overflow-hidden lg:col-span-5 h-[calc(100vh-8.5rem)] ${
            mobilePane === "chat" ? "flex" : "hidden lg:flex"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileUpload(file);
          }}
        >
          {/* Agent Header */}
          <div className="flex items-center justify-between border-b border-softwhite/[0.08] px-5 py-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg bg-midnight border transition-all duration-300 ${
                  sending || isProcessing
                    ? "border-cyan-electric/60 shadow-[0_0_16px_-4px_rgba(112,225,245,0.6)]"
                    : "border-lavender/35 shadow-[0_0_14px_-6px_rgba(196,167,255,0.4)]"
                }`}
              >
                <Sparkles
                  className={`h-4 w-4 ${
                    sending || isProcessing
                      ? "text-cyan-electric animate-pulse"
                      : "text-lavender"
                  }`}
                />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-softwhite">
                  Podly AI Agent
                </h2>
                <p className="font-ui text-[11px] text-muted">
                  {project ? project.title : "Conversational Editor"}
                </p>
              </div>
            </div>
            {project && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onCreateNewProject}
                className="inline-flex items-center gap-1 rounded-lg border border-softwhite/10 bg-midnight px-2.5 py-1.5 font-ui text-[11px] font-medium text-muted hover:border-lavender/35 hover:text-softwhite transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </motion.button>
            )}
          </div>

          {/* Compact Podcast Upload & Animated Waveform Area */}
          <div className="border-b border-softwhite/[0.08] bg-midnight/50 px-4 py-3 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp4,.mov,.mp3,.wav"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
                e.target.value = "";
              }}
            />

            <AnimatePresence mode="wait">
              {uploadPct !== null ? (
                <motion.div
                  key="uploading"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="space-y-2 rounded-xl border border-cyan-electric/35 bg-slate-surface p-3 shadow-[0_0_20px_-8px_rgba(112,225,245,0.3)]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-softwhite">
                      Uploading {uploadFileName}
                    </span>
                    <span className="font-ui font-semibold text-cyan-electric">
                      {uploadPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-midnight">
                    <div
                      className="h-full bg-gradient-to-r from-lavender to-cyan-electric transition-all duration-200"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </motion.div>
              ) : project ? (
                <motion.div
                  key="uploaded"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className={`space-y-2.5 rounded-xl border bg-slate-surface p-3 transition-all duration-300 ${
                    isProcessing
                      ? "border-cyan-electric/40 shadow-[0_0_24px_-8px_rgba(112,225,245,0.3)]"
                      : "border-softwhite/[0.08]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-midnight text-cyan-electric border border-softwhite/[0.06]">
                        {project.media_type === "video" ? (
                          <Film className="h-4 w-4" />
                        ) : (
                          <Music className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-ui text-xs font-semibold text-softwhite">
                          {project.source_filename}
                        </p>
                        <p className="font-ui text-[11px] text-muted">
                          {formatBytes(project.file_size)} ·{" "}
                          {formatDuration(project.duration_seconds)}
                        </p>
                      </div>
                    </div>

                    {/* Animated Waveform (energizes during processing) */}
                    <div
                      className="hidden sm:flex items-center gap-0.5 h-6 px-2"
                      aria-hidden="true"
                    >
                      {WAVE_HEIGHTS.map((h, idx) => (
                        <motion.span
                          key={idx}
                          animate={{
                            scaleY: isProcessing ? [0.3, 1, 0.4] : [0.45, 0.72, 0.45],
                          }}
                          transition={{
                            duration: isProcessing ? 0.65 : 1.8,
                            repeat: Infinity,
                            delay: idx * 0.06,
                            ease: "easeInOut",
                          }}
                          className={`w-[2px] origin-center rounded-full ${
                            isProcessing
                              ? "bg-cyan-electric shadow-[0_0_6px_rgba(112,225,245,0.75)]"
                              : "bg-lavender/65"
                          }`}
                          style={{ height: `${h}%` }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-softwhite/[0.06] pt-2">
                    <button
                      type="button"
                      onClick={() => setShowSourcePreview((v) => !v)}
                      className="inline-flex items-center gap-1.5 font-ui text-[11px] font-medium text-cyan-electric hover:underline transition"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {showSourcePreview ? "Hide Preview" : "Preview Media"}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-softwhite/10 px-2.5 py-1 font-ui text-[11px] font-medium text-muted hover:border-lavender/35 hover:text-softwhite transition-colors"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={handleRemovePodcast}
                        className="rounded-lg border border-rose-400/20 p-1 text-rose-300 hover:bg-rose-500/15 transition-colors"
                        aria-label="Remove podcast"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {showSourcePreview && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden pt-1"
                      >
                        {project.media_type === "video" ? (
                          <video
                            controls
                            src={api.projectSourceUrl(project.id)}
                            className="w-full max-h-40 rounded-lg bg-midnight"
                          />
                        ) : (
                          <audio
                            controls
                            src={api.projectSourceUrl(project.id)}
                            className="w-full h-9"
                          />
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ) : (
                <motion.button
                  key="dropzone"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  whileHover={{ scale: 1.008 }}
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex w-full items-center justify-between rounded-xl border border-dashed px-4 py-3.5 text-left transition-all duration-200 ${
                    isDragging
                      ? "border-cyan-electric bg-slate-surface shadow-[0_0_22px_-6px_rgba(112,225,245,0.35)]"
                      : "border-softwhite/15 bg-slate-surface/50 hover:border-lavender/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <UploadCloud className="h-5 w-5 shrink-0 text-cyan-electric" />
                    <div>
                      <p className="font-ui text-xs font-semibold text-softwhite">
                        Upload Podcast
                      </p>
                      <p className="text-[11px] text-muted">
                        Drag & drop MP4, MOV, MP3, or WAV
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-lavender/15 border border-lavender/25 px-2.5 py-1 font-ui text-[11px] font-semibold text-lavender">
                    Browse
                  </span>
                </motion.button>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {uploadError && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="text-xs text-rose-300"
                >
                  {uploadError}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {/* Chat Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
            {messages.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-softwhite/[0.08] bg-midnight/60 p-4 space-y-1.5"
              >
                <p className="font-ui text-xs font-semibold text-lavender">
                  Podly AI
                </p>
                <p className="text-xs text-muted leading-relaxed">
                  Upload a podcast above and tell me what moments to highlight.
                  I can also adjust caption size, style, or platform format.
                </p>
              </motion.div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-[0_6px_18px_-8px_rgba(3,6,18,0.55)] ${
                      msg.role === "user"
                        ? "bg-slate-elevated border border-lavender/35 text-softwhite"
                        : "bg-midnight/85 border border-softwhite/[0.08] text-softwhite/95"
                    }`}
                  >
                    {msg.content}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <AnimatePresence>
              {sending && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="flex justify-start"
                >
                  <div className="ai-shimmer-bar inline-flex items-center gap-1.5 rounded-2xl border border-cyan-electric/25 px-4 py-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-electric animate-bounce" />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-lavender animate-bounce"
                      style={{ animationDelay: "0.15s" }}
                    />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-cyan-electric animate-bounce"
                      style={{ animationDelay: "0.3s" }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={chatEndRef} />
          </div>

          {/* Quick Suggestion Prompts */}
          <div className="flex gap-2 overflow-x-auto px-4 pb-2.5">
            {QUICK_PROMPTS.map((qp) => (
              <motion.button
                key={qp}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSend(qp)}
                className="shrink-0 rounded-full border border-softwhite/10 bg-midnight/75 px-3 py-1 font-ui text-[11px] text-muted hover:border-lavender/40 hover:text-softwhite transition-colors"
              >
                {qp}
              </motion.button>
            ))}
          </div>

          {/* Clean Message Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 border-t border-softwhite/[0.08] bg-midnight/70 p-3"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl p-2 text-muted hover:bg-slate-surface hover:text-softwhite transition-colors"
              title="Attach podcast"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message Podly AI..."
              className="flex-1 bg-transparent text-xs text-softwhite placeholder:text-muted/70 focus:outline-none"
            />

            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`rounded-xl p-2 transition-colors ${
                listening
                  ? "bg-rose-500/20 text-rose-300"
                  : "text-muted hover:bg-slate-surface hover:text-softwhite"
              }`}
              title="Voice input"
            >
              {listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="btn-primary rounded-xl p-2.5 disabled:opacity-40"
              title="Send"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* RIGHT: Clip Gallery & Studio Controls */}
        <div
          className={`surface-card flex flex-col rounded-2xl p-6 lg:col-span-7 h-[calc(100vh-8.5rem)] overflow-y-auto space-y-6 ${
            mobilePane === "studio" ? "flex" : "hidden lg:flex"
          }`}
        >
          {!project ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-1 flex-col items-center justify-center text-center space-y-3 py-12"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-midnight border border-softwhite/[0.08] text-lavender shadow-[0_0_24px_-8px_rgba(196,167,255,0.4)]">
                <Film className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-semibold text-softwhite">
                Clip Gallery
              </h3>
              <p className="max-w-xs text-xs text-muted leading-relaxed">
                Upload a podcast episode to transcribe speech, review 4
                selected moments, and export vertical clips.
              </p>
            </motion.div>
          ) : (
            <>
              {/* Studio Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-softwhite/[0.08] pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-lg font-semibold text-softwhite">
                      {project.title}
                    </h2>
                    <StatusBadge status={project.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {project.progress_message}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  {project.status === "uploaded" && (
                    <button
                      onClick={() => handleStartAnalysis()}
                      className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Analyze Episode
                    </button>
                  )}

                  {project.status === "review_ready" && (
                    <button
                      disabled={selectedCount === 0}
                      onClick={handleRenderClips}
                      className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs disabled:opacity-45"
                    >
                      <Film className="h-3.5 w-3.5" />
                      Export Selected ({selectedCount})
                    </button>
                  )}

                  {project.status === "completed" && (
                    <>
                      <a
                        href={api.downloadAllUrl(project.id)}
                        className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download All Clips
                      </a>
                      <button
                        onClick={handleRenderClips}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 font-ui text-xs font-medium text-muted hover:border-lavender/35 hover:text-softwhite transition-colors"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Error Notification */}
              <AnimatePresence>
                {project.status === "error" && project.error_message && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="flex items-start gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-xs text-rose-200"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" />
                    <div className="space-y-2">
                      <p>{project.error_message}</p>
                      <button
                        onClick={() => handleStartAnalysis()}
                        className="rounded-lg bg-midnight px-3 py-1 font-ui text-[11px] font-semibold text-softwhite hover:bg-slate-elevated transition-colors"
                      >
                        Retry Analysis
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Compact Studio Settings */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-softwhite/[0.08] bg-midnight/70 p-2.5 hover:border-lavender/25 transition-colors">
                  <label className="block font-ui text-[10px] text-muted mb-1">
                    Platform
                  </label>
                  <select
                    value={project.target_platform}
                    onChange={(e) =>
                      handleSettingChange({
                        target_platform: e.target.value as TargetPlatform,
                      })
                    }
                    className="w-full bg-transparent text-xs font-medium text-softwhite focus:outline-none"
                  >
                    <option className="bg-midnight" value="TikTok">
                      TikTok
                    </option>
                    <option className="bg-midnight" value="Instagram Reels">
                      Instagram Reels
                    </option>
                    <option className="bg-midnight" value="YouTube Shorts">
                      YouTube Shorts
                    </option>
                  </select>
                </div>

                <div className="rounded-xl border border-softwhite/[0.08] bg-midnight/70 p-2.5 hover:border-lavender/25 transition-colors">
                  <label className="block font-ui text-[10px] text-muted mb-1">
                    Aspect Ratio
                  </label>
                  <select
                    value={project.aspect_ratio}
                    onChange={(e) =>
                      handleSettingChange({
                        aspect_ratio: e.target.value as AspectRatio,
                      })
                    }
                    className="w-full bg-transparent text-xs font-medium text-softwhite focus:outline-none"
                  >
                    <option className="bg-midnight" value="9:16">
                      9:16 Vertical
                    </option>
                    <option className="bg-midnight" value="1:1">
                      1:1 Square
                    </option>
                    <option className="bg-midnight" value="16:9">
                      16:9 Wide
                    </option>
                  </select>
                </div>

                <div className="rounded-xl border border-softwhite/[0.08] bg-midnight/70 p-2.5 hover:border-lavender/25 transition-colors">
                  <label className="block font-ui text-[10px] text-muted mb-1">
                    Caption Style
                  </label>
                  <select
                    value={project.caption_style}
                    onChange={(e) =>
                      handleSettingChange({
                        caption_style: e.target.value as CaptionStyle,
                      })
                    }
                    className="w-full bg-transparent text-xs font-medium text-softwhite focus:outline-none"
                  >
                    <option className="bg-midnight" value="bold-pop">
                      Bold Pop
                    </option>
                    <option className="bg-midnight" value="minimal-clean">
                      Minimal Clean
                    </option>
                    <option className="bg-midnight" value="neon-glow">
                      Neon Glow
                    </option>
                    <option className="bg-midnight" value="karaoke-box">
                      Karaoke Box
                    </option>
                  </select>
                </div>

                <div className="rounded-xl border border-softwhite/[0.08] bg-midnight/70 p-2.5 hover:border-lavender/25 transition-colors">
                  <label className="block font-ui text-[10px] text-muted mb-1">
                    Caption Size
                  </label>
                  <select
                    value={project.caption_font_size}
                    onChange={(e) =>
                      handleSettingChange({
                        caption_font_size: Number(e.target.value),
                      })
                    }
                    className="w-full bg-transparent text-xs font-medium text-softwhite focus:outline-none"
                  >
                    <option className="bg-midnight" value={40}>
                      Medium (40px)
                    </option>
                    <option className="bg-midnight" value={52}>
                      Large (52px)
                    </option>
                    <option className="bg-midnight" value={64}>
                      Extra Large (64px)
                    </option>
                  </select>
                </div>
              </div>

              {/* Active AI Processing Banner */}
              <AnimatePresence>
                {isProcessing && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="ai-shimmer-bar flex items-center gap-3 rounded-xl border border-cyan-electric/35 p-4 shadow-[0_0_24px_-8px_rgba(112,225,245,0.3)]"
                  >
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-cyan-electric shrink-0" />
                    <p className="font-ui text-xs font-medium text-softwhite">
                      {project.progress_message}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 4-Clip Results Gallery */}
              {clips.length > 0 && (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {clips.map((clip, idx) => {
                    const isRendered =
                      clip.status === "completed" && Boolean(clip.video_path);
                    const isPlaying = playingClipId === clip.id;
                    const isSelected = Boolean(clip.is_selected);
                    const isPreviewingMoment = previewingMomentId === clip.id;

                    return (
                      <motion.div
                        key={clip.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: 0.06 * idx,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`surface-card-interactive flex flex-col overflow-hidden rounded-2xl bg-midnight/75 transition-opacity ${
                          !isSelected && !isRendered ? "opacity-65" : ""
                        }`}
                      >
                        <div className="relative aspect-[9/16] max-h-72 w-full bg-midnight overflow-hidden">
                          {isRendered ? (
                            <>
                              <video
                                ref={(el) => {
                                  videoRefs.current[clip.id] = el;
                                }}
                                src={api.clipVideoUrl(
                                  clip.id,
                                  false,
                                  project.updated_at
                                )}
                                poster={
                                  clip.thumbnail_path
                                    ? api.clipThumbUrl(
                                        clip.id,
                                        project.updated_at
                                      )
                                    : undefined
                                }
                                playsInline
                                onEnded={() => setPlayingClipId(null)}
                                className="h-full w-full object-contain"
                              />
                              <motion.button
                                whileHover={{ scale: 1.08 }}
                                whileTap={{ scale: 0.94 }}
                                onClick={() => togglePlayClip(clip.id)}
                                className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-midnight/85 border border-softwhite/15 text-softwhite hover:border-lavender hover:text-lavender hover:shadow-[0_0_16px_-4px_rgba(196,167,255,0.6)] transition-all"
                                aria-label={isPlaying ? "Pause clip" : "Play clip"}
                              >
                                {isPlaying ? (
                                  <Pause className="h-4 w-4" />
                                ) : (
                                  <Play className="h-4 w-4 ml-0.5" />
                                )}
                              </motion.button>
                            </>
                          ) : (
                            <div className="relative flex h-full w-full flex-col items-center justify-center p-4 text-center space-y-2.5">
                              {/* Source Segment Preview Player */}
                              <video
                                ref={(el) => {
                                  momentPreviewRefs.current[clip.id] = el;
                                }}
                                src={api.projectSourceUrl(project.id)}
                                playsInline
                                onTimeUpdate={(e) => {
                                  if (
                                    e.currentTarget.currentTime >= clip.end_time
                                  ) {
                                    e.currentTarget.pause();
                                    setPreviewingMomentId(null);
                                  }
                                }}
                                onEnded={() => setPreviewingMomentId(null)}
                                className={
                                  project.media_type === "video"
                                    ? "absolute inset-0 h-full w-full object-cover opacity-55"
                                    : "hidden"
                                }
                              />
                              <div className="relative z-10 flex flex-col items-center space-y-2">
                                {clip.status === "rendering" ? (
                                  <Loader2 className="h-5 w-5 animate-spin text-cyan-electric" />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => togglePreviewMoment(clip)}
                                    className="flex h-10 w-10 items-center justify-center rounded-full bg-midnight/85 border border-cyan-electric/45 text-cyan-electric hover:scale-105 transition-transform"
                                    title="Preview this highlight"
                                  >
                                    {isPreviewingMoment ? (
                                      <Pause className="h-4 w-4" />
                                    ) : (
                                      <Play className="h-4 w-4 ml-0.5" />
                                    )}
                                  </button>
                                )}
                                <p className="font-ui text-xs font-medium text-softwhite">
                                  {clip.status === "rendering"
                                    ? "Rendering..."
                                    : isPreviewingMoment
                                    ? "Playing Moment"
                                    : "Preview Moment"}
                                </p>
                                <p className="font-ui text-[11px] text-muted">
                                  {formatDuration(clip.start_time)} –{" "}
                                  {formatDuration(clip.end_time)}
                                </p>
                              </div>
                            </div>
                          )}

                          <span className="absolute top-3 left-3 z-10 rounded-full bg-midnight/85 border border-softwhite/10 px-2.5 py-0.5 font-ui text-[10px] font-semibold text-cyan-electric">
                            #{clip.clip_index} · {clip.category}
                          </span>
                          <span className="absolute top-3 right-3 z-10 rounded-full bg-midnight/85 border border-softwhite/10 px-2 py-0.5 font-ui text-[10px] font-medium text-softwhite">
                            {formatDuration(clip.duration)}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-display text-sm font-semibold text-softwhite line-clamp-1">
                                {clip.title}
                              </h4>
                              {!isRendered && clip.status !== "rendering" && (
                                <button
                                  type="button"
                                  onClick={() => toggleSelectClip(clip)}
                                  className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-ui text-[10px] font-semibold transition-colors ${
                                    isSelected
                                      ? "border-lavender/45 bg-lavender/15 text-lavender"
                                      : "border-softwhite/10 bg-midnight text-muted"
                                  }`}
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  {isSelected ? "Selected" : "Skipped"}
                                </button>
                              )}
                            </div>

                            {clip.hook_reason && (
                              <p className="mt-1.5 text-[11px] text-muted line-clamp-2 leading-relaxed">
                                {clip.hook_reason}
                              </p>
                            )}

                            {clip.captions_json?.length > 0 && (
                              <p className="mt-2 rounded-lg bg-slate-surface/80 px-2.5 py-1.5 text-[11px] text-softwhite/85 line-clamp-2">
                                &ldquo;{clip.captions_json[0].text}&rdquo;
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => setHooksClip(clip)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-electric/30 bg-midnight px-3 py-2 font-ui text-xs font-medium text-cyan-electric hover:bg-slate-surface transition-all"
                              title="AI Hooks, Title & Hashtags"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Hooks
                            </button>

                            <button
                              onClick={() => setEditingClip(clip)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-softwhite/10 bg-slate-surface py-2 font-ui text-xs font-medium text-softwhite hover:border-lavender/40 hover:shadow-[0_0_16px_-6px_rgba(196,167,255,0.35)] transition-all"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            {isRendered && (
                              <a
                                href={api.clipVideoUrl(
                                  clip.id,
                                  true,
                                  project.updated_at
                                )}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-lavender/15 border border-lavender/35 py-2 font-ui text-xs font-semibold text-lavender hover:bg-lavender/25 hover:shadow-[0_0_16px_-6px_rgba(196,167,255,0.45)] transition-all"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download
                              </a>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {project && editingClip && (
          <ClipEditorModal
            project={project}
            clip={editingClip}
            onClose={() => setEditingClip(null)}
            onUpdated={(fresh) => {
              onProjectChange(fresh);
              onRefreshProjects();
            }}
          />
        )}
        {project && hooksClip && (
          <HooksTitlesModal
            project={project}
            clip={hooksClip}
            onClose={() => setHooksClip(null)}
            onUpdated={(fresh) => {
              onProjectChange(fresh);
              onRefreshProjects();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
