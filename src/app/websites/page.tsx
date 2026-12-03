"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import {
  Globe,
  Download,
  Loader2,
  Smartphone,
  Tablet,
  Monitor,
  Sparkles,
  Check,
  Copy,
  Share2,
  ExternalLink,
  Key,
  X,
  Layers,
  Palette,
  Code2,
  Rocket,
  CheckCircle2,
  History,
  Trash2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Pencil,
  Save,
  Image as ImageIcon,
  Phone,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import Interactive3DButton from "@/components/Interactive3DButton";

const templates = [
  { id: "saas", label: "SaaS & AI Platform", desc: "Hero section, modern features grid & developer pricing" },
  { id: "portfolio", label: "Developer Portfolio", desc: "Minimalist dark theme portfolio with bio & projects" },
  { id: "fitness", label: "Gym & Fitness Club", desc: "High-energy workout passes, schedule & trainers" },
  { id: "restaurant", label: "Gourmet Bistro & Cafe", desc: "Artisanal menu, seasonal specials & table booking" },
  { id: "ecommerce", label: "Luxury Storefront", desc: "Clean modern product showcase & checkout flow" },
];

const SYNCH_STAGES = [
  { id: 1, label: "Planning Architecture & Layout", icon: Layers },
  { id: 2, label: "Designing Responsive CSS & Styling", icon: Palette },
  { id: 3, label: "Injecting JavaScript & Micro-Interactions", icon: Code2 },
  { id: 4, label: "Synchronizing Live URL & Edge Preview", icon: Rocket },
];

interface SavedWebsiteItem {
  id: string;
  slug: string;
  title: string;
  prompt: string;
  category: string;
  created_at: string;
}

