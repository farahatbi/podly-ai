"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { X, Save, RefreshCw, Loader2 } from "lucide-react";
import {
  AspectRatio,
  CaptionSegment,
  CaptionStyle,
  ClipItem,
  ProjectItem,
} from "@/lib/types";
import { api } from "@/lib/api";

interface ClipEditorModalProps {
  project: ProjectItem;
  clip: ClipItem;
  onClose: () => void;
  onUpdated: (updatedProject: ProjectItem) => void;
}

const STYLES: { id: CaptionStyle; label: string }[] = [
  { id: "bold-pop", label: "Bold Pop" },
  { id: "minimal-clean", label: "Minimal Clean" },
  { id: "neon-glow", label: "Neon Glow" },
  { id: "karaoke-box", label: "Karaoke Box" },
];

const RATIOS: AspectRatio[] = ["9:16", "1:1", "16:9"];

export default function ClipEditorModal({
  project,
  clip,
  onClose,
  onUpdated,
}: ClipEditorModalProps) {
  const [title, setTitle] = useState(clip.title);
  const [startTime, setStartTime] = useState(clip.start_time.toString());
  const [endTime, setEndTime] = useState(clip.end_time.toString());
  const [captions, setCaptions] = useState<CaptionSegment[]>(
    clip.captions_json || []
  );
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(
    project.caption_style
  );
  const [fontSize, setFontSize] = useState<number>(project.caption_font_size);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    project.aspect_ratio
  );
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCaptionChange = (idx: number, text: string) => {
    setCaptions((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, text } : c))
    );
  };

  const handleSave = async (andRegenerate: boolean) => {
    setError(null);
    const startVal = parseFloat(startTime);
    const endVal = parseFloat(endTime);
    if (isNaN(startVal) || isNaN(endVal) || endVal <= startVal + 1) {
      setError("End time must be at least 1 second after start time.");
      return;
    }

    try {
      if (andRegenerate) setRegenerating(true);
      else setSaving(true);

      await api.updateProjectSettings(project.id, {
        caption_style: captionStyle,
        caption_font_size: fontSize,
        aspect_ratio: aspectRatio,
      });

      await api.updateClip(clip.id, {
        title,
        start_time: startVal,
        end_time: endVal,
        captions,
      });

      if (andRegenerate) {
        await api.regenerateClip(clip.id);
      }

      const fresh = await api.getProject(project.id);
      onUpdated(fresh);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSaving(false);
      setRegenerating(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.97 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="surface-card modal-shadow w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-softwhite/[0.08] pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-softwhite">
              Edit Clip #{clip.clip_index}
            </h3>
            <p className="text-xs text-muted">
              Adjust timing, captions, style, and aspect ratio.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-muted hover:bg-midnight hover:text-softwhite transition-colors"
            aria-label="Close editor"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block font-ui text-xs font-medium text-muted mb-1.5">
              Clip Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2.5 text-sm text-softwhite focus:border-lavender focus:outline-none transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-ui text-xs font-medium text-muted mb-1.5">
                Start Time (sec)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2 text-sm text-softwhite focus:border-lavender focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block font-ui text-xs font-medium text-muted mb-1.5">
                End Time (sec)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2 text-sm text-softwhite focus:border-lavender focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-ui text-xs font-medium text-muted mb-1.5">
                Caption Style
              </label>
              <select
                value={captionStyle}
                onChange={(e) => setCaptionStyle(e.target.value as CaptionStyle)}
                className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 text-sm text-softwhite focus:border-lavender focus:outline-none transition-colors"
              >
                {STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-ui text-xs font-medium text-muted mb-1.5">
                Font Size ({fontSize}px)
              </label>
              <input
                type="range"
                min={32}
                max={80}
                step={4}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-lavender mt-2"
              />
            </div>

            <div>
              <label className="block font-ui text-xs font-medium text-muted mb-1.5">
                Aspect Ratio
              </label>
              <div className="flex gap-1.5">
                {RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`flex-1 rounded-lg border py-2 font-ui text-xs font-semibold transition-all ${
                      aspectRatio === r
                        ? "border-lavender bg-lavender/15 text-lavender shadow-[0_0_14px_-6px_rgba(196,167,255,0.5)]"
                        : "border-softwhite/10 bg-midnight text-muted hover:text-softwhite"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-ui text-xs font-medium text-muted mb-2">
              Synchronized Captions
            </label>
            <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
              {captions.map((seg, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 text-[11px] font-mono text-muted">
                    {seg.start.toFixed(1)}s–{seg.end.toFixed(1)}s
                  </span>
                  <input
                    type="text"
                    value={seg.text}
                    onChange={(e) => handleCaptionChange(idx, e.target.value)}
                    className="flex-1 rounded-xl border border-softwhite/10 bg-midnight px-3 py-1.5 text-xs text-softwhite focus:border-cyan-electric focus:outline-none transition-colors"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-softwhite/[0.08] pt-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-softwhite/10 px-4 py-2 font-ui text-xs font-medium text-muted hover:text-softwhite transition-colors"
          >
            Cancel
          </button>
          <button
            disabled={saving || regenerating}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-electric/35 bg-midnight px-4 py-2 font-ui text-xs font-semibold text-cyan-electric hover:bg-slate-elevated hover:shadow-[0_0_16px_-6px_rgba(112,225,245,0.4)] disabled:opacity-50 transition-all"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save
          </button>
          <button
            disabled={saving || regenerating}
            onClick={() => handleSave(true)}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
          >
            {regenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Save & Regenerate
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
