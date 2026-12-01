"use client";

import React, { useState, useEffect } from "react";
import {
  Lock,
  Unlock,
  Sparkles,
  Rocket,
  Loader2,
  ExternalLink,
  Code2,
  CheckCircle2,
  ShieldCheck,
  FileCode,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";

const PRESET_FILES = [
  "src/app/page.tsx",
  "src/app/api/chat/route.ts",
  "src/components/TermsModal.tsx",
  "src/app/websites/page.tsx",
];

const SESSION_KEY = "sovereign_admin_secret";

export default function SelfUpgradePage() {
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";

  // Admin Lock state
  const [adminSecret, setAdminSecret] = useState("");
  const [secretInput, setSecretInput] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Upgrade Studio state
  const [selectedPreset, setSelectedPreset] = useState(PRESET_FILES[0]);
  const [customPath, setCustomPath] = useState("");
  const [instruction, setInstruction] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  const [previewData, setPreviewData] = useState<{
    filePath: string;
    originalCode: string;
    upgradedCode: string;
    sha: string;
    summary: string;
  } | null>(null);

  const [commitResult, setCommitResult] = useState<{
    commitUrl: string;
    commitSha: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) {
      setAdminSecret(saved);
      setIsUnlocked(true);
    }
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = secretInput.trim();
    if (!candidate || verifying) return;

    setVerifying(true);
    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", adminSecret: candidate }),
      });
      if (res.ok) {
        sessionStorage.setItem(SESSION_KEY, candidate);
        setAdminSecret(candidate);
        setIsUnlocked(true);
        setSecretInput("");
        toast.success("Admin Studio unlocked!");
      } else {
        toast.error("Invalid ADMIN_SECRET.");
      }
    } catch {
      toast.error("Failed to verify admin secret.");
    } finally {
      setVerifying(false);
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setAdminSecret("");
    setIsUnlocked(false);
    setPreviewData(null);
    setCommitResult(null);
    toast("Admin Studio locked.");
  };

  const activeFilePath = customPath.trim() || selectedPreset;

  const handleGeneratePreview = async () => {
    if (!activeFilePath || !instruction.trim() || isPreviewing) return;
    setIsPreviewing(true);
    setPreviewData(null);
    setCommitResult(null);
    const toastId = toast.loading(`Fetching ${activeFilePath} & generating upgrade...`);

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          adminSecret,
          filePath: activeFilePath,
          instruction: instruction.trim(),
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        handleLock();
        toast.error("Session expired or unauthorized.", { id: toastId });
        return;
      }
      if (res.ok && data.success) {
        setPreviewData({
          filePath: activeFilePath,
          originalCode: data.originalCode,
          upgradedCode: data.upgradedCode,
          sha: data.sha,
          summary: data.summary,
        });
        toast.success("Upgrade preview ready!", { id: toastId });
      } else {
        toast.error(data.error || "Failed to generate preview.", { id: toastId });
      }
    } catch {
      toast.error("Network error generating preview.", { id: toastId });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleApproveAndPush = async () => {
    if (!previewData || isCommitting) return;
    setIsCommitting(true);
    const toastId = toast.loading("Committing upgrade to GitHub main branch...");

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit",
          adminSecret,
          filePath: previewData.filePath,
          upgradedCode: previewData.upgradedCode,
          sha: previewData.sha,
          summary: previewData.summary,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        handleLock();
        toast.error("Unauthorized.", { id: toastId });
        return;
      }
      if (res.ok && data.success) {
        setCommitResult({
          commitUrl: data.commitUrl,
          commitSha: data.commitSha,
        });
        toast.success("Pushed to GitHub! Vercel auto-deploy triggered.", { id: toastId });
      } else {
        toast.error(data.error || "Commit failed.", { id: toastId });
      }
    } catch {
      toast.error("Network error pushing commit.", { id: toastId });
    } finally {
      setIsCommitting(false);
    }
  };

  if (!isUnlocked) {
    return (
      <div className="w-full flex-1 flex items-center justify-center p-6 animate-fade-in">
        <form
          onSubmit={handleUnlock}
          className={`w-full max-w-md p-6 rounded-3xl border shadow-xl backdrop-blur-md space-y-4 ${
            isDark
              ? "bg-[#12121b]/90 border-purple-500/25 text-white"
              : "bg-white/90 border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-2xl border ${
                isDark
                  ? "bg-purple-950/50 border-purple-500/30 text-purple-400"
                  : "bg-rose-50 border-rose-200 text-rose-600"
              }`}
            >
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                🧬 Self-Upgrade Studio
              </h1>
              <p className="text-xs text-zinc-500">
                Admin-Only Access (Sohib). Auto-locks when tab closes.
              </p>
            </div>
          </div>

          <input
            type="password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="Enter ADMIN_SECRET..."
            className={`w-full border rounded-xl px-3.5 py-2.5 text-sm outline-none transition-colors ${
              isDark
                ? "bg-black/50 border-purple-500/30 text-white placeholder:text-zinc-500"
                : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-500"
            }`}
          />

          <button
            type="submit"
            disabled={!secretInput.trim() || verifying}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
            <span>{verifying ? "Verifying..." : "Unlock Admin Studio"}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col space-y-5 animate-fade-in pb-12">
      {/* Header */}
      <div
        className={`p-5 rounded-3xl border shadow-sm backdrop-blur-md flex flex-wrap items-center justify-between gap-3 ${
          isDark
            ? "bg-[#12121b]/85 border-purple-500/20 text-white"
            : "bg-white/90 border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2.5 rounded-2xl border ${
              isDark
                ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                : "bg-rose-50 border-rose-200 text-rose-600"
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold">🧬 Self-Upgrade Studio</h1>
            <p className="text-xs text-zinc-500">
              Upgrade Sovereign AI source files via GitHub REST API &amp; Gemini.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLock}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-purple-500/30 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Lock Studio</span>
        </button>
      </div>

      {/* Controls */}
      <div
        className={`p-5 rounded-3xl border shadow-sm backdrop-blur-md space-y-4 ${
          isDark
            ? "bg-[#12121b]/85 border-purple-500/20 text-white"
            : "bg-white/90 border-slate-200 text-slate-900"
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold block mb-1.5 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-rose-500" />
              Select Target File
            </label>
            <select
              value={selectedPreset}
              onChange={(e) => setSelectedPreset(e.target.value)}
              className={`w-full border rounded-xl px-3 py-2 text-xs font-mono outline-none ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white"
                  : "bg-slate-50 border-slate-200 text-slate-900"
              }`}
            >
              {PRESET_FILES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1.5">
              Or Custom File Path (optional)
            </label>
            <input
              type="text"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="e.g. src/components/Sidebar.tsx"
              className={`w-full border rounded-xl px-3 py-2 text-xs font-mono outline-none ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
              }`}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold block mb-1.5">
            Describe the upgrade or new feature to add to this file
          </label>
          <textarea
            rows={3}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="e.g. Add a keyboard shortcut Ctrl+K to focus the chat input..."
            className={`w-full border rounded-xl p-3 text-xs outline-none resize-y ${
              isDark
                ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleGeneratePreview}
            disabled={!instruction.trim() || isPreviewing}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {isPreviewing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{isPreviewing ? "Generating Preview..." : "Generate Upgrade Preview"}</span>
          </button>

          <button
            type="button"
            onClick={handleApproveAndPush}
            disabled={!previewData || isCommitting}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {isCommitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            <span>{isCommitting ? "Pushing to GitHub..." : "🚀 Approve & Push to Live"}</span>
          </button>
        </div>
      </div>

      {/* Commit Result Banner */}
      {commitResult && (
        <div className="p-4 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>
              Committed to GitHub ({commitResult.commitSha.slice(0, 7)}) — Vercel auto-deploy triggered!
            </span>
          </div>
          {commitResult.commitUrl && (
            <a
              href={commitResult.commitUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <span>View Commit on GitHub</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Side-by-Side Diff Preview */}
      {previewData && (
        <div
          className={`p-5 rounded-3xl border shadow-sm space-y-3 ${
            isDark
              ? "bg-[#12121b]/85 border-purple-500/20 text-white"
              : "bg-white/90 border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Code2 className="w-4 h-4 text-rose-500" />
              Preview: {previewData.filePath}
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              chore(self-upgrade): {previewData.summary}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <span className="text-[11px] font-bold text-zinc-500 block mb-1">
                Original Code
              </span>
              <pre className="p-3 rounded-xl bg-slate-950 text-slate-200 text-[11px] font-mono overflow-auto max-h-96">
                {previewData.originalCode}
              </pre>
            </div>
            <div>
              <span className="text-[11px] font-bold text-emerald-600 block mb-1">
                Upgraded Code
              </span>
              <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-auto max-h-96">
                {previewData.upgradedCode}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
