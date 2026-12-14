"use client";

import React from "react";
import { motion } from "framer-motion";
import { Menu, Plus, KeyRound } from "lucide-react";
import { NavTab } from "@/lib/types";

interface TopNavProps {
  activeTab: NavTab;
  aiOnline: boolean;
  onOpenMobile: () => void;
  onStartNew: () => void;
  onOpenKeyConfig: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: "Overview",
  chat: "AI Agent Workspace",
  projects: "My Projects",
  templates: "Caption Templates",
  settings: "Settings",
  help: "Help & Guide",
};

export default function TopNav({
  activeTab,
  aiOnline,
  onOpenMobile,
  onStartNew,
  onOpenKeyConfig,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-softwhite/[0.08] bg-midnight/80 px-4 backdrop-blur-md shadow-[0_6px_24px_-12px_rgba(3,6,18,0.7)] sm:px-8">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobile}
          className="rounded-xl border border-softwhite/[0.08] bg-slate-surface p-2 text-muted hover:text-softwhite lg:hidden transition-colors"
          aria-label="Open menu"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>
        <motion.span
          key={activeTab}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="font-ui text-sm font-semibold text-softwhite"
        >
          {TAB_TITLES[activeTab]}
        </motion.span>
      </div>

      <div className="flex items-center gap-3">
        {!aiOnline && (
          <button
            type="button"
            onClick={onOpenKeyConfig}
            className="inline-flex items-center gap-2 rounded-full border border-lavender/45 bg-slate-surface px-3 py-1.5 text-lavender transition-all hover:bg-slate-elevated"
            title="Configure AI API Key"
          >
            <KeyRound className="h-3 w-3" />
            <span className="font-ui text-xs font-medium">Configure Key</span>
          </button>
        )}

        {activeTab !== "dashboard" && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onStartNew}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New Project
          </motion.button>
        )}
      </div>
    </header>
  );
}
