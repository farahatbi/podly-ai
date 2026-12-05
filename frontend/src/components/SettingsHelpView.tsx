"use client";

import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Terminal,
  Upload,
  MessageSquare,
  Scissors,
  Download,
  KeyRound,
} from "lucide-react";
import { SystemStatus } from "@/lib/types";

export function SettingsView({
  status,
  onOpenKeyConfig,
}: {
  status: SystemStatus | null;
  onOpenKeyConfig?: () => void;
}) {
  return (
    <div className="animate-fade-in space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-semibold text-softwhite">
          Settings
        </h1>
        <p className="text-sm text-muted">
          Pipeline status and server-side API configuration.
        </p>
      </div>

      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 font-ui text-sm font-semibold text-softwhite">
          <Cpu className="h-4 w-4 text-cyan-electric" />
          AI & Media Pipeline Status
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-softwhite/[0.08] bg-midnight p-4">
            <p className="font-ui text-xs text-muted">FFmpeg Engine</p>
            <div className="mt-1.5 flex items-center gap-2 font-ui text-sm font-medium text-softwhite">
              {status?.ffmpeg_ready ? (
                <CheckCircle2 className="h-4 w-4 text-cyan-electric" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-lavender" />
              )}
              <span>{status?.ffmpeg_ready ? "Ready" : "Not Found"}</span>
            </div>
          </div>

          <div className="rounded-xl border border-softwhite/[0.08] bg-midnight p-4">
            <p className="font-ui text-xs text-muted">Whisper</p>
            <div className="mt-1.5 flex items-center gap-2 font-ui text-sm font-medium text-softwhite">
              {status?.whisper_configured ? (
                <CheckCircle2 className="h-4 w-4 text-cyan-electric" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-lavender" />
              )}
              <span className="truncate">
                {status?.whisper_provider || "Key Needed"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-softwhite/[0.08] bg-midnight p-4">
            <p className="font-ui text-xs text-muted">LLM Analyzer</p>
            <div className="mt-1.5 flex items-center gap-2 font-ui text-sm font-medium text-softwhite">
              {status?.llm_configured ? (
                <CheckCircle2 className="h-4 w-4 text-cyan-electric" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-lavender" />
              )}
              <span className="truncate">
                {status?.llm_provider || "Key Needed"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="surface-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-ui text-sm font-semibold text-softwhite">
            <Terminal className="h-4 w-4 text-lavender" />
            API Key Configuration
          </div>
          {onOpenKeyConfig && (
            <button
              type="button"
              onClick={onOpenKeyConfig}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Configure Key
            </button>
          )}
        </div>
        <p className="text-xs text-muted leading-relaxed">
          Copy{" "}
          <code className="rounded bg-midnight px-1.5 py-0.5 text-cyan-electric">
            backend/.env.example
          </code>{" "}
          to{" "}
          <code className="rounded bg-midnight px-1.5 py-0.5 text-cyan-electric">
            backend/.env
          </code>{" "}
          and add one key, then restart the FastAPI server:
        </p>
        <pre className="overflow-x-auto rounded-xl border border-softwhite/[0.08] bg-midnight p-4 text-xs text-softwhite/90 font-mono">
{`OPENAI_API_KEY=sk-...
# or GROQ_API_KEY=gsk_...
# or GEMINI_API_KEY=AIza...`}
        </pre>
      </div>
    </div>
  );
}

export function HelpView() {
  const steps = [
    {
      icon: Upload,
      title: "1. Upload Episode",
      desc: "Drop an MP4, MOV, MP3, or WAV file directly inside the AI Agent workspace.",
    },
    {
      icon: MessageSquare,
      title: "2. Direct the Agent",
      desc: "Ask for funny moments, bold hooks, larger captions, or TikTok formatting.",
    },
    {
      icon: Scissors,
      title: "3. Review 4 Clips",
      desc: "Inspect timestamps and captions before rendering your vertical videos.",
    },
    {
      icon: Download,
      title: "4. Export & Share",
      desc: "Preview each captioned clip and download individually or as a ZIP.",
    },
  ];

  return (
    <div className="animate-fade-in space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-semibold text-softwhite">
          Help & Guide
        </h1>
        <p className="text-sm text-muted">
          Four simple steps from full episode to short-form clips.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {steps.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="surface-card rounded-2xl p-5 space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-midnight border border-softwhite/[0.08] text-cyan-electric">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="font-display text-sm font-semibold text-softwhite">
                {s.title}
              </h3>
              <p className="text-xs text-muted leading-relaxed">{s.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
