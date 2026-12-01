"use client";

import React, { useState, useEffect } from "react";
import {
  Send,
  CheckCheck,
  Bot,
  RefreshCw,
  Sparkles,
  Phone,
  Search,
  MapPin,
  Star,
  MessageCircle,
  Loader2,
  ExternalLink,
  Globe,
  Zap,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import Interactive3DButton from "@/components/Interactive3DButton";
import type { BusinessLead } from "@/app/api/leads/route";

interface WaMsg {
  id: string;
  from: string;
  text: string;
  reply: string;
  time: string;
}

export default function WhatsAppPage() {
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";

  const [messages, setMessages] = useState<WaMsg[]>([]);
  const [inputText, setInputText] = useState("");
  const [senderName] = useState("+1 (555) 234-5678 (Client Lead)");
  const [isLoading, setIsLoading] = useState(false);

  // Local Client Finder & Pitch state
  const [businessType, setBusinessType] = useState("Cafe");
  const [location, setLocation] = useState("Jamnagar, Gujarat");
  const [leads, setLeads] = useState<BusinessLead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsSource, setLeadsSource] = useState<string | null>(null);

  // Demo Website building state per lead (by lead id)
  const [websiteTier, setWebsiteTier] = useState<"demo" | "pro">("demo");
  const [buildingDemoId, setBuildingDemoId] = useState<string | null>(null);
  const [demoUrls, setDemoUrls] = useState<Record<string, string>>({});
  const [demoErrors, setDemoErrors] = useState<Record<string, string>>({});

  const NICHE_PILLS = [
    { label: "Cafe", value: "Cafe" },
    { label: "Gym & Fitness", value: "Gym & Fitness" },
    { label: "Salon & Spa", value: "Salon & Spa" },
    { label: "Dental Clinic", value: "Dental Clinic" },
    { label: "Coaching Classes", value: "Coaching Classes" },
    { label: "Clothing Store", value: "Clothing Store" },
    { label: "Bakery", value: "Bakery" },
    { label: "All High-Potential", value: "Local Business" },
  ];

  const handleFindLeads = async (isRefresh = false, overrideNiche?: string) => {
    const activeNiche = (overrideNiche || businessType).trim();
    if (!activeNiche || leadsLoading) return;

    setLeadsLoading(true);
    const toastId = toast.loading(
      isRefresh
        ? `Fetching fresh ${activeNiche} leads in ${location}...`
        : `Searching 8–10 ${activeNiche} leads in ${location}...`,
      { id: "leads" }
    );

    try {
      const excludeNames = isRefresh ? leads.map((l) => l.name) : [];
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessType: activeNiche,
          location: location.trim() || "Jamnagar, Gujarat",
          excludeNames,
          refreshSeed: Date.now(),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        source?: string;
        leads?: BusinessLead[];
        error?: string;
      };
      if (data.success && Array.isArray(data.leads)) {
        setLeads(data.leads);
        setLeadsSource(data.source || null);
        toast.success(`Found ${data.leads.length} verified leads!`, { id: toastId });
      } else {
        toast.error(data.error || "Could not fetch leads.", { id: toastId });
      }
    } catch {
      toast.error("Failed to connect to Lead Finder API.", { id: toastId });
    } finally {
      setLeadsLoading(false);
    }
  };

  const handleBuildDemoSite = async (lead: BusinessLead) => {
    if (buildingDemoId) return;
    setBuildingDemoId(lead.id);
    setDemoErrors((prev) => ({ ...prev, [lead.id]: "" }));
    const toastId = toast.loading(`Building modern demo website for ${lead.name}...`, { id: `demo-${lead.id}` });

    try {
      const prompt = `Build a complete, modern, responsive single-file landing page for "${lead.name}", a popular ${lead.businessType.toLowerCase()} business located at ${lead.address}, ${lead.location}.
Include:
1. Eye-catching hero section with welcoming headline and clear branding.
2. Services/Menu/Pricing section tailored to ${lead.businessType} in India (prices in ₹ INR).
3. Direct WhatsApp booking & inquiry CTA button linked to wa.me/${(lead.phone || "").replace(/[^\d]/g, "") || "919999999999"}.
4. About us section highlighting local quality and customer trust in ${lead.location}.
5. Location & Contact section mentioning ${lead.address} with store hours and a clean Google Maps directions card.
6. Mobile-responsive layout styled with Tailwind CSS, glassmorphism cards, and warm inviting colors.`;

      const res = await fetch("/api/websites/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          category: lead.businessType.toLowerCase(),
          tier: websiteTier,
        }),
      });

      const json = await res.json();
      if (json.success && json.data?.liveUrl) {
        const fullUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}${json.data.liveUrl}`
            : json.data.liveUrl;
        setDemoUrls((prev) => ({ ...prev, [lead.id]: fullUrl }));
        toast.success(`Demo site ready for ${lead.name}!`, { id: toastId });
      } else {
        const err = json.error || "Failed to generate demo site.";
        setDemoErrors((prev) => ({ ...prev, [lead.id]: err }));
        toast.error(err, { id: toastId });
      }
    } catch {
      const err = "Connection error generating demo site.";
      setDemoErrors((prev) => ({ ...prev, [lead.id]: err }));
      toast.error(err, { id: toastId });
    } finally {
      setBuildingDemoId(null);
    }
  };

  const handlePitchOnWhatsApp = (lead: BusinessLead) => {
    const customDemo = demoUrls[lead.id];
    const sampleUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/websites`
        : "https://ai-agent-platform-beta-three.vercel.app/websites";

    let pitch = "";
    if (customDemo) {
      pitch = `Hi ${lead.name} team! 👋\n\nI noticed you don't have a modern website yet, so I built a quick live preview for ${lead.name} here:\n${customDemo}\n\nI can make this live with your phone number & photos for just ₹399. Let me know if you'd like any changes!`;
    } else if (lead.hasWebsite) {
      pitch = `Hi ${lead.name} team! 👋\n\nI came across your business in ${lead.location} and took a look at your website${
        lead.websiteUrl ? ` (${lead.websiteUrl})` : ""
      }.\n\nWe specialize in high-converting modern website redesigns for local ${lead.businessType.toLowerCase()} businesses, featuring lightning-fast mobile loading, modern UI, and direct WhatsApp booking.\n\nTake a look at our recent work: ${sampleUrl}\n\nCould I share a 60-second video audit or a free modern homepage concept for ${lead.name}?`;
    } else {
      pitch = `Hi ${lead.name} team! 👋\n\nI noticed ${lead.name} in ${lead.location} has great customer reviews${
        lead.rating ? ` (${lead.rating}★)` : ""
      }, but doesn't have a dedicated website yet.\n\nWe build fast, mobile-ready websites for local ${lead.businessType.toLowerCase()} businesses with online menus/booking & WhatsApp integration — ready in 24 hours.\n\nCheck out a live sample here: ${sampleUrl}\n\nWould you like me to share a free custom preview for ${lead.name}?`;
    }

    const cleanPhone = (lead.phone || "").replace(/[^\d]/g, "");
    const encoded = encodeURIComponent(pitch);
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;

    window.open(waUrl, "_blank", "noopener,noreferrer");
    toast.success(`Opening WhatsApp pitch for ${lead.name}`);
  };

  const fetchMessages = async () => {
    try {
      const res = await fetch("/api/whatsapp");
      const data = await res.json();
      if (data.success) {
        setMessages(data.data);
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const handleSendSimulation = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading) return;

    setIsLoading(true);
    setInputText("");
    toast.loading("Autonomous WhatsApp Agent replying...", { id: "wa" });

    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: senderName, text }),
      });

      const data = await res.json();
      if (data.success) {
        toast.success("WhatsApp message processed!", { id: "wa" });
        fetchMessages();
      } else {
        toast.error("Error sending message.", { id: "wa" });
      }
    } catch {
      toast.error("Failed to connect to WhatsApp API.", { id: "wa" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col space-y-6 animate-fade-in pb-12">
      {/* Sleek Slim WhatsApp Gateway Status Bar */}
      <div
        className={`px-4 py-2.5 rounded-2xl border backdrop-blur-md flex flex-wrap items-center justify-between gap-2 transition-all ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white shadow-sm"
            : "bg-white/80 border-slate-200/80 text-zinc-800 shadow-sm"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`p-1.5 rounded-xl border ${
              isDark
                ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                : "bg-rose-50 border-rose-200 text-rose-600"
            }`}
          >
            <Phone className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold tracking-tight">Autonomous WhatsApp Gateway</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                isDark
                  ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                  : "bg-emerald-500/10 text-emerald-700 border-emerald-300"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                  isDark ? "bg-purple-400" : "bg-emerald-600"
                }`}
              />
              Live &amp; Listening
            </span>
          </div>
          <span className="hidden md:inline text-[11px] text-zinc-400">
            • Auto-replies with conversational AI
          </span>
        </div>

        <button
          type="button"
          onClick={fetchMessages}
          className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
            isDark
              ? "bg-white/5 hover:bg-white/10 border-purple-500/30 text-purple-300"
              : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
          }`}
        >
          <RefreshCw className="w-3 h-3" />
          <span>Sync Logs</span>
        </button>
      </div>

      {/* Local Client Finder & Pitch */}
      <div
        className={`p-6 rounded-3xl border shadow-xl backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/90 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Search className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
              Local Client Finder &amp; Pitch
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Find local businesses without a website and pitch them on WhatsApp in one click.
            </p>
          </div>
          {leadsSource && (
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border self-start sm:self-auto ${
                isDark
                  ? "bg-purple-500/10 border-purple-500/30 text-purple-300"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {leadsSource === "google_maps" ? "Google Maps Live" : "AI Smart Finder"}
            </span>
          )}
        </div>

        {/* Quick Select Niche Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-[11px] font-bold text-zinc-400 mr-1">Hot Niches:</span>
          {NICHE_PILLS.map((pill) => {
            const isSelected = businessType.toLowerCase() === pill.value.toLowerCase();
            return (
              <button
                key={pill.label}
                type="button"
                onClick={() => {
                  setBusinessType(pill.value);
                  handleFindLeads(false, pill.value);
                }}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                  isSelected
                    ? isDark
                      ? "bg-purple-600 text-white border-purple-400 shadow-sm"
                      : "bg-rose-600 text-white border-rose-400 shadow-sm"
                    : isDark
                    ? "bg-white/5 hover:bg-white/10 border-purple-500/20 text-zinc-300"
                    : "bg-slate-50 hover:bg-rose-50 border-slate-200 text-slate-700 hover:text-rose-600"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 mb-4">
          <input
            type="text"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleFindLeads(false);
            }}
            placeholder="Business Niche (e.g. Cafe, Gym)"
            className={`border rounded-xl px-3.5 py-2.5 text-xs outline-none transition-colors ${
              isDark
                ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500 focus:border-purple-500"
                : "bg-rose-50/40 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
            }`}
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleFindLeads(false);
            }}
            placeholder="City (e.g. Jamnagar, Sikka)"
            className={`border rounded-xl px-3.5 py-2.5 text-xs outline-none transition-colors ${
              isDark
                ? "bg-black/50 border-purple-500/25 text-white placeholder:text-zinc-500 focus:border-purple-500"
                : "bg-rose-50/40 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
            }`}
          />
          <Interactive3DButton
            variant="primary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => handleFindLeads(false)}
            disabled={!businessType.trim() || leadsLoading}
            className="!py-2.5 !text-xs justify-center"
          >
            {leadsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>{leadsLoading ? "Searching..." : "Find Leads"}</span>
          </Interactive3DButton>
          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => handleFindLeads(true)}
            disabled={!businessType.trim() || leadsLoading}
            className="!py-2.5 !text-xs justify-center"
            title="Fetch a fresh batch of new local leads"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${leadsLoading ? "animate-spin" : ""}`} />
            <span>More Leads</span>
          </Interactive3DButton>
        </div>

        {leads.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4 mb-2">
              <span className="text-xs font-semibold text-zinc-500">
                Demo Build Mode:
              </span>
              <div
                className={`inline-flex items-center p-1 rounded-full border text-[11px] font-semibold ${
                  isDark
                    ? "bg-zinc-900/90 border-purple-500/25"
                    : "bg-slate-100/90 border-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setWebsiteTier("demo")}
                  className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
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
                  className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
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
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className={`p-4 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 transition-all ${
                  isDark
                    ? "bg-black/40 border-purple-500/20"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug">{lead.name}</h3>
                    {lead.hasWebsite ? (
                      <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                        <Globe className="w-2.5 h-2.5" />
                        Website Exists
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                        No Website — High Potential
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-zinc-500 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
                    <span>{lead.address}</span>
                  </p>

                  <div className="flex items-center gap-3 text-xs text-zinc-500">
                    {lead.rating !== null && (
                      <span className="flex items-center gap-1 font-semibold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {lead.rating}
                      </span>
                    )}
                    {lead.phone ? (
                      <span className="font-mono text-[11px]">{lead.phone}</span>
                    ) : (
                      <span className="text-[11px] text-zinc-400 italic">No Phone Listed</span>
                    )}
                    {lead.hasWebsite && lead.websiteUrl && (
                      <a
                        href={lead.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-blue-600 hover:underline flex items-center gap-0.5 truncate max-w-[140px]"
                        title={lead.websiteUrl}
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">Visit Existing Site</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Live Demo Status / Error Bar */}
                {demoUrls[lead.id] && (
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-500/30">
                    <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
                      Demo Website Live!
                    </span>
                    <a
                      href={demoUrls[lead.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-white bg-purple-600 hover:bg-purple-700 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <span>Open Live Demo</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                )}

                {demoErrors[lead.id] && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2 rounded-xl border border-rose-200 dark:border-rose-500/30 flex items-center justify-between">
                    <span>⚠️ {demoErrors[lead.id]}</span>
                    <button
                      type="button"
                      onClick={() => handleBuildDemoSite(lead)}
                      className="underline font-bold ml-1 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePitchOnWhatsApp(lead)}
                    className={`flex-1 min-w-[140px] px-3 py-2 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer ${
                      demoUrls[lead.id]
                        ? "bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/50"
                        : lead.hasWebsite
                        ? "bg-blue-600 hover:bg-blue-700"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>
                      {demoUrls[lead.id]
                        ? "Pitch with Demo Link"
                        : lead.hasWebsite
                        ? "Pitch Website Redesign"
                        : "Pitch on WhatsApp"}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleBuildDemoSite(lead)}
                    disabled={buildingDemoId === lead.id}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                      demoUrls[lead.id]
                        ? "bg-purple-100 dark:bg-purple-950/60 border-purple-300 dark:border-purple-500/40 text-purple-700 dark:text-purple-300"
                        : websiteTier === "pro"
                        ? isDark
                          ? "bg-indigo-600/30 hover:bg-indigo-600/45 border-indigo-400/50 text-indigo-200 shadow-sm"
                          : "bg-indigo-50 hover:bg-indigo-100 border-indigo-300 text-indigo-700 shadow-sm"
                        : isDark
                        ? "bg-purple-600/20 hover:bg-purple-600/35 border-purple-500/30 text-purple-200"
                        : "bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-700"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                    title={
                      websiteTier === "pro"
                        ? "Generate a luxury 3D interactive agency website for this business"
                        : "Generate a fast, lightweight demo website for this business"
                    }
                  >
                    {buildingDemoId === lead.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500" />
                    ) : websiteTier === "pro" ? (
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span>
                      {buildingDemoId === lead.id
                        ? "Building Demo..."
                        : demoUrls[lead.id]
                        ? "Rebuild Demo"
                        : websiteTier === "pro"
                        ? "✨ Build 3D Pro Site"
                        : "⚡ Build Demo Site"}
                    </span>
                  </button>

                  <a
                    href={lead.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lead.name + ' ' + lead.address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-colors ${
                      isDark
                        ? "bg-white/5 hover:bg-white/10 border-purple-500/30 text-purple-300"
                        : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                    }`}
                    title="View on Google Maps"
                  >
                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                    <span className="hidden sm:inline">Maps</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                  </a>
                </div>
              </div>
            ))}
            </div>
          </>
        )}
      </div>

    </div>
  );
}
