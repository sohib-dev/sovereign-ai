"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Menu,
  X,
  Sun,
  Moon,
  Crown,
  Volume2,
  VolumeX,
  Lock,
  ShieldCheck,
  LogOut,
  Loader2,
  AlertCircle,
  ChevronDown,
  Settings,
} from "lucide-react";
import { Toaster, toast } from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import {
  getOrCreateDeviceId,
  getUserScopeKey,
  loadActiveConversationId,
  loadLocalConversations,
  mergeConversations,
  saveActiveConversationId,
} from "@/lib/deviceId";
import AmbientSoundPlayer from "./AmbientSoundPlayer";
import Sidebar from "./Sidebar";
import Interactive3DButton from "./Interactive3DButton";

function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session, status: authStatus } = useSession();

  const {
    userRole,
    setUserRole,
    themeMode,
    setThemeMode,
    toggleTheme,
    autoVoice,
    setAutoVoice,
    toggleAutoVoice,
    setDeviceId,
    setConversations,
    setCurrentConversation,
    founderModalOpen,
    setFounderModalOpen,
    loginModalOpen,
    setLoginModalOpen,
  } = useAppStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [founderKeyInput, setFounderKeyInput] = useState("");
  const [founderVerifying, setFounderVerifying] = useState(false);
  const [founderError, setFounderError] = useState<string | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState<boolean>(true);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const authErrorParam = searchParams?.get("error");
  const oauthErrorCodeParam = searchParams?.get("oauth_error");
  const oauthErrorDescParam =
    searchParams?.get("oauth_error_description") ||
    searchParams?.get("error_description");

  const isDark = themeMode === "dark";
  const isOwner = userRole === "owner";

  // Hydrate theme & auto-voice preferences on mount + check OAuth config
  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedTheme = localStorage.getItem("sovereign_theme_mode");
    if (savedTheme === "light" || savedTheme === "dark") {
      setThemeMode(savedTheme);
    }
    const savedVoice = localStorage.getItem("sovereign_auto_voice");
    if (savedVoice === "true") {
      setAutoVoice(true);
    }

    fetch("/api/auth/status")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.googleConfigured === "boolean") {
          setGoogleConfigured(d.googleConfigured);
        }
      })
      .catch(() => {});
  }, [setThemeMode, setAutoVoice]);

  // Strictly scope all conversations & Past Sessions to signed-in Google user OR visitor device UUID
  const hydratedScopeRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;

    const rawDeviceId = getOrCreateDeviceId();
    const userIdentity =
      session?.user?.email || (session?.user as { id?: string } | undefined)?.id || null;
    // Wait before switching away from initial guest scope until authStatus settles
    if (authStatus === "loading" && hydratedScopeRef.current !== null) return;

    const scopeKey = getUserScopeKey(
      authStatus === "authenticated" ? userIdentity : null,
      rawDeviceId
    );

    if (hydratedScopeRef.current === scopeKey && authStatus !== "loading") {
      return;
    }

    const previousScope = hydratedScopeRef.current;
    hydratedScopeRef.current = scopeKey;
    setDeviceId(scopeKey);

    let scopedSessions = loadLocalConversations(scopeKey);
    // Preserve any session started briefly while authStatus was still "loading"
    if (
      previousScope &&
      previousScope !== scopeKey &&
      authStatus === "authenticated"
    ) {
      const currentInStore = useAppStore.getState().conversations;
      if (currentInStore.length > 0 && previousScope === rawDeviceId) {
        const guestHadOnlyCurrent = currentInStore.filter(
          (c) => c.messages && c.messages.length > 0 && c.userDeviceId === rawDeviceId
        );
        if (guestHadOnlyCurrent.length > 0 && scopedSessions.length === 0) {
          scopedSessions = guestHadOnlyCurrent;
        }
      }
    }

    setConversations(scopedSessions);

    const activeId = loadActiveConversationId(scopeKey);
    const activeConv =
      (activeId ? scopedSessions.find((c) => c.id === activeId) : undefined) ||
      scopedSessions[0] ||
      null;
    setCurrentConversation(activeConv);

    if (authStatus !== "loading") {
      fetch(`/api/conversations?deviceId=${encodeURIComponent(scopeKey)}`, {
        headers: { "x-user-device-id": scopeKey },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (!res?.success || !Array.isArray(res.data) || res.data.length === 0) {
            return;
          }
          if (hydratedScopeRef.current !== scopeKey) return;
          const currentLocal = loadLocalConversations(scopeKey);
          const merged = mergeConversations(currentLocal, res.data);
          setConversations(merged);

          const latestActiveId = loadActiveConversationId(scopeKey);
          const activeNow = useAppStore.getState().currentConversation;
          if (!activeNow && merged.length > 0) {
            const picked =
              (latestActiveId ? merged.find((c) => c.id === latestActiveId) : undefined) ||
              merged[0];
            setCurrentConversation(picked);
            saveActiveConversationId(scopeKey, picked.id);
          }
        })
        .catch(() => {});
    }
  }, [authStatus, session?.user, setDeviceId, setConversations, setCurrentConversation]);

  // Reset avatar fallback state if Google user image changes
  useEffect(() => {
    setAvatarImgFailed(false);
  }, [session?.user?.image]);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Surface exact Google / NextAuth OAuth error & description instead of hiding it
  useEffect(() => {
    if (!authErrorParam && !oauthErrorCodeParam && !oauthErrorDescParam) return;
    const codeLabel =
      oauthErrorCodeParam && oauthErrorCodeParam !== authErrorParam
        ? `${authErrorParam || "OAuthError"} (${oauthErrorCodeParam})`
        : oauthErrorCodeParam || authErrorParam || "OAuthError";
    const detail = oauthErrorDescParam
      ? `Google OAuth error [${codeLabel}]: ${oauthErrorDescParam}`
      : `Google OAuth error [${codeLabel}]: No error_description was returned by Google.`;
    console.error("[Sovereign Auth UI Error]", {
      error: authErrorParam,
      oauth_error: oauthErrorCodeParam,
      error_description: oauthErrorDescParam,
    });
    toast.error(detail, { duration: 10000 });
  }, [authErrorParam, oauthErrorCodeParam, oauthErrorDescParam]);

  // Show sleek Login modal once per browser session for unauthenticated visitors
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (authStatus === "unauthenticated" && !authErrorParam) {
      const dismissed = sessionStorage.getItem("sovereign_login_dismissed");
      if (!dismissed) {
        setLoginModalOpen(true);
      }
    } else if (authStatus === "authenticated") {
      setLoginModalOpen(false);
    }
  }, [authStatus, authErrorParam, setLoginModalOpen]);

  // Apply theme to html element reliably
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", themeMode);
    if (themeMode === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("sovereign_theme_mode", themeMode);
    }
  }, [themeMode]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  const handleDismissLogin = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("sovereign_login_dismissed", "true");
    }
    setLoginModalOpen(false);
  };

  const handleGoogleSignIn = async () => {
    if (!googleConfigured) {
      toast.error(
        "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured yet on the server.",
        { duration: 5000 }
      );
      return;
    }
    setSigningInGoogle(true);
    try {
      await signIn("google", { callbackUrl: "/" });
    } catch {
      setSigningInGoogle(false);
      toast.error("Failed to launch Google Sign-In.");
    }
  };

  const handleGoogleSignOut = async () => {
    setProfileMenuOpen(false);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("sovereign_login_dismissed");
    }
    await signOut({ callbackUrl: "/" });
  };

  const handleCrownClick = () => {
    if (isOwner) {
      setUserRole("guest");
      toast("Founder Mode Locked (Standard User)", { icon: "🔒" });
    } else {
      setFounderKeyInput("");
      setFounderError(null);
      setFounderModalOpen(true);
    }
  };

  const handleVerifyFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = founderKeyInput.trim();
    if (!key) {
      setFounderError("Please enter the Founder Access Key.");
      return;
    }
    setFounderVerifying(true);
    setFounderError(null);

    try {
      const res = await fetch("/api/auth/verify-founder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = await res.json();

      if (res.ok && data.success && data.verified === true) {
        setUserRole("owner");
        setFounderModalOpen(false);
        setFounderKeyInput("");
        toast.success("Founder Mode Unlocked! 👑");
      } else {
        setUserRole("guest");
        setFounderError(data.error || "Invalid Founder Access Key.");
      }
    } catch {
      setUserRole("guest");
      setFounderError("Server verification failed. Founder Mode remains locked.");
    } finally {
      setFounderVerifying(false);
    }
  };

  return (
    <div
      className={`min-h-screen h-screen flex w-full overflow-hidden transition-colors duration-300 ${
        isDark ? "bg-[#09090b] text-[#f4f4f5]" : "bg-[#fff5f7] text-[#18181b]"
      }`}
    >
      <AmbientSoundPlayer />

      {/* 1. Desktop Left Sidebar (Collapsible, hidden on <=768px) */}
      <div className="hidden min-[769px]:block h-full shrink-0 z-30">
        <Sidebar />
      </div>

      {/* 2. Mobile Drawer Overlay & Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 min-[769px]:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="relative z-50 h-full w-72 max-w-[85vw]"
            >
              <Sidebar isMobileDrawer onCloseMobile={() => setMobileMenuOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. Main Center Workspace Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        <div
          className={`absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-48 pointer-events-none rounded-full blur-[100px] opacity-40 transition-colors duration-500 ${
            isDark ? "bg-purple-600/25" : "bg-rose-500/20"
          }`}
        />

        {/* Top Header Bar */}
        <header
          className={`h-14 px-4 flex items-center justify-between border-b shrink-0 z-20 backdrop-blur-md transition-colors ${
            isDark
              ? "bg-[#09090b]/80 border-purple-500/15"
              : "bg-white/80 border-rose-200/60"
          }`}
        >
          {/* Mobile Hamburger Menu Toggle */}
          <div className="flex items-center gap-2 min-[769px]:hidden">
            <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={() => setMobileMenuOpen(true)}
              className="!p-2 !rounded-xl"
              title="Open Navigation Menu"
            >
              <Menu className="w-4 h-4" />
            </Interactive3DButton>

            <Link href="/" className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-white text-xs ${
                  isDark
                    ? "bg-gradient-to-tr from-purple-600 to-fuchsia-600"
                    : "bg-gradient-to-tr from-rose-600 to-pink-600"
                }`}
              >
                ⚡
              </div>
              <span className="font-extrabold text-xs">
                Sovereign<span className={isDark ? "text-purple-400" : "text-rose-600"}>AI</span>
              </span>
            </Link>
          </div>

          {/* Desktop Status / Location Title */}
          <div className="hidden min-[769px]:flex items-center gap-2 text-xs font-semibold">
            <span
              className={`w-2 h-2 rounded-full animate-pulse ${
                isDark ? "bg-purple-400" : "bg-rose-500"
              }`}
            />
            <span className="text-zinc-400 font-mono text-[11px] uppercase tracking-wider">
              {pathname === "/" || pathname === "/chat"
                ? "Chat & Cognitive Studio"
                : pathname === "/websites"
                ? "Autonomous Web Builder"
                : pathname === "/images"
                ? "Creative Visual Studio"
                : pathname === "/whatsapp"
                ? "WhatsApp Agent Gateway"
                : pathname === "/integrations"
                ? "Integrations & Connectors"
                : "Configuration & Keys"}
            </span>
          </div>

          {/* Right Header Actions: Google Account / Dropdown, Auto-Voice, Theme Toggle & Founder Lock */}
          <div className="flex items-center gap-2">
            {authStatus === "loading" ? (
              <div
                className={`w-8 h-8 rounded-full animate-pulse border ${
                  isDark
                    ? "bg-purple-950/40 border-purple-500/20"
                    : "bg-rose-100 border-rose-200"
                }`}
              />
            ) : authStatus === "authenticated" && session?.user ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  className={`flex items-center gap-2 p-1 sm:pr-2.5 rounded-full border text-xs transition-all cursor-pointer ${
                    isDark
                      ? "bg-purple-950/40 hover:bg-purple-900/50 border-purple-500/35 text-zinc-100"
                      : "bg-white hover:bg-rose-50 border-rose-200 text-zinc-800 shadow-xs"
                  }`}
                  title={session.user.email || "Google Account"}
                >
                  {session.user.image && !avatarImgFailed ? (
                    <img
                      src={session.user.image}
                      alt={session.user.name || "Google User"}
                      onError={() => setAvatarImgFailed(true)}
                      className="w-6 h-6 rounded-full object-cover border border-white/20 shrink-0"
                    />
                  ) : (
                    <span
                      className={`w-6 h-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        isDark ? "bg-purple-600" : "bg-rose-600"
                      }`}
                    >
                      {(session.user.name || session.user.email || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[110px] truncate font-semibold text-[11px]">
                    {session.user.name || session.user.email}
                  </span>
                  <ChevronDown
                    className={`hidden sm:inline w-3 h-3 transition-transform ${
                      profileMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    className={`absolute right-0 mt-2 w-60 rounded-2xl border p-2 shadow-2xl backdrop-blur-xl z-50 animate-fade-in ${
                      isDark
                        ? "bg-[#12121b]/95 border-purple-500/30 text-white shadow-black/60"
                        : "bg-white/95 border-rose-200 text-zinc-900 shadow-rose-500/15"
                    }`}
                  >
                    <div
                      className={`px-3 py-2 border-b mb-1.5 ${
                        isDark ? "border-purple-500/15" : "border-rose-100"
                      }`}
                    >
                      <p className="text-xs font-bold truncate">
                        {session.user.name || "Google User"}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {session.user.email}
                      </p>
                    </div>

                    <Link
                      href="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        isDark
                          ? "text-zinc-200 hover:bg-purple-500/15"
                          : "text-zinc-700 hover:bg-rose-50"
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Account & Settings</span>
                    </Link>

                    <button
                      type="button"
                      onClick={handleGoogleSignOut}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isDark
                          ? "text-rose-400 hover:bg-rose-500/15"
                          : "text-rose-600 hover:bg-rose-50"
                      }`}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Interactive3DButton
                variant="secondary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={() => setLoginModalOpen(true)}
                className="!px-3 !py-1.5 !text-xs !rounded-full"
              >
                <GoogleIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline font-semibold">Sign in</span>
              </Interactive3DButton>
            )}

            <Interactive3DButton
              variant={autoVoice ? "primary" : "secondary"}
              glowColor={isDark ? "purple" : "rose"}
              onClick={() => {
                toggleAutoVoice();
                toast(!autoVoice ? "Auto-Voice Reply ON 🎙️" : "Auto-Voice Reply OFF 🔇", {
                  duration: 1600,
                });
              }}
              title={autoVoice ? "Disable Auto-Voice Reply" : "Enable Auto-Voice Reply"}
              className="!px-3 !py-1.5 !text-xs !rounded-full"
            >
              {autoVoice ? (
                <Volume2 className="w-3.5 h-3.5 text-white animate-pulse" />
              ) : (
                <VolumeX className={`w-3.5 h-3.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`} />
              )}
              <span className="hidden md:inline font-semibold">
                {autoVoice ? "Auto-Voice" : "Voice Off"}
              </span>
            </Interactive3DButton>

            <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={() => {
                toggleTheme();
                toast(isDark ? "Rosé Light Mode ☀️" : "Purple Dark Mode 🌙", {
                  duration: 1500,
                });
              }}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="!p-2 !rounded-full"
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-rose-600" />
              )}
            </Interactive3DButton>

            <Interactive3DButton
              variant={isOwner ? "gold" : "secondary"}
              glowColor={isDark ? "purple" : "rose"}
              onClick={handleCrownClick}
              title={isOwner ? "Founder Mode Unlocked (Click to Lock)" : "Unlock Founder Mode"}
              className="!px-3 !py-1.5 !text-xs !rounded-full"
            >
              {isOwner ? (
                <Crown className="w-3.5 h-3.5 text-white" />
              ) : (
                <Lock className={`w-3.5 h-3.5 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
              )}
              <span className="hidden sm:inline font-bold">
                {isOwner ? "Founder" : "Standard"}
              </span>
            </Interactive3DButton>
          </div>
        </header>

        {/* 4. Scrollable Content Area */}
        <main className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 flex flex-col items-center">
          <div className="w-full max-w-4xl flex-1 min-h-0 flex flex-col">
            {children}
          </div>
        </main>
      </div>

      {/* Sleek Google Sign-In Modal */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={handleDismissLogin}
        >
          <div
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl relative space-y-5 ${
              isDark
                ? "bg-[#12121b]/95 border-purple-500/30 text-white shadow-purple-950/40"
                : "bg-white/95 border-rose-200 text-zinc-900 shadow-rose-500/15"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleDismissLogin}
              aria-label="Close login modal"
              className="absolute right-4 top-4 p-1.5 rounded-full text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center space-y-2 pt-2">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-white text-xl shadow-lg ${
                  isDark
                    ? "bg-gradient-to-tr from-purple-600 to-fuchsia-600 shadow-purple-600/35"
                    : "bg-gradient-to-tr from-rose-600 to-pink-600 shadow-rose-600/35"
                }`}
              >
                ⚡
              </div>
              <h2 className="text-lg font-extrabold tracking-tight">
                Sign in to Sovereign AI
              </h2>
              <p className={`text-xs max-w-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                Sync your private chat sessions and profile strictly to your Google account.
              </p>
            </div>

            {!googleConfigured && (
              <div
                className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
                  isDark
                    ? "bg-amber-950/30 border-amber-500/30 text-amber-200"
                    : "bg-amber-50 border-amber-200 text-amber-800"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                <span>
                  Set <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in your server environment to enable live Google OAuth sign-in.
                </span>
              </div>
            )}

            <div className="space-y-2.5">
              <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={handleGoogleSignIn}
                disabled={signingInGoogle}
                className="w-full !py-3 !text-xs !rounded-2xl"
              >
                {signingInGoogle ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <GoogleIcon className="w-4 h-4 bg-white rounded-full p-0.5" />
                )}
                <span>Continue with Google</span>
              </Interactive3DButton>

              <button
                type="button"
                onClick={handleDismissLogin}
                className={`w-full py-2.5 rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                  isDark
                    ? "border-purple-500/20 text-zinc-400 hover:text-white hover:bg-white/5"
                    : "border-rose-200 text-zinc-600 hover:text-rose-700 hover:bg-rose-50"
                }`}
              >
                Continue as Standard User (Device-Isolated)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Server-Verified Founder Mode Unlock Modal */}
      {founderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setFounderModalOpen(false)}
        >
          <form
            onSubmit={handleVerifyFounder}
            className={`w-full max-w-sm rounded-3xl border p-6 shadow-2xl relative space-y-4 ${
              isDark
                ? "bg-[#12121b]/95 border-purple-500/30 text-white"
                : "bg-white/95 border-rose-200 text-zinc-900"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFounderModalOpen(false)}
              aria-label="Close founder prompt"
              className="absolute right-4 top-4 p-1.5 rounded-full text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl border ${
                  isDark
                    ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                    : "bg-rose-50 border-rose-200 text-rose-600"
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Founder Verification</h3>
                <p className="text-[11px] text-zinc-400">
                  Verified strictly against server FOUNDER_ACCESS_KEY
                </p>
              </div>
            </div>

            {founderError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
                {founderError}
              </div>
            )}

            <input
              type="password"
              autoFocus
              value={founderKeyInput}
              onChange={(e) => setFounderKeyInput(e.target.value)}
              placeholder="Enter Founder Access Key..."
              className={`w-full border rounded-xl px-4 py-2.5 text-xs outline-none font-mono ${
                isDark
                  ? "bg-black/60 border-purple-500/25 text-white focus:border-purple-500"
                  : "bg-rose-50/50 border-rose-200 text-zinc-900 focus:border-rose-500"
              }`}
            />

            <div className="flex justify-end gap-2 pt-1">
              <Interactive3DButton
                variant="ghost"
                onClick={() => setFounderModalOpen(false)}
                className="!text-xs"
              >
                Cancel
              </Interactive3DButton>
              <Interactive3DButton
                type="submit"
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                disabled={founderVerifying || !founderKeyInput.trim()}
                className="!text-xs"
              >
                {founderVerifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Crown className="w-3.5 h-3.5" />
                )}
                <span>{founderVerifying ? "Verifying..." : "Unlock Founder"}</span>
              </Interactive3DButton>
            </div>
          </form>
        </div>
      )}

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: isDark ? "rgba(18, 18, 24, 0.95)" : "rgba(255, 255, 255, 0.95)",
            color: isDark ? "#f4f4f5" : "#18181b",
            border: isDark
              ? "1px solid rgba(168, 85, 247, 0.25)"
              : "1px solid rgba(244, 63, 94, 0.25)",
            boxShadow: isDark
              ? "0 10px 30px rgba(0, 0, 0, 0.5)"
              : "0 10px 30px rgba(244, 63, 94, 0.12)",
            backdropFilter: "blur(12px)",
            fontSize: "12px",
            fontWeight: "500",
          },
        }}
      />
    </div>
  );
}
