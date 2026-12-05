"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Search, Trash2, FolderOpen, Film, Plus } from "lucide-react";
import { ProjectItem } from "@/lib/types";
import { api, formatDuration } from "@/lib/api";
import { StatusBadge } from "./DashboardView";

interface ProjectsViewProps {
  projects: ProjectItem[];
  onOpenProject: (project: ProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onStartNew: () => void;
}

export default function ProjectsView({
  projects,
  onOpenProject,
  onDeleteProject,
  onStartNew,
}: ProjectsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.source_filename.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteProject(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-softwhite">
            My Projects
          </h1>
          <p className="text-sm text-muted">
            Manage uploaded episodes and generated clip sets.
          </p>
        </div>

        <button
          onClick={onStartNew}
          className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
        >
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {/* Search & Filters */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by podcast title or filename..."
            className="w-full rounded-xl border border-softwhite/10 bg-midnight pl-10 pr-4 py-2 text-sm text-softwhite placeholder:text-muted/70 focus:border-lavender focus:outline-none transition-colors"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2 text-sm text-softwhite focus:border-lavender focus:outline-none transition-colors"
        >
          <option value="all">All Statuses</option>
          <option value="uploaded">Ready</option>
          <option value="review_ready">Review</option>
          <option value="completed">Completed</option>
          <option value="error">Attention</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <p className="text-sm text-muted">No matching projects found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project, idx) => (
            <motion.div
              key={project.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: 0.04 * idx,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="surface-card-interactive flex flex-col overflow-hidden rounded-2xl"
            >
              <div className="relative h-36 bg-midnight">
                {project.thumbnail_path ? (
                  <img
                    src={api.projectThumbUrl(project.id)}
                    alt={project.title}
                    className="h-full w-full object-cover"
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

              <div className="flex flex-1 flex-col justify-between p-4 space-y-4">
                <div>
                  <h3 className="truncate font-display text-sm font-semibold text-softwhite">
                    {project.title}
                  </h3>
                  <p className="mt-1 font-ui text-xs text-muted">
                    {new Date(project.created_at).toLocaleDateString()} ·{" "}
                    {project.clip_count || 0} clips · {project.aspect_ratio}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpenProject(project)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 font-ui text-xs font-semibold text-softwhite hover:border-lavender/40 hover:shadow-[0_0_16px_-6px_rgba(196,167,255,0.35)] transition-all"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-cyan-electric" />
                    Open
                  </button>
                  <button
                    disabled={deletingId === project.id}
                    onClick={() => handleDelete(project.id)}
                    className="inline-flex items-center justify-center rounded-xl border border-rose-400/20 bg-midnight p-2 text-rose-300 hover:bg-rose-500/15 disabled:opacity-50 transition-colors"
                    aria-label="Delete project"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
