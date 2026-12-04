"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  Sparkles,
  Layers,
  Settings,
  Globe,
  Phone,
  ChevronLeft,
  ChevronRight,
  History,
  Trash2,
  Crown,
  Lock,
  Sun,
  Moon,
  Music,
  Plus,
  X,
  LogOut,
  LogIn,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import Interactive3DButton, { triggerParticleBurst } from "./Interactive3DButton";
import toast from "react-hot-toast";
import { isSoundEnabled, setSoundEnabled, playButtonPop } from "@/lib/soundEffects";

export const navTabs: Array<{
  label: string;
  href: string;
  icon: typeof MessageSquare;
  external?: boolean;
}> = [
  { label: "Chat", href: "/chat", icon: MessageSquare },
  { label: "WhatsApp Bot", href: "/whatsapp", icon: Phone },
  { label: "Studio", href: "/images", icon: Sparkles },
  {
    label: "Web Builder",
    href: process.env.NEXT_PUBLIC_WEB_BUILDER_URL || "#",
    icon: Globe,
    external: true,
  },
  { label: "Integrations", href: "/integrations", icon: Layers },
  { label: "Config", href: "/settings", icon: Settings },
];

interface SidebarProps {
  isMobileDrawer?: boolean;
  onCloseMobile?: () => void;
}

