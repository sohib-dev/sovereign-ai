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
  Wrench,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Cpu,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import type { PreparedFileChange } from "@/app/api/self-upgrade/route";

const PRESET_FILES = [
  "",
  "src/app/page.tsx",
  "src/components/ChatInterface.tsx",
  "src/app/api/chat/route.ts",
  "src/components/TermsModal.tsx",
  "src/app/websites/page.tsx",
  "src/app/whatsapp/page.tsx",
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

  // Mini-Antigravity Agent state
  const [hintFilePath, setHintFilePath] = useState("");
  const [instruction, setInstruction] = useState("");
  const [buildErrorLog, setBuildErrorLog] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  const [stepPhase, setStepPhase] = useState<
    "idle" | "scanning" | "reading" | "patching" | "ready" | "pushed"
  >("idle");
  const [executionLogs, setExecutionLogs] = useState<string[]>([]);
  const [planText, setPlanText] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const [modelUsed, setModelUsed] = useState("");
  const [modifiedFiles, setModifiedFiles] = useState<PreparedFileChange[]>([]);
  const [collapsedFiles, setCollapsedFiles] = useState<Record<string, boolean>>({});

  const [commitResult, setCommitResult] = useState<{
    commitUrl: string;
    commitSha: string;
    filesCount: number;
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
        toast.success("Mini-Antigravity Studio unlocked!");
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
    setModifiedFiles([]);
    setCommitResult(null);
    setStepPhase("idle");
    toast("Admin Studio locked.");
  };

  const runPreview = async (mode: "feature" | "fix_error") => {
    const activeInstruction =
      mode === "fix_error" && !instruction.trim()
        ? "Analyze the pasted build error log and fix the root cause cleanly across the relevant file(s)."
        : instruction.trim();

    if ((!activeInstruction && !buildErrorLog.trim()) || isPreviewing) return;

    setIsPreviewing(true);
    setModifiedFiles([]);
    setCommitResult(null);
    setExecutionLogs(["Scanning Repo tree via GitHub API..."]);
    setStepPhase("scanning");

    const t1 = setTimeout(() => setStepPhase("reading"), 900);
    const t2 = setTimeout(() => setStepPhase("patching"), 2100);

    const toastId = toast.loading(
      mode === "fix_error"
        ? "Mini-Antigravity diagnosing build error..."
        : "Mini-Antigravity scanning repo & planning multi-file patches..."
    );

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          adminSecret,
          instruction: activeInstruction,
          buildErrorLog: buildErrorLog.trim(),
          hintFilePath: hintFilePath.trim(),
        }),
      });

      clearTimeout(t1);
      clearTimeout(t2);

      const data = await res.json();
      if (res.status === 401) {
        handleLock();
        toast.error("Session expired or unauthorized.", { id: toastId });
        return;
      }

      if (res.ok && data.success) {
        setPlanText(data.plan || "");
        setSummaryText(data.summary || "multi-file self-upgrade");
        setModelUsed(data.modelUsed || "");
        setExecutionLogs(Array.isArray(data.executionLogs) ? data.executionLogs : []);
        setModifiedFiles(Array.isArray(data.modifiedFiles) ? data.modifiedFiles : []);
        setStepPhase("ready");
        toast.success(
          `Prepared ${data.modifiedFiles?.length || 0} file(s) via ${data.modelUsed || "AI"}!`,
          { id: toastId }
        );
      } else {
        setStepPhase("idle");
        toast.error(data.error || "Failed to generate upgrade patches.", { id: toastId });
      }
    } catch {
      clearTimeout(t1);
      clearTimeout(t2);
      setStepPhase("idle");
      toast.error("Network error running Mini-Antigravity.", { id: toastId });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleApproveAndPush = async () => {
    if (modifiedFiles.length === 0 || isCommitting) return;
    setIsCommitting(true);
    const toastId = toast.loading(
      `Creating atomic GitHub commit for ${modifiedFiles.length} file(s)...`
    );

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit",
          adminSecret,
          summary: summaryText,
          files: modifiedFiles.map((f) => ({
            path: f.path,
            content: f.upgradedCode,
          })),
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
          filesCount: data.filesCount || modifiedFiles.length,
        });
        setStepPhase("pushed");
        setExecutionLogs((prev) => [
          ...prev,
          `Pushed Atomic Commit SHA: ${String(data.commitSha || "").slice(0, 7)}`,
        ]);
        toast.success("Atomic commit pushed! Vercel deploy triggered.", { id: toastId });
      } else {
        toast.error(data.error || "Atomic commit failed.", { id: toastId });
      }
    } catch {
      toast.error("Network error pushing atomic commit.", { id: toastId });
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
                🧬 Mini-Antigravity Studio
              </h1>
              <p className="text-xs text-zinc-500">
                Admin-Only Multi-File Coding Agent (Sohib). Auto-locks on tab close.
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
            {verifying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Unlock className="w-4 h-4" />
            )}
            <span>{verifying ? "Verifying..." : "Unlock Admin Studio"}</span>
          </button>
        </form>
      </div>
    );
  }

  const pipelineSteps = [
    { key: "scanning", label: "1. Scanning Repo" },
    { key: "reading", label: "2. Reading Files" },
    { key: "patching", label: "3. Applying Patches" },
    { key: "pushed", label: "4. Pushed Commit SHA" },
  ];
  const phaseOrder = ["idle", "scanning", "reading", "patching", "ready", "pushed"];
  const currentPhaseIdx = phaseOrder.indexOf(stepPhase);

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
            <h1 className="text-base font-extrabold flex items-center gap-2">
              🧬 Mini-Antigravity Multi-File Studio
              {modelUsed && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {modelUsed}
                </span>
              )}
            </h1>
            <p className="text-xs text-zinc-500">
              Autonomous Repo Scanner • SEARCH/REPLACE Patcher • Atomic GitHub Commits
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

      {/* Step-by-step Execution Log Bar */}
      {stepPhase !== "idle" && (
        <div
          className={`p-4 rounded-2xl border shadow-sm space-y-2.5 ${
            isDark
              ? "bg-[#12121b]/85 border-purple-500/20 text-white"
              : "bg-white/90 border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {pipelineSteps.map((st, i) => {
              const stepIdx = i + 1;
              const isDone =
                currentPhaseIdx > stepIdx || (st.key === "pushed" && stepPhase === "pushed");
              const isActive =
                (st.key === "scanning" && stepPhase === "scanning") ||
                (st.key === "reading" && stepPhase === "reading") ||
                (st.key === "patching" && stepPhase === "patching");

              return (
                <span
                  key={st.key}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
                    isDone
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : isActive
                      ? "bg-amber-50 text-amber-700 border-amber-200 animate-pulse"
                      : "bg-slate-50 text-slate-400 border-slate-200"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : isActive ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Cpu className="w-3 h-3" />
                  )}
                  <span>{st.label}</span>
                </span>
              );
            })}
          </div>

          {executionLogs.length > 0 && (
            <div className="text-[11px] font-mono text-zinc-500 space-y-0.5 pt-1 border-t border-slate-100 dark:border-white/10">
              {executionLogs.map((log, idx) => (
                <div key={idx}>• {log}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Prompt + Fix Build Error Controls */}
      <div
        className={`p-5 rounded-3xl border shadow-sm backdrop-blur-md space-y-4 ${
          isDark
            ? "bg-[#12121b]/85 border-purple-500/20 text-white"
            : "bg-white/90 border-slate-200 text-slate-900"
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Feature / Multi-File Upgrade Request */}
          <div className="space-y-2">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
              Describe Feature or Multi-File Upgrade
            </label>
            <textarea
              rows={4}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="e.g. Add a /analytics route with a Recharts usage dashboard and link it in Sidebar.tsx..."
              className={`w-full border rounded-xl p-3 text-xs outline-none resize-y ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-500"
              }`}
            />
          </div>

          {/* Fix Build Error Input Box */}
          <div className="space-y-2">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-amber-500" />
              Fix Build Error (Optional Vercel / TypeScript Log)
            </label>
            <textarea
              rows={4}
              value={buildErrorLog}
              onChange={(e) => setBuildErrorLog(e.target.value)}
              placeholder="Paste any Vercel build or TypeScript error log here to auto-diagnose and patch..."
              className={`w-full border rounded-xl p-3 text-xs font-mono outline-none resize-y ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-amber-500"
              }`}
            />
          </div>
        </div>

        {/* Optional Target File Hint */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-zinc-500 block mb-1 flex items-center gap-1">
              <FileCode className="w-3 h-3" />
              Optional File Hint (Auto-detected if blank)
            </label>
            <select
              value={hintFilePath}
              onChange={(e) => setHintFilePath(e.target.value)}
              className={`w-full border rounded-xl px-3 py-2 text-xs font-mono outline-none ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white"
                  : "bg-slate-50 border-slate-200 text-slate-900"
              }`}
            >
              {PRESET_FILES.map((f) => (
                <option key={f} value={f}>
                  {f || "Auto-detect relevant files from repo"}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <button
              type="button"
              onClick={() => runPreview("feature")}
              disabled={(!instruction.trim() && !buildErrorLog.trim()) || isPreviewing}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isPreviewing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isPreviewing ? "Scanning & Patching..." : "Plan & Preview Upgrade"}</span>
            </button>

            {buildErrorLog.trim() && (
              <button
                type="button"
                onClick={() => runPreview("fix_error")}
                disabled={isPreviewing}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>🩹 Auto-Fix Build Error</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleApproveAndPush}
              disabled={modifiedFiles.length === 0 || isCommitting}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isCommitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Rocket className="w-3.5 h-3.5" />
              )}
              <span>
                {isCommitting
                  ? "Pushing Atomic Commit..."
                  : `🚀 Approve & Push (${modifiedFiles.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Commit Result Banner */}
      {commitResult && (
        <div className="p-4 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>
              Atomic Commit ({commitResult.commitSha.slice(0, 7)}) pushed across{" "}
              {commitResult.filesCount} file(s) — Vercel deploy triggered!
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

      {/* Collapsible Multi-File Patch / Diff Preview */}
      {modifiedFiles.length > 0 && (
        <div className="space-y-3">
          {planText && (
            <div
              className={`p-4 rounded-2xl border text-xs ${
                isDark
                  ? "bg-[#12121b]/85 border-purple-500/20 text-zinc-200"
                  : "bg-white/90 border-slate-200 text-slate-800"
              }`}
            >
              <span className="font-bold text-rose-600">Agent Plan: </span>
              <span>{planText}</span>
              <div className="text-[11px] font-mono text-zinc-400 mt-1">
                Commit: chore(self-upgrade): {summaryText}
              </div>
            </div>
          )}

          {modifiedFiles.map((file) => {
            const isCollapsed = Boolean(collapsedFiles[file.path]);
            return (
              <div
                key={file.path}
                className={`rounded-2xl border shadow-sm overflow-hidden ${
                  isDark
                    ? "bg-[#12121b]/85 border-purple-500/20 text-white"
                    : "bg-white/90 border-slate-200 text-slate-900"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedFiles((prev) => ({
                      ...prev,
                      [file.path]: !prev[file.path],
                    }))
                  }
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-rose-500" />
                    <span className="font-mono">{file.path}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border ${
                        file.type === "create"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      {file.type === "create"
                        ? "CREATE FILE"
                        : `PATCH (${file.patches?.length || 0} hunks)`}
                    </span>
                    {file.patchErrors && file.patchErrors.length > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {file.patchErrors.length} warning
                      </span>
                    )}
                  </div>
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="p-4 pt-0 space-y-3 border-t border-slate-100 dark:border-white/10">
                    {file.type === "patch" && file.patches && file.patches.length > 0 && (
                      <div className="space-y-2 pt-3">
                        {file.patches.map((hunk, hIdx) => (
                          <div
                            key={hIdx}
                            className="grid grid-cols-1 lg:grid-cols-2 gap-2 text-[11px] font-mono"
                          >
                            <div>
                              <span className="text-[10px] font-bold text-rose-600 block mb-1">
                                - SEARCH (Hunk #{hIdx + 1})
                              </span>
                              <pre className="p-2.5 rounded-xl bg-slate-950 text-rose-300 overflow-auto max-h-48">
                                {hunk.search}
                              </pre>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-emerald-600 block mb-1">
                                + REPLACE (Hunk #{hIdx + 1})
                              </span>
                              <pre className="p-2.5 rounded-xl bg-slate-950 text-emerald-300 overflow-auto max-h-48">
                                {hunk.replace}
                              </pre>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {file.type === "create" && (
                      <div className="pt-3">
                        <span className="text-[10px] font-bold text-emerald-600 block mb-1">
                          + NEW FILE CONTENT
                        </span>
                        <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-auto max-h-80">
                          {file.upgradedCode}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
