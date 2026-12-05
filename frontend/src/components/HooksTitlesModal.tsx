"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  X,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  Save,
  Loader2,
  Hash,
} from "lucide-react";
import { ClipItem, ProjectItem } from "@/lib/types";
import { api } from "@/lib/api";

interface HooksTitlesModalProps {
  project: ProjectItem;
  clip: ClipItem;
  onClose: () => void;
  onUpdated: (updatedProject: ProjectItem) => void;
}

export default function HooksTitlesModal({
  project,
  clip,
  onClose,
  onUpdated,
}: HooksTitlesModalProps) {
  const initialHooks =
    clip.hooks_json && clip.hooks_json.length > 0
      ? [...clip.hooks_json, "", "", ""].slice(0, 3)
      : ["", "", ""];

  const [hooks, setHooks] = useState<string[]>(initialHooks);
  const [socialTitle, setSocialTitle] = useState(
    clip.social_title || clip.title
  );
  const [socialDescription, setSocialDescription] = useState(
    clip.social_description || clip.hook_reason || ""
  );
  const [hashtagsText, setHashtagsText] = useState(
    (clip.hashtags_json || []).join(" ")
  );

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copyText = async (key: string, value: string) => {
    if (!value.trim()) return;
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const parsedHashtags = () =>
    hashtagsText
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.updateClip(clip.id, {
        hooks: hooks.map((h) => h.trim()).filter(Boolean),
        social_title: socialTitle.trim(),
        social_description: socialDescription.trim(),
        hashtags: parsedHashtags(),
      });
      const fresh = await api.getProject(project.id);
      onUpdated(fresh);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setError(null);
    try {
      const updatedClip = await api.regenerateClipHooks(clip.id);
      const nextHooks =
        updatedClip.hooks_json && updatedClip.hooks_json.length > 0
          ? [...updatedClip.hooks_json, "", "", ""].slice(0, 3)
          : ["", "", ""];
      setHooks(nextHooks);
      setSocialTitle(updatedClip.social_title || updatedClip.title);
      setSocialDescription(updatedClip.social_description || "");
      setHashtagsText((updatedClip.hashtags_json || []).join(" "));
      const fresh = await api.getProject(project.id);
      onUpdated(fresh);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not regenerate hooks"
      );
    } finally {
      setRegenerating(false);
    }
  };

  const copyAll = () => {
    const cleanHooks = hooks.filter((h) => h.trim());
    const block = [
      cleanHooks.length
        ? `Hooks:\n${cleanHooks.map((h, i) => `${i + 1}. ${h}`).join("\n")}`
        : "",
      socialTitle ? `Title: ${socialTitle}` : "",
      socialDescription ? `Description: ${socialDescription}` : "",
      hashtagsText ? `Hashtags: ${parsedHashtags().join(" ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    copyText("all", block);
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
        className="surface-card modal-shadow w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-softwhite/[0.08] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-lavender" />
              <h3 className="font-display text-base font-semibold text-softwhite">
                AI Hooks &amp; Titles — Clip #{clip.clip_index}
              </h3>
            </div>
            <p className="text-xs text-muted">
              Tailored for{" "}
              <span className="text-cyan-electric font-medium">
                {project.target_platform}
              </span>
              . Edit any suggestion before copying.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-softwhite/10 bg-midnight px-3 py-1.5 font-ui text-[11px] font-medium text-muted hover:border-lavender/40 hover:text-softwhite disabled:opacity-50 transition-colors"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-electric" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Regenerate
            </button>
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 text-muted hover:bg-midnight hover:text-softwhite transition-colors"
              aria-label="Close"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* 3 Short Captivating Hooks */}
        <div className="space-y-2.5">
          <label className="block font-ui text-xs font-medium text-muted">
            3 Captivating Hooks
          </label>
          {hooks.map((hook, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-5 shrink-0 font-ui text-[11px] font-semibold text-cyan-electric">
                #{idx + 1}
              </span>
              <input
                type="text"
                value={hook}
                onChange={(e) =>
                  setHooks((prev) =>
                    prev.map((h, i) => (i === idx ? e.target.value : h))
                  )
                }
                placeholder={`Hook ${idx + 1}...`}
                className="flex-1 rounded-xl border border-softwhite/10 bg-midnight px-3 py-2 text-xs text-softwhite focus:border-lavender focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => copyText(`hook-${idx}`, hook)}
                className="rounded-xl border border-softwhite/10 bg-midnight p-2 text-muted hover:border-cyan-electric/40 hover:text-cyan-electric transition-colors"
                title="Copy hook"
              >
                {copiedKey === `hook-${idx}` ? (
                  <Check className="h-3.5 w-3.5 text-cyan-electric" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Platform-Adapted Title */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="font-ui text-xs font-medium text-muted">
              {project.target_platform} Title
            </label>
            <button
              type="button"
              onClick={() => copyText("title", socialTitle)}
              className="inline-flex items-center gap-1 font-ui text-[11px] text-cyan-electric hover:underline"
            >
              {copiedKey === "title" ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
          </div>
          <input
            type="text"
            value={socialTitle}
            onChange={(e) => setSocialTitle(e.target.value)}
            className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2.5 text-xs text-softwhite focus:border-lavender focus:outline-none transition-colors"
          />
        </div>

        {/* Platform-Adapted Description */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="font-ui text-xs font-medium text-muted">
              Description
            </label>
            <button
              type="button"
              onClick={() => copyText("desc", socialDescription)}
              className="inline-flex items-center gap-1 font-ui text-[11px] text-cyan-electric hover:underline"
            >
              {copiedKey === "desc" ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
          </div>
          <textarea
            rows={3}
            value={socialDescription}
            onChange={(e) => setSocialDescription(e.target.value)}
            className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2.5 text-xs text-softwhite focus:border-lavender focus:outline-none transition-colors resize-none"
          />
        </div>

        {/* Hashtags */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-1 font-ui text-xs font-medium text-muted">
              <Hash className="h-3.5 w-3.5 text-lavender" />
              Hashtags
            </label>
            <button
              type="button"
              onClick={() => copyText("tags", parsedHashtags().join(" "))}
              className="inline-flex items-center gap-1 font-ui text-[11px] text-cyan-electric hover:underline"
            >
              {copiedKey === "tags" ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
          </div>
          <input
            type="text"
            value={hashtagsText}
            onChange={(e) => setHashtagsText(e.target.value)}
            placeholder="#podcast #shorts #clips"
            className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2 text-xs text-cyan-electric focus:border-lavender focus:outline-none transition-colors"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-softwhite/[0.08] pt-4">
          <button
            type="button"
            onClick={copyAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-electric/35 bg-midnight px-4 py-2 font-ui text-xs font-semibold text-cyan-electric hover:bg-slate-elevated transition-all"
          >
            {copiedKey === "all" ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied All
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy All
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-softwhite/10 px-4 py-2 font-ui text-xs font-medium text-muted hover:text-softwhite transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
