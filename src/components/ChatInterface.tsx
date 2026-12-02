"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  ArrowUp,
  Mail,
  Calendar,
  Globe,
  Terminal,
  ExternalLink,
  Copy,
  Check,
  ImagePlus,
  X,
  Mic,
  MicOff,
  Volume2,
  Square,
  Loader2,
  Sparkles,
  BookOpen,
  Trash2,
  Upload,
  FileText,
  MessageCircle,
  MapPin,
  Star,
  Zap,
  Download,
  Sun,
  Moon,
  MessageSquare,
  Layers,
  Settings,
  ArrowRight,
  LayoutGrid,
} from "lucide-react";
import { useRouter } from "next/navigation";
import HolographicBrain from "@/components/HolographicBrain";
import type { BusinessLead } from "@/app/api/leads/route";
import type { AutoAgentStep } from "@/app/api/chat/route";
import ReactMarkdown from "react-markdown";
import { useAppStore } from "@/lib/store";
import { getOrCreateDeviceId } from "@/lib/deviceId";
import { Message } from "@/types";
import Interactive3DButton from "@/components/Interactive3DButton";
import Link from "next/link";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { playSuccessChime, playButtonPop } from "@/lib/soundEffects";

const quickPills = [
  {
    label: "✉️ Draft Client Email",
    prompt: "Draft a concise, professional project update email to my client confirming deployment.",
  },
  {
    label: "🌐 Build a Website",
    prompt: "Build a responsive dark-theme landing page for a modern SaaS startup.",
  },
  {
    label: "📅 Schedule Strategy Meeting",
    prompt: "Schedule a 45-minute product strategy call on Google Calendar for tomorrow at 3 PM.",
  },
];

interface StagedImage {
  dataUrl: string;
  mimeType: string;
  name: string;
}

interface KnowledgeDoc {
  id: string;
  filename: string;
  content: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

async function compressAndReadImage(file: File): Promise<StagedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      // Keep small images (< 900KB) or SVGs untouched
      if (rawDataUrl.length < 1_200_000 || file.type === "image/svg+xml") {
        resolve({
          dataUrl: rawDataUrl,
          mimeType: file.type || "image/png",
          name: file.name || "pasted-image.png",
        });
        return;
      }