export default function WebsitesPage() {
  const { themeMode } = useAppStore();
  const { status: authStatus } = useSession();
  const isDark = themeMode === "dark";

  const [prompt, setPrompt] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("saas");
  const [websiteTier, setWebsiteTier] = useState<"demo" | "pro">("demo");
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStage, setCurrentStage] = useState(1);
  const [progressPercent, setProgressPercent] = useState(0);

  const [viewDevice, setViewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [generatedCode, setGeneratedCode] = useState({
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;background:#09090b;color:#fff;min-height:100vh;padding:60px 24px;text-align:center;">
  <span style="background:rgba(168,85,247,0.15);color:#c084fc;padding:6px 18px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid rgba(168,85,247,0.3);display:inline-block;margin-bottom:24px;">⚡ Sovereign AI Studio</span>
  <h1 style="font-size:44px;margin:0 0 16px;font-weight:800;letter-spacing:-0.03em;">Build Any Website In Seconds</h1>
  <p style="color:#a1a1aa;max-width:560px;margin:0 auto 36px;line-height:1.6;font-size:16px;">Type any prompt above (e.g. gym, cafe, AI startup) and get a fully interactive, mobile-responsive website with an instant live link.</p>
  <button style="background:linear-gradient(135deg,#9333ea,#a855f7);color:#fff;border:none;padding:14px 36px;border-radius:99px;font-weight:700;font-size:14px;cursor:pointer;box-shadow:0 4px 25px rgba(147,51,234,0.4);">Try Prompt Above</button>
</div>`,
    css: `body { margin: 0; background: #09090b; color: #ffffff; }`,
    js: `console.log('Sovereign website initialized.');`,
  });

  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [siteSlug, setSiteSlug] = useState<string | null>(null);
  const [siteTitle, setSiteTitle] = useState<string>("AI Web Builder Preview");
  const [isPublishing, setIsPublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [customVercelToken, setCustomVercelToken] = useState("");
  const [savedSites, setSavedSites] = useState<SavedWebsiteItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);
  const [deletingSiteId, setDeletingSiteId] = useState<string | null>(null);

  // Zero-Token Quick Edit & Save Live state
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [selectedImgSrc, setSelectedImgSrc] = useState("");
  const [newImgUrl, setNewImgUrl] = useState("");
  const [savingQuickEdit, setSavingQuickEdit] = useState(false);

  const extractedImages = useMemo(() => {
    const html = generatedCode.html || "";
    const matches = Array.from(html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi));
    const unique = Array.from(new Set(matches.map((m) => m[1]).filter(Boolean)));
    return unique;
  }, [generatedCode.html]);

  useEffect(() => {
    if (extractedImages.length > 0 && !extractedImages.includes(selectedImgSrc)) {
      setSelectedImgSrc(extractedImages[0]);
    } else if (extractedImages.length === 0) {
      setSelectedImgSrc("");
    }
  }, [extractedImages, selectedImgSrc]);

  const saveUpdatedHtml = async (updatedHtml: string, successMessage: string) => {
    setGeneratedCode((prev) => ({ ...prev, html: updatedHtml }));

    if (!siteSlug) {
      toast.success(`${successMessage} (Preview updated)`);
      return;
    }

    setSavingQuickEdit(true);
    try {
      const res = await fetch("/api/websites/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: siteSlug, html: updatedHtml }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`${successMessage} — Live at /sites/${siteSlug}`);
      } else {
        toast.error(data.error || "Preview updated, but failed to save to Supabase.");
      }
    } catch {
      toast.error("Preview updated, but network error saving live.");
    } finally {
      setSavingQuickEdit(false);
    }
  };

  const handleQuickFindReplace = async () => {
    const target = findText;
    if (!target) {
      toast.error("Enter exact text to find.");
      return;
    }
    if (!generatedCode.html.includes(target)) {
      toast.error(`Could not find "${target}" in current site HTML.`);
      return;
    }
    const updated = generatedCode.html.split(target).join(replaceText);
    await saveUpdatedHtml(updated, "Text updated & saved live");
    setFindText("");
    setReplaceText("");
  };

  const handleQuickPhoneUpdate = async () => {
    const cleanedDisplay = newPhone.trim();
    const digitsOnly = cleanedDisplay.replace(/[^\d]/g, "");
    if (digitsOnly.length < 7) {
      toast.error("Enter a valid phone / WhatsApp number.");
      return;
    }
    const waDigits = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
    let updated = generatedCode.html;
    updated = updated.replace(/https:\/\/wa\.me\/\d+/gi, `https://wa.me/${waDigits}`);
    updated = updated.replace(/tel:[+\d\s-]+/gi, `tel:${cleanedDisplay.replace(/\s+/g, "")}`);
    updated = updated.replace(/\+91[\s-]?\d{5}[\s-]?\d{5}/g, cleanedDisplay);
    await saveUpdatedHtml(updated, "Phone & WhatsApp links updated");
    setNewPhone("");
  };

  const handleQuickImageSwap = async () => {
    if (!selectedImgSrc || !newImgUrl.trim()) {
      toast.error("Select an image and paste a replacement URL.");
      return;
    }
    const updated = generatedCode.html.split(selectedImgSrc).join(newImgUrl.trim());
    await saveUpdatedHtml(updated, "Image swapped & saved live");
    setNewImgUrl("");
  };

  const fetchSavedSites = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/websites/history", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.data)) {
        setSavedSites(data.data);
      }
    } catch {
      // Graceful fallback when history table or network is unavailable
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "loading") return;
    fetchSavedSites();
  }, [authStatus, fetchSavedSites]);

  const handleGenerate = async () => {
    if (!prompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setCurrentStage(1);
    setProgressPercent(15);

    const stageTimer1 = setTimeout(() => {
      setCurrentStage(2);
      setProgressPercent(45);
    }, 600);

    const stageTimer2 = setTimeout(() => {
      setCurrentStage(3);
      setProgressPercent(75);
    }, 1500);

    const stageTimer3 = setTimeout(() => {
      setCurrentStage(4);
      setProgressPercent(92);
    }, 2600);

    try {
      const customKey =
        typeof window !== "undefined"
          ? localStorage.getItem("sovereign_custom_gemini_key") || ""
          : "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customKey) {
        headers["x-gemini-api-key"] = customKey;
      }

      const res = await fetch("/api/websites/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          category: selectedTemplate,
          tier: websiteTier,
        }),
      });
      const data = await res.json();

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      clearTimeout(stageTimer3);
      setProgressPercent(100);

      if (res.ok && data.success && data.data) {
        const htmlContent = data.data.html_content || data.data.html || "";
        setGeneratedCode({
          html: htmlContent,
          css: data.data.css || "",
          js: data.data.js || "",
        });

        const resolvedSlug = data.data.slug || "";
        if (resolvedSlug) setSiteSlug(resolvedSlug);
        if (data.data.title) setSiteTitle(data.data.title);

        const relativeLiveUrl =
          data.data.liveUrl || (resolvedSlug ? `/sites/${resolvedSlug}` : "");
        if (relativeLiveUrl) {
          const fullLive =
            typeof window !== "undefined" && relativeLiveUrl.startsWith("/")
              ? `${window.location.origin}${relativeLiveUrl}`
              : relativeLiveUrl;
          setPublishedUrl(fullLive);
        }

        toast.success("✨ AI Website built & published to live URL!", {
          duration: 4000,
        });
        fetchSavedSites();
      } else {
        toast.error(data.error || "Website generation error.", { duration: 6000 });
      }
    } catch {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      clearTimeout(stageTimer3);
      toast.error("Failed to generate website.");
    } finally {
      setTimeout(() => {
        setIsGenerating(false);
        setProgressPercent(0);
      }, 400);
    }
  };

  const handlePublishVercel = async (overrideToken?: string) => {
    if (isPublishing) return;
    setIsPublishing(true);
    toast.loading("Deploying to Global Vercel Edge...", { id: "pub" });

    try {
      const slugTitle = siteSlug || (prompt ? prompt.slice(0, 24) : "smart-site");
      const localToken =
        overrideToken ||
        (typeof window !== "undefined"
          ? localStorage.getItem("sovereign_custom_vercel_token") || ""
          : "");

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (localToken) {
        headers["x-vercel-token"] = localToken;
      }

      const res = await fetch("/api/publish", {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: siteTitle || prompt || "Live AI Site",
          siteName: slugTitle,
          html: generatedCode.html,
          css: generatedCode.css,
          js: generatedCode.js,
        }),
      });

      const data = await res.json();

      if (data.success && data.data?.url) {
        setPublishedUrl(data.data.url);
        toast.success("🚀 Deployed globally to Vercel!", { id: "pub" });
        fetchSavedSites();
        if (tokenModalOpen) setTokenModalOpen(false);
      } else {
        const errorMsg = data.error || "Deployment failed.";
        toast.error(errorMsg, { id: "pub", duration: 5000 });
        if (errorMsg.includes("VERCEL_TOKEN") || errorMsg.includes("not configured")) {
          setTokenModalOpen(true);
        }
      }
    } catch {
      toast.error("Publish request failed.", { id: "pub" });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveModalToken = () => {
    if (!customVercelToken.trim()) return;
    if (typeof window !== "undefined") {
      localStorage.setItem("sovereign_custom_vercel_token", customVercelToken.trim());
    }
    toast.success("Vercel token saved locally!");
    handlePublishVercel(customVercelToken.trim());
  };

  const handleCopyUrl = async () => {
    if (!publishedUrl) return;
    try {
      await navigator.clipboard.writeText(publishedUrl);
      setCopied(true);
      toast.success("Live URL copied to clipboard!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const handleCopyHistoryUrl = async (item: SavedWebsiteItem) => {
    const full =
      typeof window !== "undefined"
        ? `${window.location.origin}/sites/${item.slug}`
        : `/sites/${item.slug}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedHistoryId(item.id);
      toast.success("Live link copied!");
      setTimeout(() => setCopiedHistoryId(null), 2000);
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const handleOpenHistorySite = (slug: string) => {
    const full =
      typeof window !== "undefined"
        ? `${window.location.origin}/sites/${slug}`
        : `/sites/${slug}`;
    window.open(full, "_blank");
  };

  const handleDeleteSavedSite = async (id: string) => {
    setDeletingSiteId(id);
    try {
      const res = await fetch(`/api/websites/history?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data?.success) {
        setSavedSites((prev) => prev.filter((item) => item.id !== id));
        toast.success("Website deleted from history.");
      } else {
        toast.error(data?.error || "Could not delete website.");
      }
    } catch {
      toast.error("Failed to delete website.");
    } finally {
      setDeletingSiteId(null);
    }
  };

  const isFullHtmlDoc =
    /<!doctype\s+html/i.test(generatedCode.html) ||
    /<html[\s>]/i.test(generatedCode.html);

  const fullPreviewDoc = isFullHtmlDoc
    ? generatedCode.html
    : `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${siteTitle}</title>
        <style>
          ::-webkit-scrollbar { width: 6px; height: 6px; }
          ::-webkit-scrollbar-track { background: #09090b; }
          ::-webkit-scrollbar-thumb { background: #27272a; border-radius: 9999px; }
          ::-webkit-scrollbar-thumb:hover { background: #9333ea; }
          * { scrollbar-width: thin; scrollbar-color: #27272a #09090b; }
          ${generatedCode.css}
        </style>
      </head>
      <body>
        ${generatedCode.html}
        <script>${generatedCode.js}</script>
      </body>
    </html>
  `;

  const handleDownload = () => {
    const blob = new Blob([fullPreviewDoc], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${siteSlug || "website"}.html`;
    a.click();
    toast.success("index.html downloaded!");
  };

  return (
    <div className="w-full flex-1 flex flex-col space-y-4 animate-fade-in pb-12">
      {/* Control bar */}
      <div
        className={`p-4 rounded-3xl border flex flex-col md:flex-row items-stretch md:items-center gap-3 justify-between shadow-xl backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/85 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex-1 flex items-center gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleGenerate();
            }}
            placeholder="Describe your website (e.g. 'CyberPulse Arena gaming cafe in Jamnagar')..."
            className={`flex-1 border rounded-full px-4 py-2.5 text-xs sm:text-sm outline-none transition-colors ${
              isDark
                ? "bg-black/60 border-purple-500/20 text-white placeholder:text-zinc-500 focus:border-purple-500"
                : "bg-rose-50/50 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
            }`}
          />
        </div>

        <div className="flex items-center gap-2 justify-end">
          <select
            value={selectedTemplate}
            onChange={(e) => setSelectedTemplate(e.target.value)}
            className={`border rounded-full px-3 py-2 text-xs font-semibold outline-none cursor-pointer ${
              isDark
                ? "bg-zinc-900 border-purple-500/25 text-zinc-200"
                : "bg-white border-rose-200 text-zinc-800"
            }`}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <div
            className={`inline-flex items-center p-1 rounded-full border text-xs font-semibold ${
              isDark
                ? "bg-zinc-900/90 border-purple-500/25"
                : "bg-slate-100/90 border-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={() => setWebsiteTier("demo")}
              className={`px-3 py-1.5 rounded-full transition-all cursor-pointer ${
                websiteTier === "demo"
                  ? isDark
                    ? "bg-purple-600 text-white shadow-sm"
                    : "bg-white text-rose-600 shadow-sm"
                  : isDark
                  ? "text-zinc-400 hover:text-zinc-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ⚡ Quick Demo
            </button>
            <button
              type="button"
              onClick={() => setWebsiteTier("pro")}
              className={`px-3 py-1.5 rounded-full transition-all cursor-pointer ${
                websiteTier === "pro"
                  ? isDark
                    ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-sm"
                    : "bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-sm"
                  : isDark
                  ? "text-zinc-400 hover:text-zinc-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ✨ 3D Pro Studio
            </button>
          </div>

          <Interactive3DButton
            variant="primary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={handleGenerate}
            disabled={!prompt.trim() || isGenerating}
            className="!px-5 !py-2.5"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Synthesizing...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Build Website</span>
              </>
            )}
          </Interactive3DButton>
        </div>
      </div>

      {/* Synchronized Multi-Stage Progress Indicator */}
      {isGenerating && (
        <div
          className={`p-4 rounded-2xl border shadow-xl backdrop-blur-md animate-fade-in ${
            isDark ? "bg-[#12121b]/90 border-purple-500/30" : "bg-white/95 border-rose-200"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span
              className={`text-xs font-bold flex items-center gap-2 ${
                isDark ? "text-purple-400" : "text-rose-600"
              }`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Synchronized Neural Synthesis
            </span>
            <span className="text-xs font-mono text-zinc-400 font-semibold">
              {progressPercent}%
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-zinc-800/40 overflow-hidden mb-3">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                isDark
                  ? "bg-gradient-to-r from-purple-600 to-fuchsia-600"
                  : "bg-gradient-to-r from-rose-600 to-pink-600"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {SYNCH_STAGES.map((stg) => {
              const Icon = stg.icon;
              const isPast = currentStage > stg.id;
              const isCurrent = currentStage === stg.id;

              return (
                <div
                  key={stg.id}
                  className={`flex items-center gap-2 p-2 rounded-xl text-[11px] font-medium transition-all ${
                    isCurrent
                      ? isDark
                        ? "bg-purple-950/40 text-purple-300 border border-purple-500/40"
                        : "bg-rose-100 text-rose-700 border border-rose-300"
                      : isPast
                      ? isDark
                        ? "bg-zinc-900/60 text-purple-300"
                        : "bg-rose-50 text-rose-600"
                      : "text-zinc-400"
                  }`}
                >
                  {isPast ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isDark ? "text-purple-400" : "text-rose-600"
                      }`}
                    />
                  ) : (
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isCurrent
                          ? isDark
                            ? "text-purple-400 animate-pulse"
                            : "text-rose-600 animate-pulse"
                          : "text-zinc-400"
                      }`}
                    />
                  )}
                  <span className="truncate">{stg.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Synchronized Live URL Notification Banner */}
      {publishedUrl && !isGenerating && (
        <div
          className={`p-4 rounded-2xl border shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-fade-in backdrop-blur-md ${
            isDark
              ? "bg-[#12121b]/90 border-purple-500/30 text-white"
              : "bg-white/95 border-rose-200 text-zinc-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl border ${
                isDark
                  ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                  : "bg-rose-100/60 border-rose-200 text-rose-600"
              }`}
            >
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold">{siteTitle}</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    isDark
                      ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                      : "bg-rose-500/15 text-rose-700 border-rose-400/30"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      isDark ? "bg-purple-400" : "bg-rose-600"
                    }`}
                  />
                  Live & Synchronized
                </span>
                {publishedUrl.includes("vercel.app") && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isDark
                        ? "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/30"
                        : "bg-pink-500/15 text-pink-700 border-pink-400/30"
                    }`}
                  >
                    Vercel Edge
                  </span>
                )}
              </div>
              <a
                href={publishedUrl}
                target="_blank"
                rel="noreferrer"
                className={`text-xs hover:underline font-mono truncate max-w-sm sm:max-w-md block mt-1 ${
                  isDark ? "text-purple-400 hover:text-purple-300" : "text-rose-600 hover:text-rose-500"
                }`}
              >
                {publishedUrl}
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">

          <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={handleCopyUrl}
              className="!px-3 !py-1.5 !text-xs"
            >
              {copied ? (
                <Check
                  className={`w-3.5 h-3.5 ${
                    isDark ? "text-purple-400" : "text-rose-600"
                  }`}
                />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? "Copied!" : "Copy Live Link"}
            </Interactive3DButton>

          <Interactive3DButton
              variant="primary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={() => window.open(publishedUrl, "_blank")}
              className="!px-3.5 !py-1.5 !text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Live Site
            </Interactive3DButton>
          </div>
        </div>
      )}

      {/* Device preview bar & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        {/* Responsive Viewport Toggles */}
        <div
          className={`flex items-center gap-1.5 p-1 rounded-full border backdrop-blur-md ${
            isDark
              ? "bg-[#12121b]/80 border-purple-500/20"
              : "bg-white/90 border-rose-200/80 shadow-xs"
          }`}
        >

          <Interactive3DButton
            variant={viewDevice === "desktop" ? "primary" : "ghost"}
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => setViewDevice("desktop")}
            className="!py-1.5 !px-3"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="text-[11px]">Desktop</span>
          </Interactive3DButton>

          <Interactive3DButton
            variant={viewDevice === "tablet" ? "primary" : "ghost"}
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => setViewDevice("tablet")}
            className="!py-1.5 !px-3"
          >
            <Tablet className="w-3.5 h-3.5" />
            <span className="text-[11px]">Tablet</span>
          </Interactive3DButton>

          <Interactive3DButton
            variant={viewDevice === "mobile" ? "primary" : "ghost"}
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => setViewDevice("mobile")}
            className="!py-1.5 !px-3"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="text-[11px]">Mobile</span>
          </Interactive3DButton>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickEditOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              quickEditOpen
                ? isDark
                  ? "bg-purple-600 text-white border-purple-400 shadow-sm"
                  : "bg-rose-600 text-white border-rose-500 shadow-sm"
                : isDark
                ? "bg-white/5 hover:bg-white/10 border-purple-500/30 text-purple-200"
                : "bg-white hover:bg-rose-50 border-slate-200 text-slate-800 shadow-xs"
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>✏️ Quick Edit</span>
          </button>

          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => handlePublishVercel()}
            disabled={isPublishing}
            className="!px-3.5 !py-2 !text-xs"
          >
            {isPublishing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deploying to Vercel...</span>
              </>
            ) : (
              <>
                <Share2
                  className={`w-3.5 h-3.5 ${
                    isDark ? "text-purple-400" : "text-rose-600"
                  }`}
                />
                <span>Deploy to Global Vercel</span>
              </>
            )}
          </Interactive3DButton>

          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={handleDownload}
            className="!px-3.5 !py-2 !text-xs"
          >
            <Download
              className={`w-3.5 h-3.5 ${
                isDark ? "text-purple-400" : "text-rose-600"
              }`}
            />
            Export Code
          </Interactive3DButton>
        </div>
      </div>

      {/* Zero-Token Quick Edit & Save Live Panel */}
      {quickEditOpen && (
        <div
          className={`p-4 rounded-2xl border shadow-sm backdrop-blur-md space-y-3 animate-fade-in ${
            isDark
              ? "bg-[#12121b]/85 border-purple-500/25 text-white"
              : "bg-white/90 border-slate-200 text-slate-900"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pencil className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
              <h3 className="text-xs font-bold">
                Quick Edit &amp; Save Live (0 AI Tokens)
              </h3>
              {siteSlug && (
                <span className="text-[11px] font-mono text-zinc-400">
                  /sites/{siteSlug}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setQuickEditOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-zinc-400 cursor-pointer"
              title="Close Quick Edit"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* 1. Find & Replace Text / Prices / Address */}
            <div
              className={`p-3 rounded-xl border space-y-2 ${
                isDark ? "bg-black/30 border-purple-500/20" : "bg-slate-50/70 border-slate-200"
              }`}
            >
              <span className="text-[11px] font-bold block">
                Find &amp; Replace Text / Prices / Address
              </span>
              <input
                type="text"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
                placeholder="Find exact text (e.g. ₹299)"
                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none ${
                  isDark
                    ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                    : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400"
                }`}
              />
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Replace with (e.g. ₹199)"
                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none ${
                  isDark
                    ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                    : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400"
                }`}
              />
              <button
                type="button"
                onClick={handleQuickFindReplace}
                disabled={savingQuickEdit || !findText}
                className="w-full py-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {savingQuickEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                <span>Apply &amp; Save Live</span>
              </button>
            </div>

            {/* 2. Quick Phone / WhatsApp Updater */}
            <div
              className={`p-3 rounded-xl border space-y-2 flex flex-col justify-between ${
                isDark ? "bg-black/30 border-purple-500/20" : "bg-slate-50/70 border-slate-200"
              }`}
            >
              <div className="space-y-2">
                <span className="text-[11px] font-bold flex items-center gap-1">
                  <Phone className="w-3 h-3 text-emerald-600" />
                  Quick Phone / WhatsApp Updater
                </span>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="New Phone / WhatsApp (e.g. +91 9876543210)"
                  className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none ${
                    isDark
                      ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                      : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400"
                  }`}
                />
                <p className="text-[10px] text-zinc-400">
                  Updates wa.me/..., tel:..., and displayed +91 numbers automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={handleQuickPhoneUpdate}
                disabled={savingQuickEdit || !newPhone.trim()}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {savingQuickEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                <span>Update Phone &amp; Save</span>
              </button>
            </div>

            {/* 3. Quick Image Replacer */}
            <div
              className={`p-3 rounded-xl border space-y-2 flex flex-col justify-between ${
                isDark ? "bg-black/30 border-purple-500/20" : "bg-slate-50/70 border-slate-200"
              }`}
            >
              <div className="space-y-2">
                <span className="text-[11px] font-bold flex items-center gap-1">
                  <ImageIcon className="w-3 h-3 text-indigo-600" />
                  Quick Image Replacer ({extractedImages.length} found)
                </span>
                <select
                  value={selectedImgSrc}
                  onChange={(e) => setSelectedImgSrc(e.target.value)}
                  disabled={extractedImages.length === 0}
                  className={`w-full border rounded-lg px-2 py-1.5 text-xs outline-none ${
                    isDark
                      ? "bg-black/50 border-purple-500/25 text-white"
                      : "bg-white border-slate-200 text-slate-900"
                  }`}
                >
                  {extractedImages.length === 0 ? (
                    <option value="">No &lt;img&gt; tags in HTML</option>
                  ) : (
                    extractedImages.map((src, i) => (
                      <option key={src} value={src}>
                        Image #{i + 1}: {src.slice(0, 42)}...
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="url"
                  value={newImgUrl}
                  onChange={(e) => setNewImgUrl(e.target.value)}
                  placeholder="Paste new image URL (https://...)"
                  className={`w-full border rounded-lg px-2.5 py-1.5 text-xs outline-none ${
                    isDark
                      ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500"
                      : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400"
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={handleQuickImageSwap}
                disabled={savingQuickEdit || !selectedImgSrc || !newImgUrl.trim()}
                className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {savingQuickEdit ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                <span>Swap Image &amp; Save</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Canvas Iframe with device framing */}
      <div className="flex justify-center flex-1 min-h-[520px]">
        <div
          className={`h-full border rounded-3xl overflow-hidden shadow-2xl transition-all duration-300 flex flex-col ${
            isDark
              ? "border-purple-500/20 bg-black"
              : "border-rose-200 bg-white"
          } ${
            viewDevice === "mobile"
              ? "w-[375px] max-w-full"
              : viewDevice === "tablet"
              ? "w-[768px] max-w-full"
              : "w-full max-w-5xl"
          }`}
        >
          {/* Mock Browser Frame Header */}
          <div
            className={`px-4 py-2 border-b flex items-center justify-between ${
              isDark
                ? "bg-zinc-950 border-purple-500/15"
                : "bg-rose-50/50 border-rose-100"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isDark ? "bg-purple-500/80" : "bg-rose-500/80"
                }`}
              />
            </div>
            <span className="text-[10px] text-zinc-400 font-mono">
              {viewDevice === "mobile"
                ? "375 x 667 (Mobile)"
                : viewDevice === "tablet"
                ? "768 x 1024 (Tablet)"
                : "100% Responsive Preview"}
            </span>
            <div className="w-8" />
          </div>

          <iframe
            srcDoc={fullPreviewDoc}
            title="Website Live Sandbox"
            className="w-full flex-1 min-h-[500px] border-none bg-black"
            sandbox="allow-scripts allow-forms"
          />
        </div>
      </div>

      {/* Persistent Saved Websites History */}
      <div
        className={`rounded-3xl border shadow-xl backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/90 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div
              className={`p-2 rounded-xl border ${
                isDark
                  ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                  : "bg-rose-100/70 border-rose-200 text-rose-600"
              }`}
            >
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                Saved Websites History ({savedSites.length})
                {historyOpen ? (
                  <ChevronUp className="w-4 h-4 opacity-70" />
                ) : (
                  <ChevronDown className="w-4 h-4 opacity-70" />
                )}
              </h3>
              <p className={`text-[11px] ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                {authStatus === "authenticated"
                  ? "Your persistent published sites stored in Supabase"
                  : "Public/guest generated sites — sign in with Google to tie sites to your account"}
              </p>
            </div>
          </button>

          <Interactive3DButton
            variant="ghost"
            onClick={fetchSavedSites}
            disabled={loadingHistory}
            className="!px-3 !py-1.5 !text-xs"
            title="Refresh Saved Websites"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Interactive3DButton>
        </div>

        {historyOpen && (
          <div
            className={`px-5 pb-5 pt-2 border-t ${
              isDark ? "border-purple-500/15" : "border-rose-100"
            }`}
          >
            {loadingHistory && savedSites.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading saved websites...</span>
              </div>
            ) : savedSites.length === 0 ? (
              <p
                className={`text-xs py-6 text-center ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                No saved websites yet. Build a website above to generate a permanent `/sites/...` URL.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-2">
                {savedSites.map((site) => (
                  <div
                    key={site.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                      isDark
                        ? "bg-black/45 border-purple-500/20 hover:border-purple-400/45"
                        : "bg-rose-50/40 border-rose-200/80 hover:border-rose-400"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <h4 className="text-xs font-bold truncate" title={site.title}>
                        {site.title || "Untitled Site"}
                      </h4>
                      <p
                        className={`text-[11px] font-mono truncate ${
                          isDark ? "text-purple-400" : "text-rose-600"
                        }`}
                      >
                        /sites/{site.slug}
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        {new Date(site.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">

          <Interactive3DButton
                        variant="secondary"
                        glowColor={isDark ? "purple" : "rose"}
                        onClick={() => handleCopyHistoryUrl(site)}
                        className="!px-2.5 !py-1 !text-[11px]"
                      >
                        {copiedHistoryId === site.id ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedHistoryId === site.id ? "Copied" : "Copy Link"}</span>
                      </Interactive3DButton>

          <Interactive3DButton
                        variant="primary"
                        glowColor={isDark ? "purple" : "rose"}
                        onClick={() => handleOpenHistorySite(site.slug)}
                        className="!px-2.5 !py-1 !text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Live Site</span>
                      </Interactive3DButton>

                      <button
                        type="button"
                        onClick={() => handleDeleteSavedSite(site.id)}
                        disabled={deletingSiteId === site.id}
                        aria-label="Delete saved website"
                        className={`ml-auto p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          isDark
                            ? "border-white/10 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40"
                            : "border-rose-200 text-zinc-500 hover:text-rose-600 hover:border-rose-400"
                        }`}
                      >
                        {deletingSiteId === site.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Vercel Token Configuration Modal */}
      {tokenModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setTokenModalOpen(false)}
        >
          <div
            className={`w-full max-w-md border rounded-3xl p-6 shadow-2xl relative space-y-4 ${
              isDark
                ? "bg-[#12121b] border-purple-500/30 text-white"
                : "bg-white border-rose-200 text-zinc-900"
            }`}
            onClick={(e) => e.stopPropagation()}
          >

          <Interactive3DButton
              variant="ghost"
              onClick={() => setTokenModalOpen(false)}
              className="!absolute right-4 top-4 !p-1.5"
            >
              <X className="w-4 h-4" />
            </Interactive3DButton>

            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl border ${
                  isDark
                    ? "bg-purple-500/15 border-purple-500/30 text-purple-400"
                    : "bg-rose-50 border-rose-200 text-rose-600"
                }`}
              >
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Configure Vercel Token</h3>
                <p className="text-xs text-zinc-400">Required for 1-click global edge hosting</p>
              </div>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              To deploy directly to Vercel, generate a Personal Access Token at{" "}
              <a
                href="https://vercel.com/account/tokens"
                target="_blank"
                rel="noreferrer"
                className={`underline font-semibold ${
                  isDark ? "text-purple-400" : "text-rose-600"
                }`}
              >
                vercel.com/account/tokens
              </a>{" "}
              and paste it below.
            </p>

            <input
              type="password"
              value={customVercelToken}
              onChange={(e) => setCustomVercelToken(e.target.value)}
              placeholder="vcp_..."
              className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none font-mono ${
                isDark
                  ? "bg-black/60 border-purple-500/25 text-white focus:border-purple-500"
                  : "bg-rose-50/50 border-rose-200 text-zinc-900 focus:border-rose-500"
              }`}
            />

            <div className="flex justify-end gap-2 pt-2">

          <Interactive3DButton
                variant="ghost"
                onClick={() => setTokenModalOpen(false)}
                className="!text-xs"
              >
                Cancel
              </Interactive3DButton>

          <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={handleSaveModalToken}
                disabled={!customVercelToken.trim()}
                className="!text-xs"
              >
                Save & Deploy Now
              </Interactive3DButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
