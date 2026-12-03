"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSession, signIn } from "next-auth/react";
import {
  Lock,
  Unlock,
  Sparkles,
  GitPullRequest,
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
  RefreshCw,
  Search,
  X,
  Check,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import type { PreparedFileChange } from "@/app/api/self-upgrade/route";

const SESSION_KEY = "sovereign_admin_secret";
const MAX_TARGET_FILES = 3;

export default function SelfUpgradePage() {
  const { themeMode } = useAppStore();
  const { data: session, status: authStatus } = useSession();
  const isDark = themeMode === "dark";

  // Owner-Only Lock state (verified against process.env.ADMIN_EMAIL on backend)
  const [ownerStatus, setOwnerStatus] = useState<"checking" | "authorized" | "forbidden">("checking");
  const [ownerError, setOwnerError] = useState<string | null>(null);

  // Admin Lock state
  const [adminSecret, setAdminSecret] = useState("");
  const [secretInput, setSecretInput] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Target File Picker state (GitHub Git Trees API)
  const [repoFiles, setRepoFiles] = useState<string[]>([]);
  const [repoBranch, setRepoBranch] = useState("main");
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [fileSearch, setFileSearch] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  // 2-Step Upgrade state
  const [instruction, setInstruction] = useState("");
  const [buildErrorLog, setBuildErrorLog] = useState("");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCreatingPr, setIsCreatingPr] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [stepPhase, setStepPhase] = useState<
    "idle" | "fetching" | "planning" | "ready" | "pr_opened"
  >("idle");
  const [executionLogs, setExecutionLogs] = useState<string[]>([]);
  const [summaryText, setSummaryText] = useState("");
  const [modelUsed, setModelUsed] = useState("");
  const [modifiedFiles, setModifiedFiles] = useState<PreparedFileChange[]>([]);
  const [collapsedFiles, setCollapsedFiles] = useState<Record<string, boolean>>({});

  const [prResult, setPrResult] = useState<{
    prUrl: string;
    prNumber?: number;
    branchName: string;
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

  // Verify logged-in user's email against process.env.ADMIN_EMAIL on the backend
  useEffect(() => {
    if (authStatus === "loading") {
      setOwnerStatus("checking");
      return;
    }
    if (authStatus === "unauthenticated" || !session?.user?.email) {
      setOwnerStatus("forbidden");
      setOwnerError("Sign in with the owner Google account to access Self-Upgrade Studio.");
      return;
    }

    let cancelled = false;
    setOwnerStatus("checking");
    fetch("/api/self-upgrade", { method: "GET", cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { authorized?: boolean; error?: string };
        if (cancelled) return;
        if (res.ok && data.authorized) {
          setOwnerStatus("authorized");
          setOwnerError(null);
        } else {
          setOwnerStatus("forbidden");
          setOwnerError(data.error || "403 Forbidden: Owner account required.");
        }
      })
      .catch(() => {
        if (cancelled) return;
        setOwnerStatus("forbidden");
        setOwnerError("Could not verify owner session.");
      });

    return () => {
      cancelled = true;
    };
  }, [authStatus, session?.user?.email]);

  const handleLock = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY);
    setAdminSecret("");
    setIsUnlocked(false);
    setRepoFiles([]);
    setSelectedFiles([]);
    setModifiedFiles([]);
    setPrResult(null);
    setErrorMessage(null);
    setStepPhase("idle");
    toast("Admin Studio locked.");
  }, []);

  const loadRepoFiles = useCallback(
    async (secretOverride?: string) => {
      const activeSecret = secretOverride || adminSecret;
      if (!activeSecret) return;

      setLoadingFiles(true);
      setErrorMessage(null);
      try {
        const res = await fetch("/api/self-upgrade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "list_files", adminSecret: activeSecret }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          files?: string[];
          branch?: string;
          error?: string;
        };

        if (res.status === 401) {
          handleLock();
          toast.error(data.error || "Unauthorized.");
          return;
        }

        if (res.ok && data.success && Array.isArray(data.files)) {
          setRepoFiles(data.files);
          if (data.branch) setRepoBranch(data.branch);
        } else {
          const msg = data.error || "Failed to load repository files.";
          setErrorMessage(msg);
          toast.error(msg);
        }
      } catch {
        const msg = "Network error loading repository file tree.";
        setErrorMessage(msg);
        toast.error(msg);
      } finally {
        setLoadingFiles(false);
      }
    },
    [adminSecret, handleLock]
  );

  useEffect(() => {
    if (ownerStatus === "authorized" && isUnlocked && adminSecret && repoFiles.length === 0) {
      loadRepoFiles(adminSecret);
    }
  }, [ownerStatus, isUnlocked, adminSecret, repoFiles.length, loadRepoFiles]);

  const filteredRepoFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    if (!q) return repoFiles;
    return repoFiles.filter((f) => f.toLowerCase().includes(q));
  }, [repoFiles, fileSearch]);

  const toggleTargetFile = (filePath: string) => {
    setSelectedFiles((prev) => {
      if (prev.includes(filePath)) {
        return prev.filter((p) => p !== filePath);
      }
      if (prev.length >= MAX_TARGET_FILES) {
        toast.error(`Select up to ${MAX_TARGET_FILES} target files at a time.`);
        return prev;
      }
      return [...prev, filePath];
    });
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = secretInput.trim();
    if (!candidate || verifying) return;

    setVerifying(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", adminSecret: candidate }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (res.ok && data.success) {
        sessionStorage.setItem(SESSION_KEY, candidate);
        setAdminSecret(candidate);
        setIsUnlocked(true);
        setSecretInput("");
        toast.success("Self-Upgrade Studio unlocked!");
      } else {
        toast.error(data.error || "Invalid ADMIN_SECRET.");
      }
    } catch {
      toast.error("Failed to verify admin secret.");
    } finally {
      setVerifying(false);
    }
  };

  // Step 1: Plan & Diff
  const runPlanAndDiff = async (mode: "feature" | "fix_error") => {
    const activeInstruction =
      mode === "fix_error" && !instruction.trim()
        ? "Analyze the pasted build error log and fix the root cause cleanly in the selected file(s)."
        : instruction.trim();

    if (selectedFiles.length === 0) {
      const msg = "Select 1 to 3 target files before running Plan & Diff.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if ((!activeInstruction && !buildErrorLog.trim()) || isPreviewing) return;

    setIsPreviewing(true);
    setErrorMessage(null);
    setModifiedFiles([]);
    setPrResult(null);
    setExecutionLogs([`Fetching ${selectedFiles.length} selected file(s) from '${repoBranch}'...`]);
    setStepPhase("fetching");

    const timer = setTimeout(() => setStepPhase("planning"), 900);

    const toastId = toast.loading(
      mode === "fix_error"
        ? "Diagnosing build error and building diff..."
        : "Generating strict patch plan & diff..."
    );

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          adminSecret,
          selectedFiles,
          instruction: activeInstruction,
          buildErrorLog: buildErrorLog.trim(),
        }),
      });

      clearTimeout(timer);

      const data = (await res.json()) as {
        success?: boolean;
        summary?: string;
        modelUsed?: string;
        executionLogs?: string[];
        modifiedFiles?: PreparedFileChange[];
        error?: string;
      };

      if (res.status === 401) {
        handleLock();
        toast.error(data.error || "Session expired or unauthorized.", { id: toastId });
        return;
      }

      if (res.ok && data.success && Array.isArray(data.modifiedFiles)) {
        setSummaryText(data.summary || activeInstruction);
        setModelUsed(data.modelUsed || "");
        setExecutionLogs(Array.isArray(data.executionLogs) ? data.executionLogs : []);
        setModifiedFiles(data.modifiedFiles);
        setStepPhase("ready");
        toast.success(
          `Diff verified across ${data.modifiedFiles.length} file(s) via ${data.modelUsed || "LLM"}.`,
          { id: toastId }
        );
      } else {
        const msg = data.error || "Failed to generate patch plan.";
        setStepPhase("idle");
        setErrorMessage(msg);
        toast.error(msg, { id: toastId, duration: 6000 });
      }
    } catch {
      clearTimeout(timer);
      setStepPhase("idle");
      const msg = "Network error while generating Plan & Diff.";
      setErrorMessage(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setIsPreviewing(false);
    }
  };

  // Step 2: Approve & Create PR
  const handleApproveAndCreatePr = async () => {
    if (modifiedFiles.length === 0 || isCreatingPr) return;
    setIsCreatingPr(true);
    setErrorMessage(null);
    const toastId = toast.loading(
      `Creating branch & Pull Request for ${modifiedFiles.length} file(s)...`
    );

    try {
      const res = await fetch("/api/self-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_pr",
          adminSecret,
          summary: summaryText,
          files: modifiedFiles.map((f) => ({
            path: f.path,
            content: f.upgradedCode,
            sha: f.sha,
          })),
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        prUrl?: string;
        prNumber?: number;
        branchName?: string;
        filesCount?: number;
        error?: string;
      };

      if (res.status === 401) {
        handleLock();
        toast.error(data.error || "Unauthorized.", { id: toastId });
        return;
      }

      if (res.ok && data.success && data.prUrl) {
        const branchName = data.branchName || "self-upgrade";
        setPrResult({
          prUrl: data.prUrl,
          prNumber: data.prNumber,
          branchName,
          filesCount: data.filesCount || modifiedFiles.length,
        });
        setStepPhase("pr_opened");
        setExecutionLogs((prev) => [
          ...prev,
          `Created branch '${branchName}' and opened PR #${data.prNumber || ""} targeting '${repoBranch}'.`,
        ]);
        toast.success("Pull Request created! Vercel preview build triggered.", { id: toastId });
      } else {
        const msg = data.error || "Failed to create Pull Request.";
        setErrorMessage(msg);
        toast.error(msg, { id: toastId, duration: 6000 });
      }
    } catch {
      const msg = "Network error while creating Pull Request.";
      setErrorMessage(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setIsCreatingPr(false);
    }
  };

  if (authStatus === "loading" || ownerStatus === "checking") {
    return (
      <div className="w-full flex-1 flex items-center justify-center p-6 animate-fade-in">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Verifying owner access...</span>
        </div>
      </div>
    );
  }

  if (ownerStatus === "forbidden") {
    return (
      <div className="w-full flex-1 flex items-center justify-center p-6 animate-fade-in">
        <div
          className={`w-full max-w-md p-6 rounded-3xl border shadow-xl backdrop-blur-md space-y-4 ${
            isDark
              ? "bg-[#12121b]/90 border-rose-500/30 text-white"
              : "bg-white/90 border-rose-200 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-600">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                403 — Owner Access Only
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {ownerError || "You do not have permission to access Self-Upgrade Studio."}
              </p>
            </div>
          </div>

          {authStatus === "unauthenticated" ? (
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl: "/upgrade" })}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          ) : (
            <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
              Signed in as: {session?.user?.email || "Unknown"}
            </p>
          )}
        </div>
      </div>
    );
  }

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
                Self-Upgrade Studio
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Admin-only PR-gated code editor. Auto-locks on tab close.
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
    { key: "fetching", label: "1. Fetch Selected Files" },
    { key: "planning", label: "2. Plan & Verify Diff" },
    { key: "ready", label: "3. Review Diff" },
    { key: "pr_opened", label: "4. PR Opened" },
  ];
  const phaseOrder = ["idle", "fetching", "planning", "ready", "pr_opened"];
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
              Self-Upgrade Studio
              {modelUsed && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {modelUsed}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Target File Picker (1-3 files) • Verified Diff • Safe Pull Request to {repoBranch}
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

      {/* Clear Readable Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border flex items-start justify-between gap-3 text-xs ${
            isDark
              ? "bg-rose-950/40 border-rose-500/40 text-rose-200"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Self-Upgrade Error</p>
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-1 rounded-lg hover:bg-rose-500/15 cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
                currentPhaseIdx > stepIdx ||
                (st.key === "pr_opened" && stepPhase === "pr_opened") ||
                (st.key === "ready" && stepPhase === "ready");
              const isActive =
                (st.key === "fetching" && stepPhase === "fetching") ||
                (st.key === "planning" && stepPhase === "planning");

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
            <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 space-y-0.5 pt-1 border-t border-slate-100 dark:border-white/10">
              {executionLogs.map((log, idx) => (
                <div key={idx}>• {log}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Target File Picker (1-3 Files) */}
      <div
        className={`p-5 rounded-3xl border shadow-sm backdrop-blur-md space-y-3 ${
          isDark
            ? "bg-[#12121b]/85 border-purple-500/20 text-white"
            : "bg-white/90 border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold flex items-center gap-1.5">
              <FileCode className="w-4 h-4 text-rose-500" />
              <span>
                Target Files ({selectedFiles.length}/{MAX_TARGET_FILES} selected)
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Pick 1 to 3 editable files from <span className="font-mono">{repoBranch}</span> to keep context focused and save tokens.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadRepoFiles()}
            disabled={loadingFiles}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-purple-500/30 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? "animate-spin" : ""}`} />
            <span>{loadingFiles ? "Loading..." : "Refresh Files"}</span>
          </button>
        </div>

        {/* Selected File Chips */}
        {selectedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedFiles.map((filePath) => (
              <span
                key={filePath}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                  isDark
                    ? "bg-purple-950/50 border-purple-500/40 text-purple-200"
                    : "bg-rose-50 border-rose-200 text-rose-700"
                }`}
              >
                <span>{filePath}</span>
                <button
                  type="button"
                  onClick={() => toggleTargetFile(filePath)}
                  className="hover:text-rose-500 cursor-pointer"
                  aria-label={`Remove ${filePath}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={fileSearch}
            onChange={(e) => setFileSearch(e.target.value)}
            placeholder="Filter repository files (e.g. ChatInterface, websites, globals.css)..."
            className={`w-full border rounded-xl pl-8 pr-3 py-2 text-xs font-mono outline-none ${
              isDark
                ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-500"
            }`}
          />
        </div>

        {/* File Checklist */}
        <div
          className={`max-h-48 overflow-y-auto rounded-xl border divide-y ${
            isDark
              ? "bg-black/40 border-purple-500/20 divide-white/5"
              : "bg-slate-50/70 border-slate-200 divide-slate-200/70"
          }`}
        >
          {loadingFiles && repoFiles.length === 0 ? (
            <div className="p-4 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Scanning repository tree...</span>
            </div>
          ) : filteredRepoFiles.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-400">
              {repoFiles.length === 0
                ? "No editable files loaded. Click Refresh Files."
                : "No files match your filter."}
            </div>
          ) : (
            filteredRepoFiles.map((filePath) => {
              const isSelected = selectedFiles.includes(filePath);
              return (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => toggleTargetFile(filePath)}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-mono transition-colors cursor-pointer ${
                    isSelected
                      ? isDark
                        ? "bg-purple-600/20 text-purple-200"
                        : "bg-rose-50 text-rose-700 font-semibold"
                      : isDark
                      ? "hover:bg-white/5 text-zinc-300"
                      : "hover:bg-white text-slate-700"
                  }`}
                >
                  <span className="truncate">{filePath}</span>
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                      isSelected
                        ? "bg-rose-600 border-rose-600 text-white"
                        : isDark
                        ? "border-zinc-600"
                        : "border-slate-300"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Main Prompt + Fix Build Error Controls */}
      <div
        className={`p-5 rounded-3xl border shadow-sm backdrop-blur-md space-y-4 ${
          isDark
            ? "bg-[#12121b]/85 border-purple-500/20 text-white"
            : "bg-white/90 border-slate-200 text-slate-900"
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
              Describe Upgrade, UI Polish, or Copy Audit
            </label>
            <textarea
              rows={4}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Describe the exact changes to apply to your selected target files..."
              className={`w-full border rounded-xl p-3 text-xs outline-none resize-y ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-500"
              }`}
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-amber-500" />
              Build Error Log (Optional)
            </label>
            <textarea
              rows={4}
              value={buildErrorLog}
              onChange={(e) => setBuildErrorLog(e.target.value)}
              placeholder="Paste any Vercel build or TypeScript error log here to diagnose and patch..."
              className={`w-full border rounded-xl p-3 text-xs font-mono outline-none resize-y ${
                isDark
                  ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-amber-500"
              }`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => runPlanAndDiff("feature")}
            disabled={
              selectedFiles.length === 0 ||
              (!instruction.trim() && !buildErrorLog.trim()) ||
              isPreviewing ||
              isCreatingPr
            }
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {isPreviewing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{isPreviewing ? "Planning & Verifying..." : "1. Plan & Diff"}</span>
          </button>

          {buildErrorLog.trim() && (
            <button
              type="button"
              onClick={() => runPlanAndDiff("fix_error")}
              disabled={selectedFiles.length === 0 || isPreviewing || isCreatingPr}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Fix Build Error</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleApproveAndCreatePr}
            disabled={modifiedFiles.length === 0 || isCreatingPr || isPreviewing}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {isCreatingPr ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <GitPullRequest className="w-3.5 h-3.5" />
            )}
            <span>
              {isCreatingPr
                ? "Creating Branch & PR..."
                : `2. Approve & Create PR (${modifiedFiles.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Pull Request Created Banner */}
      {prResult && (
        <div className="p-4 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Pull Request {prResult.prNumber ? `#${prResult.prNumber}` : ""} opened from{" "}
                <span className="font-mono">{prResult.branchName}</span> ({prResult.filesCount}{" "}
                file{prResult.filesCount === 1 ? "" : "s"})
              </p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Vercel will generate a Preview URL on this PR before you merge into {repoBranch}.
              </p>
            </div>
          </div>
          <a
            href={prResult.prUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>Open PR on GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Verified Before / After Diff Preview */}
      {modifiedFiles.length > 0 && (
        <div className="space-y-3">
          {summaryText && (
            <div
              className={`p-4 rounded-2xl border text-xs ${
                isDark
                  ? "bg-[#12121b]/85 border-purple-500/20 text-zinc-200"
                  : "bg-white/90 border-slate-200 text-slate-800"
              }`}
            >
              <span className="font-bold text-rose-600">Summary: </span>
              <span>{summaryText}</span>
              <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1">
                PR Title: Self-Upgrade: {summaryText.slice(0, 72)}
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
                  <div className="flex items-center gap-2 min-w-0">
                    <Code2 className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="font-mono truncate">{file.path}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200 shrink-0">
                      {file.patches.length} edit{file.patches.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="p-4 pt-0 space-y-3 border-t border-slate-100 dark:border-white/10">
                    <div className="space-y-2 pt-3">
                      {file.patches.map((hunk, hIdx) => (
                        <div
                          key={hIdx}
                          className="grid grid-cols-1 lg:grid-cols-2 gap-2 text-[11px] font-mono"
                        >
                          <div>
                            <span className="text-[10px] font-bold text-rose-600 block mb-1">
                              - BEFORE (Edit #{hIdx + 1})
                            </span>
                            <pre className="p-2.5 rounded-xl bg-slate-950 text-rose-300 overflow-auto max-h-56 whitespace-pre-wrap break-words">
                              {hunk.search}
                            </pre>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-emerald-600 block mb-1">
                              + AFTER (Edit #{hIdx + 1})
                            </span>
                            <pre className="p-2.5 rounded-xl bg-slate-950 text-emerald-300 overflow-auto max-h-56 whitespace-pre-wrap break-words">
                              {hunk.replace}
                            </pre>
                          </div>
                        </div>
                      ))}
                    </div>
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
