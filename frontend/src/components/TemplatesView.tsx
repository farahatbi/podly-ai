"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, Sparkles } from "lucide-react";
import { CaptionStyle, ProjectItem } from "@/lib/types";

interface TemplatesViewProps {
  activeProject: ProjectItem | null;
  onApplyTemplate: (style: CaptionStyle) => Promise<void>;
}

const TEMPLATES: {
  id: CaptionStyle;
  name: string;
  subtitle: string;
  previewText: string;
  previewCls: string;
}[] = [
  {
    id: "bold-pop",
    name: "Bold Pop",
    subtitle: "Crisp white with strong outline",
    previewText: "THE SECRET NOBODY TELLS YOU",
    previewCls: "font-display font-bold tracking-tight text-softwhite",
  },
  {
    id: "minimal-clean",
    name: "Minimal Clean",
    subtitle: "Editorial sans-serif for deep talks",
    previewText: "That changed everything for us.",
    previewCls: "font-sans font-medium text-softwhite/90",
  },
  {
    id: "neon-glow",
    name: "Electric Accent",
    subtitle: "Cyan & lavender highlight styling",
    previewText: "WATCH THIS PART AGAIN",
    previewCls:
      "font-display font-semibold text-cyan-electric drop-shadow-[0_0_12px_rgba(112,225,245,0.45)]",
  },
  {
    id: "karaoke-box",
    name: "Contrast Pill",
    subtitle: "High-contrast dark caption box",
    previewText: "WAIT UNTIL THE END",
    previewCls:
      "font-ui font-semibold text-softwhite bg-midnight px-3.5 py-1.5 rounded-lg border border-softwhite/15",
  },
];

export default function TemplatesView({
  activeProject,
  onApplyTemplate,
}: TemplatesViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-softwhite">
          Caption Templates
        </h1>
        <p className="text-sm text-muted">
          Choose a synchronized caption style for your short-form clips.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {TEMPLATES.map((tpl, idx) => {
          const isSelected = activeProject?.caption_style === tpl.id;
          return (
            <motion.div
              key={tpl.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: 0.06 * idx,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`surface-card-interactive flex flex-col justify-between rounded-2xl p-5 space-y-5 ${
                isSelected
                  ? "border-lavender/50 shadow-[0_0_26px_-8px_rgba(196,167,255,0.35)]"
                  : ""
              }`}
            >
              <div className="flex h-36 items-center justify-center rounded-xl bg-midnight border border-softwhite/[0.08] px-4 text-center">
                <span className={`text-lg ${tpl.previewCls}`}>
                  {tpl.previewText}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-softwhite">
                    {tpl.name}
                  </h3>
                  <p className="text-xs text-muted">{tpl.subtitle}</p>
                </div>

                <button
                  onClick={() => onApplyTemplate(tpl.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-ui text-xs font-semibold transition-all ${
                    isSelected
                      ? "bg-lavender/15 text-lavender border border-lavender/40"
                      : "bg-midnight border border-softwhite/10 text-softwhite hover:border-lavender/40 hover:shadow-[0_0_16px_-6px_rgba(196,167,255,0.35)]"
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Active
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-cyan-electric" />
                      {activeProject ? "Apply" : "Use Style"}
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