export default function Sidebar({ isMobileDrawer = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();

  const {
    deviceId,
    sidebarOpen,
    toggleSidebar,
    themeMode,
    toggleTheme,
    userRole,
    setUserRole,
    setFounderModalOpen,
    setLoginModalOpen,
    bgmPlaying,
    toggleBgm,
    conversations,
    deleteConversation,
    currentConversation,
    setCurrentConversation,
    addConversation,
  } = useAppStore();

  const isDark = themeMode === "dark";
  const isOwner = userRole === "owner";
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [soundOn, setSoundOn] = useState(true);

  React.useEffect(() => {
    setSoundOn(isSoundEnabled());
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playButtonPop();
    toast(next ? "UI Sound Effects Enabled 🔔" : "UI Sound Effects Muted 🔕", {
      duration: 1500,
    });
  };

  const isExpanded = isMobileDrawer ? true : sidebarOpen;

  const handleNewChat = () => {
    const newConv = {
      id: "sess-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      userDeviceId: deviceId,
      title: "New conversation",
      messages: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    addConversation(newConv);
    setCurrentConversation(newConv);
    if (pathname !== "/" && pathname !== "/chat") {
      router.push("/chat");
    }
    if (onCloseMobile) onCloseMobile();
  };

  const handleFounderClick = () => {
    if (isOwner) {
      setUserRole("guest");
      toast("Founder Mode Locked (Standard User)", { icon: "🔒" });
    } else {
      setFounderModalOpen(true);
      if (onCloseMobile) onCloseMobile();
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    triggerParticleBurst(e.clientX, e.clientY, isDark ? "purple" : "rose", isDark);
    deleteConversation(id);
    toast.success("Session deleted");
    if (deviceId) {
      try {
        await fetch(
          `/api/conversations?id=${encodeURIComponent(id)}&deviceId=${encodeURIComponent(deviceId)}`,
          {
            method: "DELETE",
            headers: { "x-user-device-id": deviceId },
          }
        );
      } catch {
        // local storage already removed
      }
    }
  };

  return (
    <aside
      className={`h-full flex flex-col justify-between transition-all duration-300 ease-in-out shrink-0 relative select-none backdrop-blur-xl ${
        isExpanded ? "w-64" : "w-20"
      } ${
        isDark
          ? "bg-[#09090b]/90 border-r border-purple-500/15 text-zinc-100 shadow-[4px_0_30px_rgba(0,0,0,0.5)]"
          : "bg-white/90 border-r border-rose-200/60 text-zinc-800 shadow-[4px_0_25px_rgba(244,63,94,0.06)]"
      }`}
    >
      {/* 1. Header: Brand Logo & Collapse Toggle */}
      <div
        className={`flex items-center justify-between px-4 h-16 border-b transition-colors ${
          isDark ? "border-purple-500/15" : "border-rose-100"
        }`}
      >
        <Link
          href="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 overflow-hidden group"
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-white shrink-0 shadow-lg transition-transform group-hover:scale-105 ${
              isDark
                ? "bg-gradient-to-tr from-purple-600 to-fuchsia-600 shadow-purple-600/35 border-t border-purple-400/40"
                : "bg-gradient-to-tr from-rose-600 to-pink-600 shadow-rose-600/35 border-t border-rose-400/40"
            }`}
          >
            ⚡
          </div>
          {isExpanded && (
            <div className="flex flex-col truncate">
              <span className="font-extrabold text-sm tracking-tight flex items-center gap-1">
                <span className={isDark ? "text-white" : "text-zinc-900"}>Sovereign</span>
                <span className={isDark ? "text-purple-400" : "text-rose-600"}>AI</span>
              </span>
              <span className="text-[10px] text-zinc-400 font-mono tracking-wider">
                COGNITIVE ENGINE
              </span>
            </div>
          )}
        </Link>

        {isMobileDrawer ? (
          <Interactive3DButton variant="ghost" onClick={onCloseMobile} className="!p-1.5">
            <X className="w-4 h-4" />
          </Interactive3DButton>
        ) : (
          <Interactive3DButton
            variant="ghost"
            onClick={toggleSidebar}
            className="!p-1.5"
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {sidebarOpen ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </Interactive3DButton>
        )}
      </div>

      {/* 2. Middle Content: New Chat + Main Navigation Tabs + Private History */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        <Interactive3DButton
          variant="primary"
          glowColor={isDark ? "purple" : "rose"}
          onClick={handleNewChat}
          className={`w-full !py-2.5 ${!isExpanded ? "!px-0 !justify-center" : "!px-3.5"}`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          {isExpanded && <span className="font-bold text-xs">New Chat Session</span>}
        </Interactive3DButton>

        <nav className="space-y-1.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              pathname === tab.href ||
              (tab.href === "/chat" && (pathname === "/" || pathname === "/chat"));

            const content = (
              <motion.div
                whileHover={{ scale: 1.02, translateX: isExpanded ? 3 : 0 }}
                whileTap={{ scale: 0.97 }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? isDark
                      ? "bg-gradient-to-r from-purple-600 via-purple-500 to-fuchsia-600 text-white font-bold shadow-[0_4px_16px_rgba(147,51,234,0.38)] border-t border-purple-300/40"
                      : "bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white font-bold shadow-[0_4px_16px_rgba(244,63,94,0.38)] border-t border-rose-300/40"
                    : isDark
                    ? "text-zinc-400 hover:text-white hover:bg-purple-950/20 hover:border-purple-500/20 border border-transparent"
                    : "text-zinc-600 hover:text-rose-600 hover:bg-rose-50/80 hover:border-rose-200 border border-transparent"
                } ${!isExpanded ? "justify-center px-0" : ""}`}
                title={!isExpanded ? tab.label : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {isExpanded && <span className="truncate">{tab.label}</span>}
              </motion.div>
            );

            if (tab.external) {
              return (
                <a
                  key={tab.label}
                  href={tab.href}
                  onClick={() => {
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className="block"
                >
                  {content}
                </a>
              );
            }

            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => {
                  if (onCloseMobile) onCloseMobile();
                }}
                className="block"
              >
                {content}
              </Link>
            );
          })}
          {isOwner && (
            <Link
              href="/upgrade"
              onClick={() => {
                if (onCloseMobile) onCloseMobile();
              }}
              className="block"
            >
              <motion.div
                whileHover={{ scale: 1.02, translateX: isExpanded ? 3 : 0 }}
                whileTap={{ scale: 0.97 }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  pathname === "/upgrade"
                    ? isDark
                      ? "bg-gradient-to-r from-purple-600 via-purple-500 to-fuchsia-600 text-white font-bold shadow-[0_4px_16px_rgba(147,51,234,0.38)] border-t border-purple-300/40"
                      : "bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white font-bold shadow-[0_4px_16px_rgba(244,63,94,0.38)] border-t border-rose-300/40"
                    : isDark
                    ? "text-amber-300 hover:text-white hover:bg-purple-950/20 border border-transparent"
                    : "text-rose-700 hover:bg-rose-50/80 border border-transparent"
                } ${!isExpanded ? "justify-center px-0" : ""}`}
                title={!isExpanded ? "Self-Upgrade" : undefined}
              >
                <Crown className="w-4 h-4 shrink-0" />
                {isExpanded && <span className="truncate">🧬 Self-Upgrade</span>}
              </motion.div>
            </Link>
          )}
        </nav>

        {/* User-Isolated Past Sessions */}
        {isExpanded && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setHistoryExpanded(!historyExpanded)}
              className={`w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-bold tracking-wider uppercase transition-colors rounded-lg cursor-pointer ${
                isDark
                  ? "text-purple-400 hover:bg-purple-950/20"
                  : "text-rose-600 hover:bg-rose-50"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Past Sessions ({conversations.length})
              </span>
              <span className="text-[10px] font-mono">{historyExpanded ? "▲" : "▼"}</span>
            </button>

            <AnimatePresence>
              {historyExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="space-y-1.5 mt-2 max-h-60 overflow-y-auto pr-1"
                >
                  {conversations.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 text-center py-2">
                      No private chats yet
                    </p>
                  ) : (
                    conversations.map((conv) => (
                      <div
                        key={conv.id}
                        onClick={() => {
                          setCurrentConversation(conv);
                          if (pathname !== "/" && pathname !== "/chat") {
                            router.push("/chat");
                          }
                          if (onCloseMobile) onCloseMobile();
                        }}
                        className={`p-2 rounded-xl text-xs cursor-pointer flex items-center justify-between group transition-all border ${
                          currentConversation?.id === conv.id
                            ? isDark
                              ? "bg-purple-950/40 border-purple-500/40 text-purple-300 font-semibold"
                              : "bg-rose-100/60 border-rose-300 text-rose-700 font-semibold"
                            : isDark
                            ? "bg-white/5 border-white/5 text-zinc-300 hover:bg-white/10"
                            : "bg-white border-rose-100 text-zinc-700 hover:bg-rose-50"
                        }`}
                      >
                        <span className="truncate flex-1 pr-1 text-[11px]">
                          {conv.title || "Chat session"}
                        </span>
                        <button
                          type="button"
                          aria-label="Delete session"
                          onClick={(e) => handleDeleteSession(e, conv.id)}
                          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 hover:text-rose-500 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* 3. Footer: User Profile (Google Auth), Theme Toggle, Sound BGM, Founder Lock */}
      <div
        className={`p-3 border-t space-y-2 transition-colors ${
          isDark ? "border-purple-500/15" : "border-rose-100"
        }`}
      >
        {/* Google Auth Profile Card */}
        {session?.user ? (
          <div
            className={`p-2 rounded-xl border flex items-center gap-2.5 ${
              isDark
                ? "bg-purple-950/25 border-purple-500/25"
                : "bg-rose-50/70 border-rose-200"
            } ${!isExpanded ? "justify-center" : "justify-between"}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {session.user.image ? (
                <img
                  src={session.user.image}
                  alt={session.user.name || "Google User"}
                  className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/20"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-purple-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(session.user.name || session.user.email || "U").charAt(0).toUpperCase()}
                </div>
              )}
              {isExpanded && (
                <div className="min-w-0">
                  <p className="text-[11px] font-bold truncate">
                    {session.user.name || "Google User"}
                  </p>
                  <p className="text-[10px] text-zinc-400 truncate">
                    {session.user.email}
                  </p>
                </div>
              )}
            </div>
            {isExpanded && (
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                title="Sign out"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => {
              setLoginModalOpen(true);
              if (onCloseMobile) onCloseMobile();
            }}
            title="Sign in with Google"
            className={`w-full !py-2 !rounded-xl ${!isExpanded ? "!px-0 !justify-center" : "!px-3"}`}
          >
            <LogIn className={`w-3.5 h-3.5 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
            {isExpanded && <span className="text-[11px] font-bold">Sign in with Google</span>}
          </Interactive3DButton>
        )}

        {/* Quick controls row */}
        <div className={`flex items-center gap-1.5 ${!isExpanded ? "flex-col" : "justify-between"}`}>
          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={() => {
              toggleTheme();
              toast(isDark ? "Rosé Light Mode ☀️" : "Purple Dark Mode 🌙", {
                duration: 1500,
              });
            }}
            title={isDark ? "Switch to Light Mode (Rosé Aura)" : "Switch to Dark Mode (Purple Aura)"}
            className={`!p-2 ${!isExpanded ? "!w-10 !h-10 !rounded-xl" : "!flex-1 !rounded-xl"}`}
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-rose-600" />
            )}
            {isExpanded && (
              <span className="text-[11px] font-semibold">
                {isDark ? "Light Mode" : "Dark Mode"}
              </span>
            )}
          </Interactive3DButton>

          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={toggleBgm}
            title={bgmPlaying ? "Mute Lo-Fi Audio" : "Play Lo-Fi Audio"}
            className="!p-2 !w-10 !h-10 !rounded-xl shrink-0"
          >
            <Music
              className={`w-4 h-4 ${
                bgmPlaying
                  ? isDark
                    ? "text-purple-400 animate-spin"
                    : "text-rose-600 animate-spin"
                  : "text-zinc-400"
              }`}
            />
          </Interactive3DButton>

          <Interactive3DButton
            variant="secondary"
            glowColor={isDark ? "purple" : "rose"}
            onClick={toggleSound}
            title={soundOn ? "Mute UI Sound Effects" : "Enable UI Sound Effects"}
            className="!p-2 !w-10 !h-10 !rounded-xl shrink-0"
          >
            {soundOn ? (
              <Volume2
                className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`}
              />
            ) : (
              <VolumeX className="w-4 h-4 text-zinc-400" />
            )}
          </Interactive3DButton>
        </div>

        {/* Founder Mode Button (Locked by default) */}
        <Interactive3DButton
          variant={isOwner ? "gold" : "secondary"}
          glowColor={isDark ? "purple" : "rose"}
          onClick={handleFounderClick}
          title={isOwner ? "Founder Mode Unlocked (Click to Lock)" : "Unlock Founder Mode"}
          className={`w-full !py-2 ${!isExpanded ? "!px-0 !justify-center" : "!px-3"}`}
        >
          {isOwner ? (
            <Crown className="w-4 h-4 shrink-0 text-white" />
          ) : (
            <Lock
              className={`w-4 h-4 shrink-0 ${isDark ? "text-purple-400" : "text-rose-600"}`}
            />
          )}
          {isExpanded && (
            <span className="truncate text-[11px] font-bold">
              {isOwner ? "Founder Mode" : "Standard User"}
            </span>
          )}
        </Interactive3DButton>
      </div>
    </aside>
  );
}
