"use client";

import React from "react";
import { motion } from "framer-motion";
import { Headphones } from "lucide-react";

export default function SplashScreen() {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight"
    >
      <div className="relative flex h-44 w-44 items-center justify-center">
        {/* Soft cyan ambient glow */}
        <motion.div
          initial={{ opacity: 0.2, scale: 0.85 }}
          animate={{ opacity: [0.25, 0.6, 0.4], scale: [0.88, 1.06, 1] }}
          transition={{ duration: 1.8, ease: "easeInOut" }}
          className="absolute inset-4 rounded-full bg-cyan-electric/20 blur-2xl"
        />

        {/* Animated cyan soundwave ring drawing around the logo */}
        <svg
          viewBox="0 0 180 180"
          className="absolute inset-0 h-full w-full"
          fill="none"
          aria-hidden="true"
        >
          {/* Outer circular wave */}
          <motion.circle
            cx="90"
            cy="90"
            r="72"
            stroke="#22D3EE"
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.2 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          />
          {/* Inner soundwave arc */}
          <motion.path
            d="M 28 90 Q 45 56, 62 90 T 96 90 T 130 90 T 152 90"
            stroke="#34F5C5"
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.75 }}
            transition={{ duration: 1.3, delay: 0.2, ease: "easeInOut" }}
          />
        </svg>

        {/* Centered Podly AI Logo */}
        <motion.div
          initial={{ opacity: 0, scale: 0.88 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 flex flex-col items-center gap-2"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-surface border border-cyan-electric/45 shadow-[0_0_28px_-6px_rgba(34,211,238,0.65)]">
            <Headphones className="h-8 w-8 text-cyan-electric" />
          </div>
          <span className="font-display text-sm font-semibold tracking-wide text-softwhite">
            Podly <span className="text-cyan-electric">AI</span>
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
}