      // Downscale oversized screenshots smoothly to fit serverless limits cleanly
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            dataUrl: rawDataUrl,
            mimeType: file.type || "image/jpeg",
            name: file.name || "image.jpg",
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.85);
        resolve({
          dataUrl: compressed,
          mimeType: "image/jpeg",
          name: file.name || "image.jpg",
        });
      };
      img.onerror = () => reject(new Error("Invalid image format."));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function ChatInterface() {
  const {
    deviceId,
    setDeviceId,
    messages: storeMessages,
    appendMessageToSession,
    updateMessageInSession,
    isLoading,
    setIsLoading,
    themeMode,
    toggleTheme,
    currentConversation,
    setCurrentConversation,
    clearMessages,
    autoVoice,
  } = useAppStore();

  const { data: session } = useSession();
  const router = useRouter();
  const userEmail = session?.user?.email ?? null;

  const [welcomeStep, setWelcomeStep] = useState<1 | 2 | 3>(1);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const welcomeCardRef = useRef<HTMLDivElement>(null);
  const finalePortalRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef<number>(0);
  const scrollVelocityRef = useRef<number>(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"general" | "coder" | "websiteBuilder">("general");
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // ─── Knowledge Base (RAG) state ───────────────────────────────────────────
  const [kbOpen, setKbOpen] = useState(false);
  const [kbDocs, setKbDocs] = useState<KnowledgeDoc[]>([]);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbUploading, setKbUploading] = useState(false);
  const kbFileRef = useRef<HTMLInputElement>(null);

  // ─── Persistent chat history ──────────────────────────────────────────────
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);

  // ─── Inline Lead Finder results per message ───────────────────────────────
  const [leadsByMessageId, setLeadsByMessageId] = useState<Record<string, BusinessLead[]>>({});
  const [buildingDemoId, setBuildingDemoId] = useState<string | null>(null);
  const [demoUrls, setDemoUrls] = useState<Record<string, string>>({});
  const [demoErrors, setDemoErrors] = useState<Record<string, string>>({});

  // ─── 🤖 Auto-Agent Mode (Multi-Step Autonomous Execution) ─────────────────
  const [autoAgentMode, setAutoAgentMode] = useState(false);
  const [agentStepsByMsgId, setAgentStepsByMsgId] = useState<Record<string, AutoAgentStep[]>>({});
  const [agentImagesByMsgId, setAgentImagesByMsgId] = useState<Record<string, string[]>>({});
  const [collapsedAgentSteps, setCollapsedAgentSteps] = useState<Record<string, boolean>>({});

  // Image Upload / Paste / DragDrop state
  const [pendingImage, setPendingImage] = useState<StagedImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Voice Input (Mic) state
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseTextBeforeVoiceRef = useRef<string>("");

  // Neural Voice Output (TTS) state
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sidebarClickedRef = useRef(false);
  const hasStartedNewChatRef = useRef(false);

  const isDark = themeMode === "dark";

  // Smooth damped scrollProgress (0..1) and scrollVelocity for the 600vh Stage 1 space flight
  useEffect(() => {
    if (messages.length > 0 || welcomeStep !== 1) {
      scrollProgressRef.current = 0;
      scrollVelocityRef.current = 0;
      return;
    }

    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    let rawProgress = 0;
    let dampedProgress = 0;
    let prevDamped = 0;
    let rafId = 0;

    const onScroll = () => {
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      rawProgress = Math.min(1, Math.max(0, scroller.scrollTop / maxScroll));
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      prevDamped = dampedProgress;
      dampedProgress += (rawProgress - dampedProgress) * 0.085;
      const vel = (dampedProgress - prevDamped) * 60;
      scrollProgressRef.current = dampedProgress;
      scrollVelocityRef.current = scrollVelocityRef.current * 0.85 + vel * 0.15;

      const card = welcomeCardRef.current;
      if (card) {
        // Fade out Welcome card smoothly as scrollProgress goes from 0.02 to 0.12
        const fade =
          dampedProgress <= 0.02
            ? 1
            : dampedProgress >= 0.12
              ? 0
              : 1 - (dampedProgress - 0.02) / 0.1;
        card.style.opacity = String(fade);
        card.style.transform = `translateY(${(1 - fade) * -28}px) scale(${0.96 + fade * 0.04})`;
        card.style.pointerEvents = fade < 0.05 ? "none" : "auto";
      }

      const portal = finalePortalRef.current;
      if (portal) {
        // Fade in Finale Workspace Portal card smoothly as scrollProgress goes from 0.92 to 1.0
        const portalFade =
          dampedProgress <= 0.92
            ? 0
            : dampedProgress >= 1.0
              ? 1
              : (dampedProgress - 0.92) / 0.08;
        portal.style.opacity = String(portalFade);
        portal.style.transform = `translateY(${(1 - portalFade) * 24}px) scale(${0.95 + portalFade * 0.05})`;
        portal.style.pointerEvents = portalFade > 0.1 ? "auto" : "none";
      }
    };

    tick();

    return () => {
      cancelAnimationFrame(rafId);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [messages.length, welcomeStep]);

  // Always start on a fresh empty New Chat screen on mount/refresh,
  // and skip Stage 1/2 intro if already completed in this browser session
  useEffect(() => {
    try {
      if (sessionStorage.getItem("sovereign_intro_completed") === "true") {
        setWelcomeStep(3);
      }
    } catch {
      // ignore storage errors
    }

    setCurrentConversation(null);
    clearMessages();
    setMessages([]);

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("aside")) {
        sidebarClickedRef.current = true;
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, [setCurrentConversation, clearMessages]);

  // Hydrate conversation messages only after explicit sidebar selection or new chat
  useEffect(() => {
    if (currentConversation) {
      if (!sidebarClickedRef.current && !hasStartedNewChatRef.current) {
        setCurrentConversation(null);
        setMessages([]);
        return;
      }
      setMessages(currentConversation.messages || []);
    } else if (storeMessages.length === 0) {
      setMessages([]);
    }
  }, [currentConversation, storeMessages, setCurrentConversation]);

  // ─── Load knowledge docs when KB drawer opens ─────────────────────────────
  useEffect(() => {
    if (!kbOpen || !userEmail) return;
    setKbLoading(true);
    fetch("/api/knowledge")
      .then((r) => r.json())
      .then((data: { docs?: KnowledgeDoc[] }) => {
        setKbDocs(Array.isArray(data.docs) ? data.docs : []);
      })
      .catch(() => {})
      .finally(() => setKbLoading(false));
  }, [kbOpen, userEmail]);

  // Cleanup audio & mic on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (ttsAbortRef.current) {
        ttsAbortRef.current.abort();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, activeStep, pendingImage]);

  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setSpeakingMsgId(null);
    setLoadingTtsId(null);
  }, []);

  const speakMessage = useCallback(
    async (msgId: string, text: string) => {
      if (speakingMsgId === msgId || loadingTtsId === msgId) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      setLoadingTtsId(msgId);

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error("Voice synthesis failed.");
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          stopSpeaking();
        };
        audio.onerror = () => {
          stopSpeaking();
          toast.error("Audio playback error.");
        };

        setLoadingTtsId(null);
        setSpeakingMsgId(msgId);
        await audio.play();
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          toast.error("Could not synthesize neural voice.");
        }
        stopSpeaking();
      }
    },
    [speakingMsgId, loadingTtsId, stopSpeaking]
  );

  const stageImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, GIF).");
      return;
    }
    try {
      const staged = await compressAndReadImage(file);
      setPendingImage(staged);
      toast.success("Image ready for Vision analysis!", { duration: 1500 });
    } catch {
      toast.error("Failed to process image.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      stageImageFile(file);
    }
    e.target.value = "";
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          stageImageFile(file);
          return;
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      stageImageFile(file);
    }
  };

  const toggleVoiceRecording = () => {
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      toast.error("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-IN";

      baseTextBeforeVoiceRef.current = input.trim();

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        const prefix = baseTextBeforeVoiceRef.current;
        setInput(prefix ? `${prefix} ${transcript}` : transcript);
      };

      recognition.onerror = (event) => {
        setIsRecording(false);
        if (event.error !== "aborted") {
          toast.error(`Microphone error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      toast.error("Could not start microphone recognition.");
    }
  };

  const handleSend = async (customPrompt?: string) => {
    const rawText = (customPrompt || input).trim();
    const staged = customPrompt ? null : pendingImage;

    if ((!rawText && !staged) || isLoading) return;

    hasStartedNewChatRef.current = true;

    // Stop voice recording if active when user clicks Send
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsRecording(false);
    }

    const displayContent = rawText || "Analyze this image";

    // Ensure unique per-device session ID so chats never mix across devices or users
    const activeDeviceId = deviceId || getOrCreateDeviceId();
    if (!deviceId && activeDeviceId) {
      setDeviceId(activeDeviceId);
    }
    const activeConvId =
      currentConversation?.id ||
      "sess-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: displayContent,
      timestamp: new Date(),
      imageUrl: staged?.dataUrl,
      imageMimeType: staged?.mimeType,
    };

    setMessages((prev) => [...prev, userMessage]);
    appendMessageToSession(activeConvId, userMessage, displayContent);
    if (!customPrompt) {
      setInput("");
      setPendingImage(null);
    }
    setIsLoading(true);

    const isWebReq =
      !staged &&
      (displayContent.toLowerCase().includes("website") ||
        displayContent.toLowerCase().includes("webside") ||
        displayContent.toLowerCase().includes("site bana"));

    setActiveStep(
      staged
        ? "👁️ Analyzing uploaded image with Gemini Vision..."
        : autoAgentMode
        ? "🤖 Auto-Agent planning multi-step execution..."
        : isWebReq
        ? "⚡ Synthesizing live responsive website & URL..."
        : "Analyzing & executing autonomous workflow..."
    );

    try {
      const customKey =
        typeof window !== "undefined"
          ? localStorage.getItem("sovereign_custom_gemini_key") || ""
          : "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customKey) {
        headers["x-gemini-api-key"] = customKey;
      }
      if (activeDeviceId) {
        headers["x-user-device-id"] = activeDeviceId;
      }

      if (!staged && !autoAgentMode) {
        try {
          const intentRes = await fetch("/api/intent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: displayContent }),
          });
          if (intentRes.ok) {
            const intentData = (await intentRes.json()) as {
              intent?: string;
              leadsPayload?: { businessType?: string; location?: string };
            };
            if (intentData.intent === "FIND_LEADS") {
              setActiveStep("🔍 Finding local businesses without a website...");
              const bType = intentData.leadsPayload?.businessType || "Cafe";
              const loc = intentData.leadsPayload?.location || "Jamnagar, Gujarat";
              const leadsRes = await fetch("/api/leads", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessType: bType, location: loc }),
              });
              const leadsJson = (await leadsRes.json()) as {
                success?: boolean;
                leads?: BusinessLead[];
              };
              setActiveStep(null);
              const foundLeads = Array.isArray(leadsJson.leads) ? leadsJson.leads : [];
              const assistantId = (Date.now() + 1).toString();
              const summaryText =
                foundLeads.length > 0
                  ? `Found **${foundLeads.length} ${bType}** leads in **${loc}** ready for a WhatsApp website pitch:`
                  : `No leads found for **${bType}** in **${loc}**.`;
              const assistantMsg: Message = {
                id: assistantId,
                role: "assistant",
                content: summaryText,
                timestamp: new Date(),
              };
              setLeadsByMessageId((prev) => ({ ...prev, [assistantId]: foundLeads }));
              setMessages((prev) => [...prev, assistantMsg]);
              appendMessageToSession(activeConvId, assistantMsg);
              return;
            }
          }
        } catch {
          // fallback to normal chat
        }
      }

      const payloadMessages = [
        ...messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
          imageData: m.imageUrl,
          imageMimeType: m.imageMimeType,
        })),
        {
          role: "user",
          content: displayContent,
          imageData: staged?.dataUrl,
          imageMimeType: staged?.mimeType,
        },
      ];

      const res = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          conversationId: activeConvId,
          userDeviceId: activeDeviceId,
          messages: payloadMessages,
          model: mode,
          stream: true,
          autoAgentMode,
          image: staged
            ? {
                data: staged.dataUrl,
                mimeType: staged.mimeType,
                name: staged.name,
              }
            : undefined,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("text/event-stream") && res.body) {
        const assistantId = (Date.now() + 1).toString();
        const assistantPlaceholder: Message = {
          id: assistantId,
          role: "assistant",
          content: "",
          timestamp: new Date(),
        };

        setActiveStep(null);
        setMessages((prev) => [...prev, assistantPlaceholder]);
        appendMessageToSession(activeConvId, assistantPlaceholder);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedText = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const evt = JSON.parse(jsonStr) as {
                type?: string;
                text?: string;
                message?: string;
                steps?: AutoAgentStep[];
                agentSteps?: AutoAgentStep[];
                images?: string[];
              };
              if (evt.type === "agent_steps" && Array.isArray(evt.steps)) {
                const liveSteps = evt.steps;
                setAgentStepsByMsgId((prev) => ({ ...prev, [assistantId]: liveSteps }));
              } else if (evt.type === "delta" && evt.text) {
                streamedText += evt.text;
                const snapshot = streamedText;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
                );
              } else if (evt.type === "done" && typeof evt.message === "string") {
                streamedText = evt.message || streamedText;
                if (Array.isArray(evt.agentSteps)) {
                  setAgentStepsByMsgId((prev) => ({ ...prev, [assistantId]: evt.agentSteps! }));
                }
                if (Array.isArray(evt.images) && evt.images.length > 0) {
                  setAgentImagesByMsgId((prev) => ({ ...prev, [assistantId]: evt.images! }));
                }
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }

        const finalReply =
          streamedText.trim() || "Response completed with empty output.";
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: finalReply } : m))
        );
        updateMessageInSession(activeConvId, assistantId, finalReply);
        playSuccessChime();

        const latestConv = useAppStore
          .getState()
          .conversations.find((c) => c.id === activeConvId);
        if (latestConv) {
          fetch("/api/conversations", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(activeDeviceId ? { "x-user-device-id": activeDeviceId } : {}),
            },
            body: JSON.stringify({
              conversation: latestConv,
              userDeviceId: activeDeviceId,
            }),
          }).catch(() => {});
        }

        if (autoVoice) {
          speakMessage(assistantId, finalReply);
        }
        return;
      }

      const data = await res.json();
      setActiveStep(null);

      if (data.success && data.data?.message) {
        const assistantId = (Date.now() + 1).toString();
        const replyText = data.data.message;
        const assistantMsg: Message = {
          id: assistantId,
          role: "assistant",
          content: replyText,
          timestamp: new Date(),
        };

        setMessages((prev) => [...prev, assistantMsg]);
        appendMessageToSession(activeConvId, assistantMsg);
        playSuccessChime();

        // Trigger expressive neural voice automatically if Auto-Voice Reply is enabled
        if (autoVoice) {
          speakMessage(assistantId, replyText);
        }
      } else {
        const errMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.error || "System encountered an error executing task.",
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errMsg]);
        appendMessageToSession(activeConvId, errMsg);
      }
    } catch {
      setActiveStep(null);
      const errMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Error reaching AI agent.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errMsg]);
      appendMessageToSession(activeConvId, errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyLiveLink = (url: string, slug: string) => {
    const full = url.startsWith("http") ? url : `${window.location.origin}${url}`;
    navigator.clipboard.writeText(full);
    setCopiedSlug(slug);
    toast.success("Live link copied to clipboard!");
    setTimeout(() => setCopiedSlug(null), 2500);
  };

  const handleBuildDemoSite = async (lead: BusinessLead) => {
    if (buildingDemoId) return;
    setBuildingDemoId(lead.id);
    setDemoErrors((prev) => ({ ...prev, [lead.id]: "" }));
    const toastId = toast.loading(`Building modern demo website for ${lead.name}...`, { id: `chat-demo-${lead.id}` });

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
        }),
      });

      const json = await res.json();
      if (json.success && json.data?.liveUrl) {
        const fullUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}${json.data.liveUrl}`
            : json.data.liveUrl;
        setDemoUrls((prev) => ({ ...prev, [lead.id]: fullUrl }));
        playSuccessChime();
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

  // ─── Clear persistent history ─────────────────────────────────────────────
  const handleClearHistory = async () => {
    if (!userEmail) { toast.error("Sign in to clear history."); return; }
    setClearingHistory(true);
    try {
      await fetch("/api/chat/history", { method: "DELETE" });
      setMessages([]);
      toast.success("Chat history cleared.");
    } catch {
      toast.error("Failed to clear history.");
    } finally {
      setClearingHistory(false);
    }
  };

  // ─── Knowledge Base: upload a file ───────────────────────────────────────
  const handleKbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!userEmail) { toast.error("Sign in to upload documents."); return; }

    const allowed = ["text/plain", "text/markdown", "application/pdf", "text/html"];
    if (!allowed.includes(file.type) && !file.name.match(/\.(txt|md|pdf|html)$/i)) {
      toast.error("Only .txt, .md, .pdf, or .html files are supported.");
      return;
    }

    setKbUploading(true);
    try {
      let content = "";
      if (file.type === "application/pdf") {
        // Simple: read raw bytes and extract ASCII text — good enough for RAG snippets
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        content = Array.from(bytes)
          .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : " "))
          .join("")
          .replace(/\s{3,}/g, "  ")
          .slice(0, 50_000);
      } else {
        content = await file.text();
      }

      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, content }),
      });
      const data = (await res.json()) as { success?: boolean; doc?: KnowledgeDoc; error?: string };
      if (data.success && data.doc) {
        setKbDocs((prev) => [data.doc!, ...prev]);
        toast.success(`"${file.name}" added to Knowledge Base.`);
      } else {
        toast.error(data.error || "Upload failed.");
      }
    } catch {
      toast.error("Failed to process file.");
    } finally {
      setKbUploading(false);
    }
  };

  // ─── Knowledge Base: delete a doc ────────────────────────────────────────
  const handleKbDelete = async (id: string, filename: string) => {
    try {
      await fetch(`/api/knowledge?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setKbDocs((prev) => prev.filter((d) => d.id !== id));
      toast.success(`"${filename}" removed.`);
    } catch {
      toast.error("Failed to remove document.");
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="w-full flex-1 min-h-0 flex flex-col justify-between max-w-3xl mx-auto relative"
    >
      {/* Knowledge Base Hidden File Input */}
      <input
        ref={kbFileRef}
        type="file"
        accept=".txt,.md,.pdf,.html,text/plain,text/markdown,application/pdf"
        onChange={handleKbFileChange}
        className="hidden"
      />

      {/* ─── Chat Header: Clear History + KB toggle + Theme Toggle ─────── */}
      <div className={`flex items-center justify-between gap-2 px-1 py-1.5 mb-1 ${isDark ? "border-b border-purple-500/15" : "border-b border-rose-100"}`}>
        <div className="flex items-center gap-2">
          {(userEmail || kbDocs.length > 0) && (
            <button
              type="button"
              onClick={() => setKbOpen((v) => !v)}
              className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                kbOpen
                  ? isDark
                    ? "bg-purple-600/25 text-purple-300 border border-purple-500/40"
                    : "bg-rose-100 text-rose-700 border border-rose-300"
                  : isDark
                  ? "text-zinc-400 hover:text-zinc-200"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Knowledge Base
              {kbDocs.length > 0 && (
                <span className={`ml-0.5 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${isDark ? "bg-purple-600 text-white" : "bg-rose-600 text-white"}`}>
                  {kbDocs.length}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Return to 3D Feature Hub */}
          <button
            type="button"
            onClick={() => {
              playButtonPop();
              setWelcomeStep(2);
            }}
            className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
              isDark
                ? "bg-white/5 hover:bg-white/10 border-purple-500/30 text-purple-300"
                : "bg-white/80 hover:bg-slate-50 border-slate-200 text-slate-700 shadow-xs"
            }`}
            title="Back to 3D Feature Hub"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>3D Hub</span>
          </button>

          {/* Sleek Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              playButtonPop();
              toggleTheme();
            }}
            className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
              isDark
                ? "bg-white/5 hover:bg-white/10 border-amber-500/30 text-amber-300"
                : "bg-white/80 hover:bg-slate-50 border-slate-200 text-slate-700 shadow-xs"
            }`}
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-600" />
                <span>Dark</span>
              </>
            )}
          </button>

          {/* Clear History */}
          {userEmail && messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              disabled={clearingHistory}
              className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                isDark
                  ? "text-zinc-500 hover:text-rose-400"
                  : "text-zinc-400 hover:text-rose-600"
              }`}
            >
              {clearingHistory ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
              Clear History
            </button>
          )}
        </div>
      </div>

      {/* ─── Knowledge Base Drawer ─────────────────────────────────────── */}
      {kbOpen && (
        <div className={`mb-2 rounded-2xl border p-3 shadow-sm transition-all ${
          isDark
            ? "bg-[#13131f]/90 border-purple-500/25"
            : "bg-white/95 border-slate-200 shadow-slate-100"
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? "text-purple-300" : "text-rose-700"}`}>
              <BookOpen className="w-3.5 h-3.5" />
              Knowledge Base — {kbDocs.length} doc{kbDocs.length !== 1 ? "s" : ""}
            </span>
            <button
              type="button"
              onClick={() => kbFileRef.current?.click()}
              disabled={kbUploading || !userEmail}
              className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                isDark
                  ? "bg-purple-600/25 hover:bg-purple-600/40 text-purple-300 border border-purple-500/40"
                  : "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {kbUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
              {kbUploading ? "Uploading…" : "Upload .txt / .md / .pdf"}
            </button>
          </div>

          {!userEmail && (
            <p className={`text-xs ${isDark ? "text-zinc-500" : "text-zinc-400"}`}>
              Sign in to upload documents to your Knowledge Base.
            </p>
          )}

          {kbLoading && (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-3 h-3 animate-spin" /> Loading docs…
            </div>
          )}

          {!kbLoading && kbDocs.length === 0 && userEmail && (
            <p className={`text-xs ${isDark ? "text-zinc-500" : "text-zinc-400"}`}>
              No documents yet. Upload a .txt, .md, or .pdf to ground Sovereign AI on your content.
            </p>
          )}

          {/* Doc chips */}
          <div className="flex flex-wrap gap-1.5 mt-1">
            {kbDocs.map((doc) => (
              <div
                key={doc.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  isDark
                    ? "bg-purple-950/40 border-purple-500/30 text-purple-200"
                    : "bg-rose-50 border-rose-200 text-rose-700"
                }`}
              >
                <FileText className="w-3 h-3 shrink-0" />
                <span className="max-w-[140px] truncate">{doc.filename}</span>
                <button
                  type="button"
                  onClick={() => handleKbDelete(doc.id, doc.filename)}
                  className="ml-0.5 hover:text-red-500 transition-colors cursor-pointer"
                  title="Remove document"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Drag-and-Drop Overlay */}
      {isDragging && (
        <div
          className={`absolute inset-2 z-40 rounded-3xl border-2 border-dashed backdrop-blur-md flex flex-col items-center justify-center pointer-events-none transition-all ${
            isDark
              ? "bg-purple-950/60 border-purple-400 text-purple-200"
              : "bg-rose-50/85 border-rose-500 text-rose-700"
          }`}
        >
          <ImagePlus className="w-10 h-10 mb-2 animate-bounce" />
          <p className="text-sm font-bold">Drop image to analyze with Vision</p>
        </div>
      )}

      {/* ─── STAGE 1: Full-Screen 600vh Scrollable 4D Space Flight Intro ─────── */}
      {messages.length === 0 && welcomeStep === 1 && (
        <div
          className={`fixed inset-0 z-50 transition-colors duration-300 ${
            isDark
              ? "bg-[#05050a] text-white"
              : "bg-gradient-to-br from-[#fff5f7] via-[#f8fafc] to-[#eef6ff] text-slate-900"
          }`}
        >
          {/* Fixed viewport-locked 3D space canvas (never scrolls off-screen) */}
          <HolographicBrain
            isDarkMode={isDark}
            scrollProgressRef={scrollProgressRef}
            scrollVelocityRef={scrollVelocityRef}
          />

          {/* Top-Right Controls: Light / Dark Mode Toggle + Sticky Launch AI Quick Skip */}
          <div className="fixed top-5 right-5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playButtonPop();
                toggleTheme();
              }}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                isDark
                  ? "bg-white/10 hover:bg-white/15 border-amber-500/30 text-amber-300"
                  : "bg-white/90 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
              }`}
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-blue-600" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playButtonPop();
                setWelcomeStep(2);
              }}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-full border backdrop-blur-md transition-all cursor-pointer hover:scale-[1.03] active:scale-[0.98] ${
                isDark
                  ? "bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/40 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.25)]"
                  : "bg-rose-500/10 hover:bg-rose-500/20 border-rose-400/40 text-rose-700 shadow-sm"
              }`}
            >
              <span>Launch AI</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Transparent 800vh Scroll Container above the fixed 3D canvas */}
          <div
            ref={scrollContainerRef}
            className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden bg-transparent"
          >
            <div className="relative w-full h-[800vh] bg-transparent">
              <div className="sticky top-0 w-full h-screen flex flex-col items-center justify-end pb-14 sm:pb-16 p-6 text-center bg-transparent pointer-events-none">
                {/* Stage 7 (92% -> 100%) Finale Workspace Portal Card */}
                <div
                  ref={finalePortalRef}
                  style={{ opacity: 0, pointerEvents: "none" }}
                  className={`absolute inset-x-0 bottom-14 sm:bottom-16 mx-auto w-[min(92vw,520px)] z-20 p-7 sm:p-8 rounded-3xl backdrop-blur-2xl border transition-colors ${
                    isDark
                      ? "bg-slate-950/45 border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
                      : "bg-white/75 border-slate-200/80 shadow-[0_20px_50px_rgba(37,99,235,0.16)]"
                  }`}
                >
                  <p
                    className={`text-[11px] uppercase tracking-[0.26em] font-semibold mb-2 ${
                      isDark ? "text-cyan-300" : "text-rose-600"
                    }`}
                  >
                    Neural Cosmic Web Synchronized
                  </p>
                  <h2
                    className={`text-2xl sm:text-3xl font-extrabold tracking-tight mb-5 ${
                      isDark ? "text-white" : "text-slate-900"
                    }`}
                  >
                    Sovereign Cognitive Core Ready
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      playButtonPop();
                      setWelcomeStep(2);
                    }}
                    className={`group relative inline-flex items-center justify-center rounded-full p-[1.5px] cursor-pointer transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] ${
                      isDark
                        ? "bg-gradient-to-r from-cyan-400 via-violet-400 to-amber-400 shadow-[0_0_28px_rgba(34,211,238,0.4)]"
                        : "bg-gradient-to-r from-rose-500 via-fuchsia-500 to-indigo-500 shadow-[0_10px_28px_rgba(225,29,72,0.3)]"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full text-sm font-semibold tracking-wide backdrop-blur-xl transition-colors ${
                        isDark
                          ? "bg-slate-950/80 group-hover:bg-slate-900/65 text-white"
                          : "bg-white/90 group-hover:bg-white text-slate-900"
                      }`}
                    >
                      <span>Enter Sovereign Workspace</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </div>

                <div
                  ref={welcomeCardRef}
                  className={`relative z-10 pointer-events-auto p-[1px] rounded-[28px] transition-colors duration-300 ${
                    isDark
                      ? "bg-gradient-to-br from-cyan-400/50 via-white/15 to-amber-400/45 shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
                      : "bg-gradient-to-br from-rose-400/50 via-white/80 to-sky-400/45 shadow-[0_20px_50px_rgba(37,99,235,0.14)]"
                  }`}
                >
                  <div
                    className={`relative overflow-hidden flex flex-col items-center px-8 py-7 rounded-[27px] backdrop-blur-2xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.22)] transition-colors ${
                      isDark ? "bg-slate-950/40" : "bg-white/65"
                    }`}
                  >
                    {/* Soft top inner glass reflection */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/15 to-transparent" />

                    <h1
                      className={`relative text-3xl sm:text-5xl font-extrabold tracking-tight mb-2.5 bg-clip-text text-transparent ${
                        isDark
                          ? "bg-gradient-to-b from-white via-white to-cyan-100"
                          : "bg-gradient-to-b from-slate-900 via-slate-800 to-rose-700"
                      }`}
                    >
                      Welcome to Sovereign AI
                    </h1>
                    <p
                      className={`relative text-xs tracking-widest uppercase font-semibold mb-6 ${
                        isDark ? "text-amber-300/95" : "text-rose-600/90"
                      }`}
                    >
                      Created by Sohib • Autonomous Cognitive Execution Engine
                    </p>

                    <button
                      type="button"
                      onClick={() => setWelcomeStep(2)}
                      className={`group relative inline-flex items-center justify-center rounded-full p-[1.5px] cursor-pointer transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] ${
                        isDark
                          ? "bg-gradient-to-r from-cyan-400 via-indigo-400 to-amber-400 shadow-[0_0_28px_rgba(34,211,238,0.35)] hover:shadow-[0_0_38px_rgba(251,191,36,0.45)]"
                          : "bg-gradient-to-r from-rose-500 via-fuchsia-500 to-indigo-500 shadow-[0_10px_28px_rgba(225,29,72,0.28)] hover:shadow-[0_14px_34px_rgba(225,29,72,0.38)]"
                      }`}
                    >
                      <span
                        className={`relative overflow-hidden inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full text-sm font-semibold tracking-wide backdrop-blur-xl transition-colors ${
                          isDark
                            ? "bg-slate-950/75 group-hover:bg-slate-900/60 text-white"
                            : "bg-white/85 group-hover:bg-white text-slate-900"
                        }`}
                      >
                        <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-[220%] transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]" />
                        <span className="relative">Continue</span>
                        <ArrowRight className="relative w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── STAGE 2: Dedicated Full-Screen Floating 3D Feature Cards Hub ────── */}
      {messages.length === 0 && welcomeStep === 2 && (
        <div
          className={`fixed inset-0 z-50 overflow-y-auto flex flex-col items-center justify-center p-6 text-center animate-fade-in-up transition-colors duration-300 ${
            isDark
              ? "bg-[#05060e] text-white"
              : "bg-gradient-to-br from-[#f8fafc] via-[#fff5f7] to-[#eef6ff] text-slate-900"
          }`}
        >
          {/* Futuristic Spatial Background: Holographic Grid + Ambient Orbs + Floating Particles */}
          <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
            {/* Subtle Holographic Grid */}
            <div
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage: isDark
                  ? "linear-gradient(to right, rgba(34,211,238,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.12) 1px, transparent 1px)"
                  : "linear-gradient(to right, rgba(37,99,235,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.08) 1px, transparent 1px)",
                backgroundSize: "48px 48px",
              }}
            />
            {/* Ambient Radial Glow Orbs */}
            <div
              className={`absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl animate-pulse ${
                isDark ? "bg-cyan-500/20" : "bg-sky-300/35"
              }`}
            />
            <div
              className={`absolute -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl animate-pulse ${
                isDark ? "bg-amber-500/15" : "bg-rose-300/30"
              }`}
            />
            <div
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full blur-3xl ${
                isDark ? "bg-purple-600/10" : "bg-indigo-200/25"
              }`}
            />
            {/* Floating Spatial Particles */}
            {[
              { top: "14%", left: "18%", delay: "0s" },
              { top: "24%", left: "82%", delay: "1.1s" },
              { top: "72%", left: "12%", delay: "0.7s" },
              { top: "78%", left: "86%", delay: "1.6s" },
              { top: "48%", left: "6%", delay: "2.1s" },
              { top: "42%", left: "92%", delay: "0.4s" },
            ].map((pt, idx) => (
              <span
                key={idx}
                style={{
                  top: pt.top,
                  left: pt.left,
                  animation: `floatCard 4.5s ease-in-out ${pt.delay} infinite`,
                }}
                className={`absolute w-2 h-2 rounded-full ${
                  isDark
                    ? idx % 2 === 0
                      ? "bg-cyan-400/60 shadow-[0_0_12px_rgba(34,211,238,0.8)]"
                      : "bg-amber-400/60 shadow-[0_0_12px_rgba(245,158,11,0.8)]"
                    : idx % 2 === 0
                    ? "bg-blue-500/40 shadow-[0_0_10px_rgba(37,99,235,0.45)]"
                    : "bg-rose-500/40 shadow-[0_0_10px_rgba(244,63,94,0.45)]"
                }`}
              />
            ))}
          </div>

          {/* Top-Right Sleek Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              playButtonPop();
              toggleTheme();
            }}
            className={`fixed top-5 right-5 z-20 flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              isDark
                ? "bg-white/10 hover:bg-white/15 border-amber-500/30 text-amber-300"
                : "bg-white/90 hover:bg-white border-slate-200 text-slate-700 shadow-sm"
            }`}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-600" />
                <span>Dark Mode</span>
              </>
            )}
          </button>

          <div className="relative z-10 mb-7 max-w-xl">
            <span
              className={`inline-block text-[11px] font-bold px-3 py-1 rounded-full border mb-3 ${
                isDark
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  : "bg-blue-50 border-blue-200 text-blue-700"
              }`}
            >
              Sovereign AI • Modular Command Hub
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Choose Your Workspace
            </h2>
            <p className={`text-xs sm:text-sm mt-1.5 ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
              Launch AI Chat or jump straight into any autonomous studio module.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full max-w-3xl">
            {[
              {
                title: "AI Chat",
                desc: "Multi-step reasoning, live search & persistent memory",
                icon: MessageSquare,
                accent: isDark ? "text-amber-400" : "text-blue-600",
                glowClass: isDark
                  ? "border-amber-400/35 hover:border-amber-300 shadow-[0_10px_30px_rgba(245,158,11,0.16)] hover:shadow-[0_18px_40px_rgba(245,158,11,0.32)]"
                  : "border-blue-200/90 hover:border-blue-400 shadow-[0_10px_28px_rgba(37,99,235,0.12)] hover:shadow-[0_18px_38px_rgba(37,99,235,0.24)]",
                action: () => {
                  setWelcomeStep(3);
                  setTimeout(() => textareaRef.current?.focus(), 60);
                },
              },
              {
                title: "WhatsApp Bot",
                desc: "Local client finder & 1-click WhatsApp pitch",
                icon: MessageCircle,
                accent: "text-emerald-500",
                glowClass: isDark
                  ? "border-emerald-400/35 hover:border-emerald-300 shadow-[0_10px_30px_rgba(16,185,129,0.16)] hover:shadow-[0_18px_40px_rgba(16,185,129,0.32)]"
                  : "border-emerald-200/90 hover:border-emerald-400 shadow-[0_10px_28px_rgba(16,185,129,0.12)] hover:shadow-[0_18px_38px_rgba(16,185,129,0.24)]",
                action: () => router.push("/whatsapp"),
              },
              {
                title: "Image Studio",
                desc: "Generate high-res AI visuals & brand assets",
                icon: Sparkles,
                accent: isDark ? "text-fuchsia-400" : "text-rose-600",
                glowClass: isDark
                  ? "border-fuchsia-400/35 hover:border-fuchsia-300 shadow-[0_10px_30px_rgba(217,70,239,0.16)] hover:shadow-[0_18px_40px_rgba(217,70,239,0.32)]"
                  : "border-rose-200/90 hover:border-rose-400 shadow-[0_10px_28px_rgba(244,63,94,0.12)] hover:shadow-[0_18px_38px_rgba(244,63,94,0.24)]",
                action: () => router.push("/images"),
              },
              {
                title: "Web Builder",
                desc: "Quick Demo & 3D Pro Studio live websites",
                icon: Globe,
                accent: isDark ? "text-cyan-400" : "text-indigo-600",
                glowClass: isDark
                  ? "border-cyan-400/35 hover:border-cyan-300 shadow-[0_10px_30px_rgba(34,211,238,0.16)] hover:shadow-[0_18px_40px_rgba(34,211,238,0.32)]"
                  : "border-indigo-200/90 hover:border-indigo-400 shadow-[0_10px_28px_rgba(79,70,229,0.12)] hover:shadow-[0_18px_38px_rgba(79,70,229,0.24)]",
                action: () => router.push("/websites"),
              },
              {
                title: "Integrations",
                desc: "Connect Gmail, Calendar & external tools",
                icon: Layers,
                accent: isDark ? "text-purple-400" : "text-amber-600",
                glowClass: isDark
                  ? "border-purple-400/35 hover:border-purple-300 shadow-[0_10px_30px_rgba(168,85,247,0.16)] hover:shadow-[0_18px_40px_rgba(168,85,247,0.32)]"
                  : "border-amber-200/90 hover:border-amber-400 shadow-[0_10px_28px_rgba(245,158,11,0.12)] hover:shadow-[0_18px_38px_rgba(245,158,11,0.24)]",
                action: () => router.push("/integrations"),
              },
              {
                title: "Config & Settings",
                desc: "API keys, voice preferences & founder mode",
                icon: Settings,
                accent: isDark ? "text-sky-400" : "text-slate-700",
                glowClass: isDark
                  ? "border-sky-400/35 hover:border-sky-300 shadow-[0_10px_30px_rgba(56,189,248,0.16)] hover:shadow-[0_18px_40px_rgba(56,189,248,0.32)]"
                  : "border-slate-300/90 hover:border-slate-400 shadow-[0_10px_28px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_38px_rgba(15,23,42,0.16)]",
                action: () => router.push("/settings"),
              },
            ].map((card, idx) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  style={{
                    animation: `floatCard 5.2s ease-in-out ${idx * 0.35}s infinite`,
                  }}
                  onClick={() => {
                    playButtonPop();
                    try {
                      sessionStorage.setItem("sovereign_intro_completed", "true");
                    } catch {
                      // ignore
                    }
                    card.action();
                  }}
                  className={`group text-left p-5 rounded-3xl border backdrop-blur-xl transition-all duration-200 hover:-translate-y-2 active:scale-[0.98] cursor-pointer ${
                    isDark ? "bg-[#111320]/85" : "bg-white/85"
                  } ${card.glowClass}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`p-2.5 rounded-2xl border ${
                        isDark
                          ? "bg-white/5 border-white/10"
                          : "bg-slate-50 border-slate-200/80"
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${card.accent}`} />
                    </div>
                    <ArrowRight className="w-4 h-4 text-zinc-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                  </div>
                  <h3 className="text-sm font-extrabold tracking-tight mb-1">
                    {card.title}
                  </h3>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    {card.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto space-y-4 px-2 py-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center animate-fade-in py-12">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-white text-2xl mb-4 shadow-xl ${
                isDark
                  ? "bg-gradient-to-tr from-purple-600 via-fuchsia-600 to-purple-700 shadow-purple-600/35 border-t border-purple-300/30"
                  : "bg-gradient-to-tr from-rose-600 via-rose-500 to-pink-600 shadow-rose-600/35 border-t border-rose-300/40"
              }`}
            >
              ⚡
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
              Hello! I&apos;m Sovereign AI, created by Sohib.
            </h1>
            <p
              className={`text-sm font-semibold mb-1.5 ${
                isDark ? "text-purple-300" : "text-rose-600"
              }`}
            >
              How can I help you today?
            </p>
            <p className={`text-xs max-w-sm mb-6 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
              Upload screenshots, speak directly via mic, or trigger autonomous workflows below.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg">
              {quickPills.map((pill) => (
                <Interactive3DButton
                  key={pill.label}
                  variant="secondary"
                  glowColor={isDark ? "purple" : "rose"}
                  className="!px-3.5 !py-2 !text-xs !rounded-full"
                  onClick={() => handleSend(pill.prompt)}
                >
                  {pill.label}
                </Interactive3DButton>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const siteMatch = msg.content.match(/\/sites\/([a-zA-Z0-9_-]+)/);
            const siteSlug = siteMatch ? siteMatch[1] : null;
            const siteUrl = siteSlug ? `/sites/${siteSlug}` : null;
            const isSpeakingThis = speakingMsgId === msg.id;
            const isLoadingThisTts = loadingTtsId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 animate-fade-in-up ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-white text-xs shrink-0 shadow-lg mt-0.5 ${
                      isDark
                        ? "bg-gradient-to-tr from-purple-600 to-fuchsia-600 shadow-purple-600/30 border-t border-purple-300/30"
                        : "bg-gradient-to-tr from-rose-600 to-pink-600 shadow-rose-600/30 border-t border-rose-300/40"
                    }`}
                  >
                    S
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed border transition-all duration-200 ${
                    msg.role === "user"
                      ? isDark
                        ? "bg-gradient-to-r from-purple-600 via-purple-500 to-fuchsia-600 text-white border-purple-400/30 rounded-br-xs shadow-[0_4px_18px_rgba(147,51,234,0.32)]"
                        : "bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white border-rose-400/30 rounded-br-xs shadow-[0_4px_18px_rgba(244,63,94,0.32)]"
                      : isDark
                      ? "bg-[#12121b]/85 backdrop-blur-md border-purple-500/20 text-zinc-100 rounded-bl-xs shadow-[0_6px_25px_rgba(0,0,0,0.4)]"
                      : "bg-white/90 backdrop-blur-md border-rose-200/80 text-zinc-900 rounded-bl-xs shadow-[0_6px_25px_rgba(244,63,94,0.08)]"
                  }`}
                >
                  {/* Uploaded Image rendered cleanly inside user chat bubble */}
                  {msg.imageUrl && (
                    <div className="mb-2.5 overflow-hidden rounded-xl border border-white/20 bg-black/20">
                      <img
                        src={msg.imageUrl}
                        alt="Uploaded visual attachment"
                        className="max-h-64 w-auto object-contain rounded-xl"
                      />
                    </div>
                  )}

                  {/* 🤖 Collapsible Agent Execution Plan & Live Steps Card */}
                  {msg.role === "assistant" &&
                    Array.isArray(agentStepsByMsgId[msg.id]) &&
                    agentStepsByMsgId[msg.id].length > 0 && (
                      <div
                        className={`mb-3 rounded-xl border p-2.5 text-xs transition-all ${
                          isDark
                            ? "bg-black/35 border-purple-500/25 text-zinc-200"
                            : "bg-slate-50/90 border-slate-200 text-slate-800 shadow-xs"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedAgentSteps((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="w-full flex items-center justify-between gap-2 font-bold text-[11px] cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <span>🤖 Agent Execution Plan &amp; Live Steps</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                                isDark
                                  ? "bg-purple-500/20 text-purple-300"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {agentStepsByMsgId[msg.id].filter((s) => s.status === "done").length}/
                              {agentStepsByMsgId[msg.id].length}
                            </span>
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {collapsedAgentSteps[msg.id] ? "Show" : "Hide"}
                          </span>
                        </button>

                        {!collapsedAgentSteps[msg.id] && (
                          <div className="mt-2 space-y-1.5">
                            {agentStepsByMsgId[msg.id].map((step) => {
                              const badge =
                                step.status === "done"
                                  ? "✅ Done"
                                  : step.status === "running"
                                  ? `⚡ Running Tool: ${step.tool}`
                                  : step.status === "error"
                                  ? "⚠️ Error"
                                  : "⏳ Planning...";

                              const badgeColor =
                                step.status === "done"
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                  : step.status === "running"
                                  ? "bg-amber-100 text-amber-800 border-amber-300 animate-pulse"
                                  : step.status === "error"
                                  ? "bg-rose-100 text-rose-800 border-rose-300"
                                  : "bg-slate-100 text-slate-600 border-slate-200";

                              return (
                                <div
                                  key={step.id}
                                  className={`flex flex-col gap-0.5 p-2 rounded-lg border text-[11px] ${
                                    isDark
                                      ? "bg-white/5 border-purple-500/15"
                                      : "bg-white border-slate-200/80"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold truncate">
                                      {step.id}. {step.title}
                                    </span>
                                    <span
                                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}
                                    >
                                      {badge}
                                    </span>
                                  </div>
                                  {step.summary && (
                                    <p className="text-[10px] text-zinc-500 line-clamp-2">
                                      {step.summary}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                  <div
                    className={`prose prose-sm max-w-none prose-p:my-1 prose-pre:my-2 ${
                      isDark || msg.role === "user" ? "prose-invert" : ""
                    }`}
                  >
                    <ReactMarkdown
                      components={{
                        a: ({ href, children }) => {
                          const isSiteLink = href && href.startsWith("/sites/");
                          return (
                            <a
                              href={href}
                              target={isSiteLink ? "_blank" : undefined}
                              rel={isSiteLink ? "noopener noreferrer" : undefined}
                              className={`inline-flex items-center gap-1 font-bold underline transition-colors ${
                                isSiteLink
                                  ? isDark
                                    ? "text-purple-300 hover:text-purple-200 bg-purple-500/15 px-2 py-0.5 rounded border border-purple-500/30 no-underline"
                                    : "text-rose-600 hover:text-rose-500 bg-rose-500/15 px-2 py-0.5 rounded border border-rose-400/30 no-underline"
                                  : isDark
                                  ? "text-purple-400 hover:underline"
                                  : "text-rose-600 hover:underline"
                              }`}
                            >
                              {children}
                              {isSiteLink && <ExternalLink className="w-3 h-3 ml-0.5 inline" />}
                            </a>
                          );
                        },
                      }}
                    >
                      {msg.content.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, "")}
                    </ReactMarkdown>
                  </div>

                  {/* 🎨 Auto-Agent Generated Image Previews with Download Button */}
                  {msg.role === "assistant" &&
                    (() => {
                      const inlineDataImgs =
                        msg.content.match(/data:image\/[^;\s)]+;base64,[A-Za-z0-9+/=]+/g) || [];
                      const imgs = Array.from(
                        new Set([...(agentImagesByMsgId[msg.id] || []), ...inlineDataImgs])
                      );
                      if (imgs.length === 0) return null;
                      return (
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {imgs.map((imgSrc, idx) => (
                            <div
                              key={idx}
                              className={`rounded-xl border overflow-hidden shadow-sm ${
                                isDark
                                  ? "bg-black/40 border-purple-500/25"
                                  : "bg-slate-50 border-slate-200"
                              }`}
                            >
                              <img
                                src={imgSrc}
                                alt={`Generated preview ${idx + 1}`}
                                className="w-full max-h-64 object-cover"
                              />
                              <div className="p-2 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-zinc-500">
                                  🎨 Generated Image #{idx + 1}
                                </span>
                                <a
                                  href={imgSrc}
                                  download={`sovereign-ai-image-${idx + 1}.png`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Download</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                  {/* Compact Local Business Lead Cards */}
                  {msg.role === "assistant" &&
                    Array.isArray(leadsByMessageId[msg.id]) &&
                    leadsByMessageId[msg.id].length > 0 && (
                      <div className="mt-3 space-y-2.5">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          🔍 Local Leads Ready
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {leadsByMessageId[msg.id].map((lead) => {
                            const customDemo = demoUrls[lead.id];
                            const sampleUrl =
                              typeof window !== "undefined"
                                ? `${window.location.origin}/websites`
                                : "https://ai-agent-platform-beta-three.vercel.app/websites";

                            let pitch = "";
                            if (customDemo) {
                              pitch = `Hi ${lead.name} team! 👋\n\nI noticed you don't have a modern website yet, so I built a quick live preview for ${lead.name} here:\n${customDemo}\n\nI can make this live with your phone number & photos for just ₹399. Let me know if you'd like any changes!`;
                            } else if (lead.hasWebsite) {
                              pitch = `Hi ${lead.name} team! 👋\n\nI came across your business in ${lead.location} and checked out your website${
                                lead.websiteUrl ? ` (${lead.websiteUrl})` : ""
                              }.\n\nWe specialize in high-converting modern website redesigns with fast mobile loading and direct WhatsApp booking.\n\nTake a look at a live sample: ${sampleUrl}\n\nCould I share a free modern homepage concept for ${lead.name}?`;
                            } else {
                              pitch = `Hi ${lead.name} team! 👋\n\nI noticed ${lead.name} in ${lead.location} has great reviews${
                                lead.rating ? ` (${lead.rating}★)` : ""
                              }, but doesn't have a dedicated website yet.\n\nWe build fast, mobile-ready websites for local ${lead.businessType.toLowerCase()} businesses with WhatsApp integration — ready in 24 hours.\n\nCheck out a live sample: ${sampleUrl}\n\nWould you like a free custom preview for ${lead.name}?`;
                            }

                            const cleanPhone = (lead.phone || "").replace(/[^\d]/g, "");
                            const waUrl = cleanPhone
                              ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(pitch)}`
                              : `https://wa.me/?text=${encodeURIComponent(pitch)}`;

                            return (
                              <div
                                key={lead.id}
                                className={`p-3 rounded-xl border shadow-sm flex flex-col justify-between gap-2 ${
                                  isDark
                                    ? "bg-black/40 border-purple-500/20"
                                    : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="space-y-1">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <span className="text-xs font-bold leading-snug">
                                      {lead.name}
                                    </span>
                                    {lead.hasWebsite ? (
                                      <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                                        <Globe className="w-2.5 h-2.5" />
                                        Website Exists
                                      </span>
                                    ) : (
                                      <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        No Website
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-zinc-500 flex items-start gap-1">
                                    <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-rose-500" />
                                    <span className="line-clamp-2">{lead.address}</span>
                                  </p>
                                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                                    {lead.rating !== null && (
                                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                        {lead.rating}
                                      </span>
                                    )}
                                    {lead.hasWebsite && lead.websiteUrl && (
                                      <a
                                        href={lead.websiteUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 hover:underline flex items-center gap-0.5 truncate max-w-[120px]"
                                        title={lead.websiteUrl}
                                      >
                                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                        <span className="truncate">Existing Site</span>
                                      </a>
                                    )}
                                  </div>

                                  {/* Custom Demo Ready Badge */}
                                  {customDemo && (
                                    <div className="flex items-center justify-between gap-1.5 p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-500/30 mt-1">
                                      <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                                        <Globe className="w-3 h-3" />
                                        Demo Live!
                                      </span>
                                      <a
                                        href={customDemo}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] font-bold text-white bg-purple-600 hover:bg-purple-700 px-2 py-0.5 rounded flex items-center gap-0.5"
                                      >
                                        <span>Open</span>
                                        <ExternalLink className="w-2 h-2" />
                                      </a>
                                    </div>
                                  )}

                                  {demoErrors[lead.id] && (
                                    <div className="text-[10px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-1.5 rounded border border-rose-200 dark:border-rose-500/30 flex items-center justify-between mt-1">
                                      <span className="truncate">⚠️ {demoErrors[lead.id]}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleBuildDemoSite(lead)}
                                        className="underline font-bold ml-1 cursor-pointer shrink-0"
                                      >
                                        Retry
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`flex-1 min-w-[110px] px-2 py-1.5 rounded-lg text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                                      customDemo
                                        ? "bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/50"
                                        : lead.hasWebsite
                                        ? "bg-blue-600 hover:bg-blue-700"
                                        : "bg-emerald-600 hover:bg-emerald-700"
                                    }`}
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>
                                      {customDemo
                                        ? "Pitch with Demo"
                                        : lead.hasWebsite
                                        ? "Pitch Redesign"
                                        : "Pitch on WhatsApp"}
                                    </span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>

                                  <button
                                    type="button"
                                    onClick={() => handleBuildDemoSite(lead)}
                                    disabled={buildingDemoId === lead.id}
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                      customDemo
                                        ? "bg-purple-100 dark:bg-purple-950/60 border-purple-300 dark:border-purple-500/40 text-purple-700 dark:text-purple-300"
                                        : isDark
                                        ? "bg-purple-600/20 hover:bg-purple-600/35 border-purple-500/30 text-purple-200"
                                        : "bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-700"
                                    } disabled:opacity-50`}
                                    title="Generate custom live demo site"
                                  >
                                    {buildingDemoId === lead.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin text-purple-500" />
                                    ) : (
                                      <Zap className="w-3 h-3 text-amber-500" />
                                    )}
                                    <span>
                                      {buildingDemoId === lead.id
                                        ? "Building..."
                                        : customDemo
                                        ? "Rebuild"
                                        : "⚡ Demo"}
                                    </span>
                                  </button>

                                  <a
                                    href={lead.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lead.name + ' ' + lead.address)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                                      isDark
                                        ? "bg-white/5 hover:bg-white/10 border-purple-500/25 text-purple-300"
                                        : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                                    }`}
                                    title="View on Google Maps"
                                  >
                                    <MapPin className="w-3 h-3 text-rose-500" />
                                    <span className="hidden sm:inline">Maps</span>
                                    <ExternalLink className="w-2 h-2 opacity-70" />
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* 3D Glassmorphic Live Website Card */}
                  {siteSlug && siteUrl && msg.role === "assistant" && (
                    <div
                      className={`mt-3 p-3.5 rounded-2xl border backdrop-blur-md flex flex-col gap-2.5 transition-all ${
                        isDark
                          ? "bg-purple-950/30 border-purple-500/30 shadow-[0_4px_20px_rgba(147,51,234,0.15)]"
                          : "bg-rose-50/80 border-rose-200 shadow-[0_4px_20px_rgba(244,63,94,0.08)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex items-center gap-1.5 text-xs font-bold ${
                            isDark ? "text-purple-300" : "text-rose-600"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full animate-pulse ${
                              isDark ? "bg-purple-400" : "bg-rose-500"
                            }`}
                          />
                          Live Website Active
                        </span>
                        <span className="text-[11px] text-zinc-400 font-mono">
                          /sites/{siteSlug}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={siteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`px-3 py-1.5 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 shadow-md transition-all hover:scale-103 ${
                            isDark
                              ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 shadow-purple-600/35"
                              : "bg-gradient-to-r from-rose-600 to-pink-600 shadow-rose-600/35"
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Open Live Site
                          <ExternalLink className="w-3 h-3 ml-0.5" />
                        </a>

                        <button
                          onClick={() => handleCopyLiveLink(siteUrl, siteSlug)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                            isDark
                              ? "bg-white/5 hover:bg-white/10 border-purple-500/25 text-zinc-200"
                              : "bg-white hover:bg-rose-50 border-rose-200 text-zinc-800"
                          }`}
                        >
                          {copiedSlug === siteSlug ? (
                            <>
                              <Check
                                className={`w-3.5 h-3.5 ${
                                  isDark ? "text-purple-400" : "text-rose-600"
                                }`}
                              />
                              <span
                                className={
                                  isDark ? "text-purple-400 font-bold" : "text-rose-600 font-bold"
                                }
                              >
                                Copied!
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-zinc-400" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>

                        <Link
                          href="/websites"
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all ${
                            isDark
                              ? "bg-white/5 hover:bg-white/10 border-purple-500/25 text-zinc-300"
                              : "bg-white hover:bg-rose-50 border-rose-200 text-zinc-700"
                          }`}
                        >
                          <span>Open in Web Studio</span>
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Assistant Action Bar: Neural Listen Button + Gmail/Calendar */}
                  {msg.role === "assistant" && (
                    <div
                      className={`mt-2.5 pt-2.5 border-t flex flex-wrap items-center gap-2 ${
                        isDark ? "border-purple-500/15" : "border-rose-100"
                      }`}
                    >
                      {/* Expressive Neural TTS Listen Button */}
                      <Interactive3DButton
                        variant={isSpeakingThis ? "primary" : "ghost"}
                        glowColor={isDark ? "purple" : "rose"}
                        className="!px-2.5 !py-1 !text-[11px]"
                        onClick={() => speakMessage(msg.id, msg.content)}
                        title={isSpeakingThis ? "Stop voice playback" : "Listen with Neural AI Voice"}
                      >
                        {isLoadingThisTts ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isSpeakingThis ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Volume2
                            className={`w-3 h-3 ${
                              isDark ? "text-purple-400" : "text-rose-600"
                            }`}
                          />
                        )}
                        <span>
                          {isLoadingThisTts
                            ? "Synthesizing..."
                            : isSpeakingThis
                            ? "Stop Voice"
                            : "Listen"}
                        </span>
                      </Interactive3DButton>

                      {!siteSlug && (
                        <>
                          <Interactive3DButton
                            variant="ghost"
                            glowColor={isDark ? "purple" : "rose"}
                            className="!px-2.5 !py-1 !text-[11px]"
                            onClick={async () => {
                              const res = await fetch("/api/actions", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  actionType: "send_email",
                                  payload: {
                                    to: "client@example.com",
                                    subject: "Update",
                                    body: msg.content.slice(0, 100),
                                  },
                                }),
                              });
                              const d = await res.json();
                              alert(`✅ ${d.data.message}`);
                            }}
                          >
                            <Mail
                              className={`w-3 h-3 ${
                                isDark ? "text-purple-400" : "text-rose-600"
                              }`}
                            />
                            Send to Gmail
                          </Interactive3DButton>

                          <Interactive3DButton
                            variant="ghost"
                            glowColor={isDark ? "purple" : "rose"}
                            className="!px-2.5 !py-1 !text-[11px]"
                            onClick={async () => {
                              const res = await fetch("/api/actions", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  actionType: "schedule_event",
                                  payload: {
                                    title: "Strategy Meeting",
                                    date: "Tomorrow",
                                    time: "3 PM",
                                  },
                                }),
                              });
                              const d = await res.json();
                              alert(`📅 ${d.data.message}`);
                            }}
                          >
                            <Calendar
                              className={`w-3 h-3 ${
                                isDark ? "text-fuchsia-400" : "text-pink-600"
                              }`}
                            />
                            Add to Calendar
                          </Interactive3DButton>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Dynamic step notification */}
        {activeStep && (
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono max-w-sm animate-pulse border ${
              isDark
                ? "bg-purple-950/30 text-purple-300 border-purple-500/30"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            <span>{activeStep}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 3D Glassmorphic Bottom Input Area */}
      <div className="pt-2 pb-2 shrink-0 space-y-2">
        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Pulsing Voice Recording Wave Indicator */}
        {isRecording && (
          <div
            className={`px-3.5 py-2 rounded-2xl border backdrop-blur-md flex items-center justify-between text-xs animate-fade-in ${
              isDark
                ? "bg-purple-950/50 border-purple-400/40 text-purple-200 shadow-[0_0_20px_rgba(168,85,247,0.3)]"
                : "bg-rose-50/95 border-rose-400/50 text-rose-700 shadow-[0_0_20px_rgba(244,63,94,0.22)]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1 h-4">
                <span
                  className={`w-1 h-2 rounded-full animate-pulse ${
                    isDark ? "bg-purple-400" : "bg-rose-500"
                  }`}
                />
                <span
                  className={`w-1 h-4 rounded-full animate-bounce ${
                    isDark ? "bg-fuchsia-400" : "bg-pink-500"
                  }`}
                />
                <span
                  className={`w-1 h-3 rounded-full animate-pulse ${
                    isDark ? "bg-purple-300" : "bg-rose-600"
                  }`}
                />
                <span
                  className={`w-1 h-4 rounded-full animate-bounce ${
                    isDark ? "bg-fuchsia-300" : "bg-rose-400"
                  }`}
                />
              </div>
              <span className="font-semibold">Listening... Speak into your microphone</span>
            </div>
            <button
              type="button"
              onClick={toggleVoiceRecording}
              className="text-[11px] font-bold underline cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {/* Sleek Thumbnail Preview Pill above text box before sending */}
        {pendingImage && (
          <div className="flex items-center">
            <div
              className={`inline-flex items-center gap-2.5 p-1.5 pr-2.5 rounded-2xl border backdrop-blur-md shadow-lg animate-fade-in ${
                isDark
                  ? "bg-[#161622]/90 border-purple-500/35 text-zinc-100"
                  : "bg-white/95 border-rose-300 text-zinc-900 shadow-rose-500/10"
              }`}
            >
              <img
                src={pendingImage.dataUrl}
                alt={pendingImage.name}
                className="w-11 h-11 rounded-xl object-cover border border-white/15"
              />
              <div className="flex flex-col max-w-[180px]">
                <span className="text-xs font-semibold truncate">{pendingImage.name}</span>
                <span
                  className={`text-[10px] font-mono flex items-center gap-1 ${
                    isDark ? "text-purple-400" : "text-rose-600"
                  }`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  Vision Ready
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="Remove attached image"
                className={`p-1 rounded-full transition-colors cursor-pointer ${
                  isDark
                    ? "bg-zinc-800 hover:bg-rose-600 text-zinc-300 hover:text-white"
                    : "bg-rose-100 hover:bg-rose-600 text-rose-700 hover:text-white"
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`w-full rounded-2xl p-3 border transition-all shadow-xl backdrop-blur-xl focus-within:ring-2 ${
            isDark
              ? "bg-[#12121b]/90 border-purple-500/25 focus-within:ring-purple-500/40 shadow-black/60"
              : "bg-white/80 border-slate-200/80 focus-within:ring-rose-500/40 shadow-sm"
          }`}
        >
          {/* Left '+' Image Upload Button + Auto-resizing Textarea */}
          <div className="flex items-end gap-2">
            <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={() => fileInputRef.current?.click()}
              title="Upload image or paste screenshot (Ctrl+V)"
              className="!p-2 !rounded-xl shrink-0 mb-0.5"
            >
              <ImagePlus
                className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`}
              />
            </Interactive3DButton>

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                pendingImage
                  ? "Ask anything about this image (or press Enter to analyze)..."
                  : "Ask anything, paste a screenshot (Ctrl+V), or speak via mic..."
              }
              className={`w-full bg-transparent border-none outline-none text-sm resize-none px-1.5 py-1.5 max-h-28 leading-relaxed ${
                isDark
                  ? "text-white placeholder:text-zinc-500"
                  : "text-zinc-900 placeholder:text-zinc-400"
              }`}
              rows={1}
            />
          </div>

          <div
            className={`flex items-center justify-between pt-2.5 mt-1.5 border-t transition-colors ${
              isDark ? "border-purple-500/15" : "border-rose-100"
            }`}
          >
            {/* Minimal Modes */}
            <div className="flex items-center gap-1">
              {(["general", "coder", "websiteBuilder"] as const).map((m) => {
                const isSelected = mode === m;
                const label =
                  m === "general"
                    ? "Assistant"
                    : m === "coder"
                    ? "Coder"
                    : "Web Builder";

                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? isDark
                          ? "bg-purple-600/25 text-purple-300 border border-purple-500/40"
                          : "bg-rose-100 text-rose-700 border border-rose-300"
                        : isDark
                        ? "text-zinc-400 hover:text-zinc-200"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}

              {/* 🤖 Auto-Agent Toggle Pill */}
              <button
                type="button"
                onClick={() => {
                  playButtonPop();
                  setAutoAgentMode((v) => !v);
                }}
                className={`ml-1 text-[11px] px-2.5 py-1 rounded-full font-bold transition-all cursor-pointer border ${
                  autoAgentMode
                    ? isDark
                      ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white border-purple-400 shadow-sm"
                      : "bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-400 shadow-sm"
                    : isDark
                    ? "bg-white/5 border-purple-500/20 text-zinc-400 hover:text-zinc-200"
                    : "bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900"
                }`}
                title="Toggle Multi-Step Autonomous Execution Loop (max 4 steps)"
              >
                🤖 Auto-Agent {autoAgentMode ? "ON" : "OFF"}
              </button>
            </div>

            {/* Right Controls: Mic Voice Input + Send Button */}
            <div className="flex items-center gap-2">
              <Interactive3DButton
                variant={isRecording ? "danger" : "secondary"}
                glowColor={isRecording ? "rose" : isDark ? "purple" : "rose"}
                className={`!p-2.5 !rounded-xl ${isRecording ? "animate-pulse" : ""}`}
                onClick={toggleVoiceRecording}
                title={isRecording ? "Stop voice input" : "Speak via microphone"}
              >
                {isRecording ? (
                  <MicOff className="w-4 h-4 text-white" />
                ) : (
                  <Mic
                    className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`}
                  />
                )}
              </Interactive3DButton>

              <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                className="!p-2.5 !rounded-xl"
                onClick={() => handleSend()}
                disabled={isLoading || (!input.trim() && !pendingImage)}
                title="Send message"
              >
                <ArrowUp className="w-4 h-4 text-white" />
              </Interactive3DButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
