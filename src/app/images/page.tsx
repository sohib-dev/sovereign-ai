"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import {
  Wand2,
  Download,
  Loader2,
  Sparkles,
  ImageIcon,
  Smartphone,
  Square,
  RectangleHorizontal,
  AlertTriangle,
  RefreshCw,
  Check,
  Copy,
  History,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import Interactive3DButton from "@/components/Interactive3DButton";

const styles = [
  "Realistic Photo",
  "Cinematic 3D",
  "Cyberpunk",
  "Anime",
  "Minimal Vector",
];

const aspectRatios = [
  { label: "1:1 Square (Feed)", value: "1024x1024", aspectClass: "aspect-square", icon: Square },
  { label: "9:16 Reel / Story", value: "1024x1792", aspectClass: "aspect-[9/16]", icon: Smartphone },
  { label: "16:9 Landscape (Banner)", value: "1792x1024", aspectClass: "aspect-video", icon: RectangleHorizontal },
];

const quickPrompts = [
  "Obsidian cyberpunk warrior glowing with electric purple aura",
  "Luxury minimalist glass perfume bottle on marble pedestal, studio light",
  "Vibrant anime skyline at sunset with glowing neon clouds",
];

interface StudioImageItem {
  id: string;
  prompt: string;
  translatedPrompt?: string;
  url: string;
  mimeType: string;
  style: string;
  size: string;
  provider?: string;
  isFallback?: boolean;
  warning?: string;
  createdAt: Date;
}

interface SavedImageGalleryItem {
  id: string;
  prompt: string;
  image_url: string;
  style?: string | null;
  size?: string | null;
  provider?: string | null;
  created_at: string;
}

function getAspectClass(size?: string): string {
  if (size === "1024x1792") return "aspect-[9/16] max-h-[520px]";
  if (size === "1792x1024") return "aspect-video";
  return "aspect-square max-h-[480px]";
}

function getFileExtension(mimeType: string, url: string): string {
  if (mimeType.includes("png") || url.startsWith("data:image/png")) return "png";
  if (mimeType.includes("webp") || url.startsWith("data:image/webp")) return "webp";
  if (mimeType.includes("svg") || url.startsWith("data:image/svg+xml")) return "svg";
  return "jpg";
}

