"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, X, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { SystemStatus } from "@/lib/types";
import { api } from "@/lib/api";

interface ApiKeyModalProps {
  status: SystemStatus | null;
  onClose: () => void;
  onSaved: (newStatus: SystemStatus) => void;
}

export default function ApiKeyModal({
  status,
  onClose,
  onSaved,
}: ApiKeyModalProps) {
  const [provider, setProvider] = useState<"groq" | "openai" | "gemini" | "audd">("groq");
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedOk(false);

    if (!apiKey.trim()) {
      setError("Please enter a valid API key.");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.saveApiKey(provider, apiKey.trim());
      setApiKey("");
      setSavedOk(true);
      onSaved(updated);
      setTimeout(() => onClose(), 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save key");
    } finally {
      setSaving(false);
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
        className="surface-card modal-shadow w-full max-w-md rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between border-b border-softwhite/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-midnight border border-lavender/35 text-lavender">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-softwhite">
                Configurer un fournisseur
              </h3>
              <p className="text-xs text-muted">
                Enregistrée localement dans <code className="text-cyan-electric">backend/.env</code>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted hover:bg-midnight hover:text-softwhite transition-colors"
            aria-label="Close"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block font-ui text-xs font-medium text-muted">
              {provider === "audd" ? "Reconnaissance musicale" : "Fournisseur IA (Whisper + LLM)"}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { id: "groq", label: "Groq" },
                  { id: "openai", label: "OpenAI" },
                  { id: "gemini", label: "Gemini" },
                  { id: "audd", label: "AudD" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setProvider(item.id)}
                  className={`rounded-xl border py-2 font-ui text-xs font-semibold transition-all ${
                    provider === item.id
                      ? "border-lavender bg-lavender/15 text-lavender"
                      : "border-softwhite/10 bg-midnight text-muted hover:text-softwhite"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-ui text-xs font-medium text-muted">
              {provider === "groq"
                ? "GROQ_API_KEY"
                : provider === "openai"
                ? "OPENAI_API_KEY"
                : provider === "gemini"
                ? "GEMINI_API_KEY"
                : "AUDD_API_TOKEN"}
            </label>
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                provider === "groq"
                  ? "gsk_..."
                  : provider === "openai"
                  ? "sk-..."
                  : provider === "gemini"
                  ? "AIza..."
                  : "Votre jeton AudD"
              }
              className="w-full rounded-xl border border-softwhite/10 bg-midnight px-3.5 py-2.5 text-xs text-softwhite placeholder:text-muted/60 focus:border-lavender focus:outline-none transition-colors"
            />
          </div>

          {provider === "audd" && (
            <div className="space-y-2">
            <p className="text-[11px] text-muted">Un extrait de 8 secondes sera envoyé à AudD. Des frais peuvent s’appliquer selon l’offre et l’utilisation.</p>
            <a href="https://dashboard.audd.io/" target="_blank" rel="noopener noreferrer" className="text-xs text-cyan-electric hover:underline">
              Créer ou récupérer mon jeton AudD
            </a>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-softwhite/[0.06] bg-midnight/60 px-3 py-2 text-[11px] text-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-electric" />
            <span>
              La clé est enregistrée dans <code className="text-softwhite">backend/.env</code> et n’est jamais renvoyée au navigateur.
            </span>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          {savedOk && (
            <div className="flex items-center gap-2 rounded-xl border border-cyan-electric/35 bg-midnight px-3 py-2 text-xs text-cyan-electric">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {provider === "audd" ? "AudD est configuré pour la reconnaissance musicale." : `Clé enregistrée. Fournisseur actif : ${status?.whisper_provider || provider}`}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-softwhite/10 px-4 py-2 font-ui text-xs font-medium text-muted hover:text-softwhite transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Enregistrer dans backend/.env
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
