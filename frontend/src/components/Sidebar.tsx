"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  MessageSquare,
  FolderKanban,
  Sparkles,
  Settings,
  HelpCircle,
  X,
} from "lucide-react";
import { NavTab } from "@/lib/types";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  aiOnline: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "chat", label: "AI Agent", icon: MessageSquare },
  { id: "projects", label: "My Projects", icon: FolderKanban },
  { id: "templates", label: "Templates", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "help", label: "Help", icon: HelpCircle },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  aiOnline,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand Identity */}
        <div className="mb-9 flex items-center justify-between px-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              onSelectTab("dashboard");
              onCloseMobile();
            }}
            className="flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-surface border border-lavender/35 shadow-[0_0_20px_-6px_rgba(196,167,255,0.45)]">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect x="3" y="9" width="3" height="6" rx="1.5" fill="#70E1F5" />
                <rect x="8.5" y="5" width="3" height="14" rx="1.5" fill="#C4A7FF" />
                <rect x="14" y="8" width="3" height="8" rx="1.5" fill="#F5F7FF" />
                <rect x="19.5" y="10" width="2.5" height="4" rx="1.25" fill="#70E1F5" />
              </svg>
            </div>
            <div>
              <span className="font-display text-base font-semibold tracking-tight text-softwhite">
                Podly <span className="text-lavender">AI</span>
              </span>
              <p className="font-ui text-[11px] text-muted leading-none mt-0.5">
                Podcast Studio
              </p>
            </div>
          </motion.button>

          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-muted hover:bg-slate-surface hover:text-softwhite lg:hidden transition-colors"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`relative font-ui flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  isActive ? "text-softwhite" : "text-muted hover:text-softwhite"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebarActivePill"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-slate-surface border border-lavender/35 shadow-[0_6px_20px_-8px_rgba(196,167,255,0.35)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 transition-colors ${
                    isActive ? "text-lavender" : "text-muted"
                  }`}
                />
                <span className="relative z-10">{item.label}</span>
                {item.id === "chat" && (
                  <span
                    className={`relative z-10 ml-auto h-1.5 w-1.5 rounded-full ${
                      aiOnline
                        ? "bg-cyan-electric shadow-[0_0_8px_rgba(112,225,245,0.85)]"
                        : "bg-muted/50"
                    }`}
                    title={aiOnline ? "Agent Ready" : "API Key Needed"}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Profile Footer */}
      <div className="mt-6 rounded-xl border border-softwhite/[0.08] bg-slate-surface/75 p-3 flex items-center gap-3 shadow-[0_6px_18px_-8px_rgba(3,6,18,0.6)]">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lavender/20 border border-lavender/40 font-ui text-xs font-semibold text-lavender">
          PA
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-ui text-xs font-semibold text-softwhite">
            Creator Studio
          </p>
          <p className="truncate text-[11px] text-muted">
            {aiOnline ? "AI Online" : "Local Mode"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="sidebar-shadow hidden w-64 shrink-0 border-r border-softwhite/[0.08] bg-midnight/95 px-4 py-6 lg:block">
        {navContent}
      </aside>

      {/* Mobile Animated Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="sidebar-shadow fixed inset-y-0 left-0 z-50 w-64 border-r border-softwhite/[0.08] bg-midnight px-4 py-6 lg:hidden"
            >
              {navContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