export default function ImagesPage() {
  const { themeMode } = useAppStore();
  const { status: authStatus } = useSession();
  const isDark = themeMode === "dark";

  const [prompt, setPrompt] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("Realistic Photo");
  const [selectedSize, setSelectedSize] = useState("1024x1024");
  const [isGenerating, setIsGenerating] = useState(false);
  const [images, setImages] = useState<StudioImageItem[]>([]);
  const [activeImage, setActiveImage] = useState<StudioImageItem | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedGallery, setSavedGallery] = useState<SavedImageGalleryItem[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [copiedGalleryId, setCopiedGalleryId] = useState<string | null>(null);
  const [deletingGalleryId, setDeletingGalleryId] = useState<string | null>(null);

  const fetchSavedGallery = useCallback(async () => {
    setLoadingGallery(true);
    try {
      const res = await fetch("/api/images/history", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.data)) {
        setSavedGallery(data.data);
      }
    } catch {
      // Graceful fallback when history table or network is unavailable
    } finally {
      setLoadingGallery(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "loading") return;
    fetchSavedGallery();
  }, [authStatus, fetchSavedGallery]);

  const handleGenerate = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || isGenerating) return;

    setIsGenerating(true);
    setErrorAlert(null);
    toast.loading("Aura Synthesizing visual...", { id: "img-gen" });

    try {
      const customGeminiKey =
        typeof window !== "undefined"
          ? localStorage.getItem("sovereign_custom_gemini_key")?.trim() || ""
          : "";

      const res = await fetch("/api/images/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(customGeminiKey ? { "x-gemini-key": customGeminiKey } : {}),
        },
        body: JSON.stringify({
          prompt: cleanPrompt,
          style: selectedStyle,
          size: selectedSize,
        }),
      });

      const payload = await res.json();

      if (!res.ok || !payload.success || !payload.data) {
        const msg = payload?.error || `Generation failed with status ${res.status}.`;
        setErrorAlert(msg);
        toast.error(msg, { id: "img-gen" });
        return;
      }

      const d = payload.data;
      const mimeType = d.mimeType || "image/jpeg";
      // Preserve full data URI or reconstruct cleanly from base64 string
      let resolvedUrl: string = d.imageUrl || "";
      if (!resolvedUrl && d.base64) {
        resolvedUrl = d.base64.startsWith("data:")
          ? d.base64
          : `data:${mimeType};base64,${d.base64}`;
      }

      if (!resolvedUrl) {
        const missingMsg = "Image payload returned empty. Please try again.";
        setErrorAlert(missingMsg);
        toast.error(missingMsg, { id: "img-gen" });
        return;
      }

      const newImage: StudioImageItem = {
        id: Date.now().toString(),
        prompt: d.prompt || cleanPrompt,
        translatedPrompt: d.translatedPrompt,
        url: resolvedUrl,
        mimeType,
        style: d.style || selectedStyle,
        size: d.size || selectedSize,
        provider: d.provider,
        isFallback: Boolean(d.isFallback),
        warning: d.warning,
        createdAt: new Date(),
      };

      setActiveImage(newImage);
      setImages((prev) => [newImage, ...prev]);

      if (d.isFallback && d.warning) {
        setErrorAlert(d.warning);
        toast(d.warning, { id: "img-gen", icon: "⚠️", duration: 5000 });
      } else {
        toast.success("Artwork synthesized successfully!", { id: "img-gen" });
        fetchSavedGallery();
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Network error while contacting visual generator.";
      setErrorAlert(msg);
      toast.error(msg, { id: "img-gen" });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyPrompt = (item: StudioImageItem) => {
    navigator.clipboard.writeText(item.prompt);
    setCopiedId(item.id);
    toast.success("Prompt copied!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyGalleryUrl = async (item: SavedImageGalleryItem) => {
    try {
      await navigator.clipboard.writeText(item.image_url);
      setCopiedGalleryId(item.id);
      toast.success("Image URL copied!");
      setTimeout(() => setCopiedGalleryId(null), 2000);
    } catch {
      toast.error("Failed to copy image URL.");
    }
  };

  const handleDeleteGalleryImage = async (id: string) => {
    setDeletingGalleryId(id);
    try {
      const res = await fetch(`/api/images/history?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data?.success) {
        setSavedGallery((prev) => prev.filter((item) => item.id !== id));
        toast.success("Image removed from gallery.");
      } else {
        toast.error(data?.error || "Could not delete image.");
      }
    } catch {
      toast.error("Failed to delete image.");
    } finally {
      setDeletingGalleryId(null);
    }
  };

  const activeCanvasAspect = getAspectClass(
    isGenerating ? selectedSize : activeImage?.size || selectedSize
  );

  return (
    <div className="w-full flex-1 flex flex-col space-y-6 animate-fade-in pb-12">
      {/* Studio Header Card */}
      <div
        className={`p-5 rounded-3xl border shadow-xl backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white shadow-purple-950/20"
            : "bg-white/90 border-rose-200/80 text-zinc-900 shadow-rose-500/10"
        }`}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-2xl border ${
                isDark
                  ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                  : "bg-rose-100/70 border-rose-200 text-rose-600"
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Autonomous Visual Studio</h2>
              <p className={`text-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                Serverless AI image synthesis with multi-ratio canvas preview
              </p>
            </div>
          </div>

          <span
            className={`text-[11px] font-mono px-3 py-1 rounded-full border ${
              isDark
                ? "bg-purple-950/30 border-purple-500/30 text-purple-300"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {selectedStyle} • {aspectRatios.find((a) => a.value === selectedSize)?.label.split(" ")[0]}
          </span>
        </div>
      </div>

      {/* Main 2-Column Studio Grid: Left Output Canvas + Right Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT CONTAINER: Visual Canvas & Output */}
        <div
          className={`lg:col-span-6 p-5 rounded-3xl border shadow-xl backdrop-blur-md flex flex-col space-y-4 transition-colors ${
            isDark
              ? "bg-[#12121b]/85 border-purple-500/20 text-white"
              : "bg-white/90 border-rose-200/80 text-zinc-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-2">
              <ImageIcon
                className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`}
              />
              Live Studio Canvas
            </span>
            {activeImage && !isGenerating && (
              <span
                className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  activeImage.isFallback
                    ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                    : isDark
                    ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                    : "bg-rose-500/15 text-rose-700 border-rose-400/30"
                }`}
              >
                {activeImage.isFallback
                  ? "Stylized Fallback"
                  : `Live (${activeImage.provider || "AI"})`}
              </span>
            )}
          </div>

          {/* Clean Alert Banner for Rate Limit / Errors */}
          {errorAlert && (
            <div
              className={`p-3 rounded-2xl border flex items-start justify-between gap-2 text-xs ${
                isDark
                  ? "bg-rose-950/30 border-rose-500/30 text-rose-200"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{errorAlert}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={!prompt.trim() || isGenerating}
                className="shrink-0 inline-flex items-center gap-1 font-bold underline hover:opacity-80 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          )}

          {/* Canvas Frame respecting selected aspect ratio */}
          <div className="w-full flex items-center justify-center">
            <div
              className={`w-full ${activeCanvasAspect} mx-auto rounded-2xl border overflow-hidden relative flex items-center justify-center transition-all duration-300 ${
                isDark
                  ? "bg-[#09090b]/80 border-purple-500/20 shadow-inner"
                  : "bg-rose-50/70 border-rose-200 shadow-inner"
              }`}
            >
              {isGenerating ? (
                /* Animated Pulsing Skeleton Loader */
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center animate-pulse">
                  <div
                    className={`absolute inset-0 opacity-30 ${
                      isDark
                        ? "bg-gradient-to-tr from-purple-900/50 via-fuchsia-900/30 to-purple-900/50"
                        : "bg-gradient-to-tr from-rose-200/70 via-pink-100/60 to-rose-200/70"
                    }`}
                  />
                  <div
                    className={`relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center mb-3 shadow-lg ${
                      isDark
                        ? "bg-purple-600/30 border border-purple-400/40 text-purple-300"
                        : "bg-rose-500/20 border border-rose-400/40 text-rose-600"
                    }`}
                  >
                    <Loader2 className="w-7 h-7 animate-spin" />
                  </div>
                  <p
                    className={`relative z-10 text-sm font-bold tracking-tight ${
                      isDark ? "text-purple-200" : "text-rose-700"
                    }`}
                  >
                    Aura Synthesizing...
                  </p>
                  <p className="relative z-10 text-[11px] text-zinc-400 mt-1">
                    Rendering {selectedStyle} • {selectedSize}
                  </p>
                </div>
              ) : activeImage ? (
                /* Rendered Image Output */
                <img
                  key={activeImage.id}
                  src={activeImage.url}
                  alt={activeImage.prompt}
                  className="w-full h-full object-contain animate-fade-in"
                  onError={() => {
                    setErrorAlert(
                      "Generated image could not be decoded by browser. Please retry."
                    );
                  }}
                />
              ) : (
                /* Clean Empty Initial Canvas */
                <div className="flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${
                      isDark
                        ? "bg-purple-950/30 border-purple-500/25 text-purple-400"
                        : "bg-white border-rose-200 text-rose-500 shadow-xs"
                    }`}
                  >
                    <Wand2 className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold">Canvas Ready</p>
                  <p className={`text-[11px] max-w-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                    Enter a prompt, pick an aesthetic & aspect ratio on the right, and click Generate Visual.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Active Image Action Bar */}
          {activeImage && !isGenerating && (
            <div
              className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${
                isDark ? "border-purple-500/15" : "border-rose-100"
              }`}
            >
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate">{activeImage.prompt}</p>
                {activeImage.translatedPrompt &&
                  activeImage.translatedPrompt.toLowerCase() !==
                    activeImage.prompt.toLowerCase() && (
                    <p
                      className={`text-[10px] truncate ${
                        isDark ? "text-purple-300/80" : "text-rose-600/80"
                      }`}
                    >
                      Translated: {activeImage.translatedPrompt}
                    </p>
                  )}
                <span className="text-[10px] text-zinc-400 font-mono">
                  {activeImage.style} • {activeImage.size}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Interactive3DButton
                  variant="secondary"
                  glowColor={isDark ? "purple" : "rose"}
                  onClick={() => handleCopyPrompt(activeImage)}
                  className="!px-3 !py-1.5 !text-[11px]"
                >
                  {copiedId === activeImage.id ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === activeImage.id ? "Copied" : "Prompt"}</span>
                </Interactive3DButton>

                <a
                  href={activeImage.url}
                  download={`sovereign-studio-${activeImage.id}.${getFileExtension(
                    activeImage.mimeType,
                    activeImage.url
                  )}`}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-white shadow-md transition-transform hover:scale-103 ${
                    isDark
                      ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 shadow-purple-600/30"
                      : "bg-gradient-to-r from-rose-600 to-pink-600 shadow-rose-600/30"
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT CONTAINER: Controls + Artworks Gallery */}
        <div className="lg:col-span-6 space-y-6">
          <div
            className={`p-6 rounded-3xl border shadow-xl backdrop-blur-md space-y-4 transition-colors ${
              isDark
                ? "bg-[#12121b]/80 border-purple-500/20 text-white"
                : "bg-white/90 border-rose-200/80 text-zinc-900"
            }`}
          >
            <div className="space-y-2">
              <label className="text-xs font-bold block">Visual Concept Prompt</label>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleGenerate();
                  }
                }}
                placeholder="Describe your visual concept (e.g. 'A futuristic cybernetic dragon glowing in electric purple aura')..."
                rows={3}
                className={`w-full rounded-2xl p-3.5 text-xs sm:text-sm border outline-none transition-all resize-none ${
                  isDark
                    ? "bg-black/60 border-purple-500/20 text-white placeholder:text-zinc-500 focus:border-purple-500"
                    : "bg-rose-50/50 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
                }`}
              />
              {/* Quick Prompt Ideas */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => setPrompt(qp)}
                    className={`text-[10px] px-2.5 py-1 rounded-full border transition-colors truncate max-w-full cursor-pointer ${
                      isDark
                        ? "bg-purple-950/25 border-purple-500/20 text-purple-300 hover:bg-purple-900/40"
                        : "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100"
                    }`}
                  >
                    + {qp.slice(0, 42)}...
                  </button>
                ))}
              </div>
            </div>

            {/* Style Selector */}
            <div>
              <span className={`text-xs font-semibold block mb-2 ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                Rendering Aesthetic:
              </span>
              <div className="flex flex-wrap gap-2">
                {styles.map((s) => (
                  <Interactive3DButton
                    key={s}
                    variant={selectedStyle === s ? "primary" : "secondary"}
                    glowColor={isDark ? "purple" : "rose"}
                    onClick={() => setSelectedStyle(s)}
                    className="!py-1.5 !px-3 !text-xs"
                  >
                    {s}
                  </Interactive3DButton>
                ))}
              </div>
            </div>

            {/* Aspect Ratio Selector */}
            <div>
              <span className={`text-xs font-semibold block mb-2 ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                Aspect Ratio & Dimensions:
              </span>
              <div className="flex flex-wrap gap-2">
                {aspectRatios.map((ar) => {
                  const Icon = ar.icon;
                  return (
                    <Interactive3DButton
                      key={ar.value}
                      variant={selectedSize === ar.value ? "primary" : "secondary"}
                      glowColor={isDark ? "purple" : "rose"}
                      onClick={() => setSelectedSize(ar.value)}
                      className="!py-1.5 !px-3 !text-xs"
                    >
                      <Icon className="w-3.5 h-3.5 mr-1" />
                      {ar.label}
                    </Interactive3DButton>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={handleGenerate}
                disabled={!prompt.trim() || isGenerating}
                className="w-full sm:w-auto !px-6 !py-2.5"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Aura Synthesizing...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Generate Visual</span>
                  </>
                )}
              </Interactive3DButton>
            </div>
          </div>

          {/* Synthesized Artworks History */}
          <div
            className={`p-5 rounded-3xl border shadow-xl backdrop-blur-md space-y-3 transition-colors ${
              isDark
                ? "bg-[#12121b]/80 border-purple-500/20 text-white"
                : "bg-white/90 border-rose-200/80 text-zinc-900"
            }`}
          >
            <h3 className="text-xs font-bold flex items-center gap-2">
              <ImageIcon
                className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`}
              />
              Synthesized Artworks ({images.length})
            </h3>

            {images.length === 0 ? (
              <p className={`text-xs py-4 text-center ${isDark ? "text-zinc-500" : "text-zinc-400"}`}>
                Your generated visuals will appear here for instant switching.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {images.map((img) => {
                  const isSelected = activeImage?.id === img.id;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => {
                        setActiveImage(img);
                        setErrorAlert(img.isFallback && img.warning ? img.warning : null);
                      }}
                      className={`group rounded-xl border overflow-hidden text-left transition-all cursor-pointer ${
                        isSelected
                          ? isDark
                            ? "border-purple-400 ring-2 ring-purple-500/40"
                            : "border-rose-500 ring-2 ring-rose-500/40"
                          : isDark
                          ? "border-purple-500/20 hover:border-purple-400/50"
                          : "border-rose-200 hover:border-rose-400"
                      }`}
                    >
                      <div className="aspect-square bg-black/20 overflow-hidden">
                        <img
                          src={img.url}
                          alt={img.prompt}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Persistent Saved Images Gallery */}
      <div
        className={`p-5 rounded-3xl border shadow-xl backdrop-blur-md space-y-4 transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/90 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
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
              <h3 className="text-sm font-bold">
                Saved Images Gallery ({savedGallery.length})
              </h3>
              <p className={`text-[11px] ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                {authStatus === "authenticated"
                  ? "Your persistent creations stored in Supabase"
                  : "Guest gallery — sign in with Google to tie images to your account"}
              </p>
            </div>
          </div>

          <Interactive3DButton
            variant="ghost"
            onClick={fetchSavedGallery}
            disabled={loadingGallery}
            className="!px-3 !py-1.5 !text-xs"
            title="Refresh Saved Images"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingGallery ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Interactive3DButton>
        </div>

        {loadingGallery && savedGallery.length === 0 ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading saved images gallery...</span>
          </div>
        ) : savedGallery.length === 0 ? (
          <p className={`text-xs py-6 text-center ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
            No saved images yet — generate an image above to save it to your gallery.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedGallery.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${
                  isDark
                    ? "bg-black/45 border-purple-500/20 hover:border-purple-400/45"
                    : "bg-rose-50/40 border-rose-200/80 hover:border-rose-400"
                }`}
              >
                <div className="aspect-square bg-black/30 overflow-hidden relative group">
                  <img
                    src={item.image_url}
                    alt={item.prompt}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold line-clamp-2" title={item.prompt}>
                      {item.prompt}
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-1 font-mono">
                      {[item.style, item.size, new Date(item.created_at).toLocaleDateString()]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Interactive3DButton
                      variant="secondary"
                      glowColor={isDark ? "purple" : "rose"}
                      onClick={() => handleCopyGalleryUrl(item)}
                      className="!px-2.5 !py-1 !text-[11px]"
                    >
                      {copiedGalleryId === item.id ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>
                        {copiedGalleryId === item.id ? "Copied" : "Copy Image URL"}
                      </span>
                    </Interactive3DButton>

                    <a
                      href={item.image_url}
                      download={`sovereign-studio-${item.id}.${getFileExtension(
                        "",
                        item.image_url
                      )}`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-white shadow-sm transition-transform hover:scale-103 ${
                        isDark
                          ? "bg-gradient-to-r from-purple-600 to-fuchsia-600"
                          : "bg-gradient-to-r from-rose-600 to-pink-600"
                      }`}
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDeleteGalleryImage(item.id)}
                      disabled={deletingGalleryId === item.id}
                      aria-label="Delete saved image"
                      className={`ml-auto p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        isDark
                          ? "border-white/10 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40"
                          : "border-rose-200 text-zinc-500 hover:text-rose-600 hover:border-rose-400"
                      }`}
                    >
                      {deletingGalleryId === item.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
