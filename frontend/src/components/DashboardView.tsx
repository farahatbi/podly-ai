"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Film,
  Scissors,
  Clock,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { DashboardStats, ProjectItem } from "@/lib/types";
import { api, formatDuration } from "@/lib/api";

interface DashboardViewProps {
  stats: DashboardStats;
  projects: ProjectItem[];
  onStartNew: () => void;
  onOpenProject: (project: ProjectItem) => void;
  onViewAllProjects: () => void;
}

export function StatusBadge({ status }: { status: ProjectItem["status"] }) {
  const map: Record<
    ProjectItem["status"],
    { label: string; cls: string; icon: React.ReactNode }
  > = {
    uploaded: {
      label: "Ready",
      cls: "bg-slate-elevated text-softwhite border-softwhite/15",
      icon: <Sparkles className="h-3 w-3 text-lavender" />,
    },
    transcribing: {
      label: "Transcribing",
      cls: "bg-slate-elevated text-cyan-electric border-cyan-electric/35 shadow-[0_0_12px_-4px_rgba(112,225,245,0.45)]",
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    analyzing: {
      label: "Analyzing",
      cls: "bg-slate-elevated text-lavender border-lavender/40 shadow-[0_0_12px_-4px_rgba(196,167,255,0.45)]",
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    review_ready: {
      label: "Review",
      cls: "bg-slate-elevated text-lavender border-lavender/40",
      icon: <Sparkles className="h-3 w-3" />,
    },
    rendering: {
      label: "Rendering",
      cls: "bg-slate-elevated text-cyan-electric border-cyan-electric/40 shadow-[0_0_12px_-4px_rgba(112,225,245,0.45)]",
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    completed: {
      label: "Completed",
      cls: "bg-slate-elevated text-cyan-electric border-cyan-electric/30",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    error: {
      label: "Attention",
      cls: "bg-rose-500/15 text-rose-200 border-rose-400/30",
      icon: <AlertCircle className="h-3 w-3" />,
    },
  };
  const cfg = map[status] || map.uploaded;
  return (
    <span
      className={`font-ui inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export default function DashboardView({
  stats,
  projects,
  onStartNew,
  onOpenProject,
  onViewAllProjects,
}: DashboardViewProps) {
  const recent = projects.slice(0, 6);

  return (
    <div className="space-y-10">
      {/* Welcome Section */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="surface-card relative overflow-hidden rounded-2xl p-7 sm:p-10"
      >
        <div className="subtle-accent-line animate-gradient-soft absolute inset-x-0 top-0 h-[2px]" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lavender/[0.09] blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl space-y-2.5">
            <span className="font-ui inline-block text-xs font-semibold uppercase tracking-wider text-cyan-electric">
              Podly AI Studio
            </span>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-softwhite sm:text-3xl">
              Your Podcast, Smarter with AI.
            </h1>
            <p className="text-sm text-muted leading-relaxed">
              Turn full episodes into four captioned short-form clips ready for
              TikTok, Reels, and Shorts.
            </p>
          </div>

          <button
            onClick={onStartNew}
            className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
          >
            <Plus className="h-4 w-4" />
            Start New Project
          </button>
        </div>
      </motion.section>

      {/* Refined Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total Projects",
            value: stats.total_projects,
            icon: Film,
            color: "text-lavender",
          },
          {
            label: "Clips Generated",
            value: stats.clips_generated,
            icon: Scissors,
            color: "text-cyan-electric",
          },
          {
            label: "Processing Time",
            value: `${stats.processing_time_seconds.toFixed(1)}s`,
            icon: Clock,
            color: "text-lavender",
          },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.3,
                delay: 0.06 * (idx + 1),
                ease: [0.16, 1, 0.3, 1],
              }}
              className="surface-card-interactive rounded-2xl p-5 flex items-center gap-4"
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl bg-midnight border border-softwhite/[0.08] ${item.color}`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="font-ui text-xs text-muted">{item.label}</p>
                <p className="font-display text-xl font-semibold text-softwhite mt-0.5">
                  {item.value}
                </p>
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-softwhite">
            Recent Projects
          </h2>
          {projects.length > 0 && (
            <button
              onClick={onViewAllProjects}
              className="font-ui text-xs font-medium text-cyan-electric hover:underline transition"
            >
              View all
            </button>
          )}
        </div>

        {recent.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="surface-card rounded-2xl p-10 text-center space-y-3"
          >
            <p className="text-sm text-muted">
              No projects yet. Upload your first episode to begin.
            </p>
            <button
              onClick={onStartNew}
              className="inline-flex items-center gap-2 rounded-xl border border-lavender/35 bg-midnight px-4 py-2 font-ui text-xs font-semibold text-lavender hover:bg-slate-elevated hover:shadow-[0_0_20px_-6px_rgba(196,167,255,0.35)] transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Upload Podcast
            </button>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {recent.map((project, idx) => (
              <motion.button
                key={project.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.3,
                  delay: 0.05 * idx,
                  ease: [0.16, 1, 0.3, 1],
                }}
                onClick={() => onOpenProject(project)}
                className="surface-card-interactive group flex flex-col overflow-hidden rounded-2xl text-left"
              >
                <div className="relative h-36 w-full overflow-hidden bg-midnight">
                  {project.thumbnail_path ? (
                    <img
                      src={api.projectThumbUrl(project.id)}
                      alt={project.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Film className="h-7 w-7 text-muted/40" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-midnight/90 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between">
                    <StatusBadge status={project.status} />
                    <span className="rounded-md bg-midnight/80 px-2 py-0.5 font-ui text-[11px] font-medium text-softwhite">
                      {formatDuration(project.duration_seconds)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-semibold text-softwhite">
                      {project.title}
                    </h3>
                    <p className="mt-1 font-ui text-xs text-muted">
                      {project.clip_count || 0} clips · {project.target_platform}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-electric" />
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
