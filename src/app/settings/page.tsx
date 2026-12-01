"use client";

import React, { useState, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import {
  User,
  Key,
  Sliders,
  Save,
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import Interactive3DButton from "@/components/Interactive3DButton";

export default function SettingsPage() {
  const { data: session } = useSession();
  const { themeMode, setLoginModalOpen } = useAppStore();
  const isDark = themeMode === "dark";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [vercelToken, setVercelToken] = useState("");
  const [showVercelToken, setShowVercelToken] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedName = localStorage.getItem("sovereign_profile_name");
      const savedEmail = localStorage.getItem("sovereign_profile_email");
      const savedKey = localStorage.getItem("sovereign_custom_gemini_key");
      const savedVercel = localStorage.getItem("sovereign_custom_vercel_token");

      if (savedName) setName(savedName);
      if (savedEmail) setEmail(savedEmail);
      if (savedKey) setApiKey(savedKey);
      if (savedVercel) setVercelToken(savedVercel);
    }
  }, []);

  const handleSaveProfile = () => {
    if (typeof window !== "undefined") {
      if (name.trim()) {
        localStorage.setItem("sovereign_profile_name", name.trim());
      } else {
        localStorage.removeItem("sovereign_profile_name");
      }
      if (email.trim()) {
        localStorage.setItem("sovereign_profile_email", email.trim());
      } else {
        localStorage.removeItem("sovereign_profile_email");
      }
    }
    toast.success("Local display preferences saved!");
  };

  const handleSaveApiKey = () => {
    if (typeof window !== "undefined") {
      if (apiKey.trim()) {
        localStorage.setItem("sovereign_custom_gemini_key", apiKey.trim());
      } else {
        localStorage.removeItem("sovereign_custom_gemini_key");
      }
    }
    toast.success("Gemini API key saved locally!");
  };

  const handleSaveVercelToken = () => {
    if (typeof window !== "undefined") {
      if (vercelToken.trim()) {
        localStorage.setItem("sovereign_custom_vercel_token", vercelToken.trim());
      } else {
        localStorage.removeItem("sovereign_custom_vercel_token");
      }
    }
    toast.success("Vercel deployment token saved!");
  };

  return (
    <div className="w-full flex-1 flex flex-col space-y-6 animate-fade-in pb-12">
      {/* Header Info */}
      <div
        className={`p-6 rounded-3xl border shadow-xl backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/85 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-3 rounded-2xl border ${
              isDark
                ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                : "bg-rose-100/60 border-rose-200 text-rose-600"
            }`}
          >
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold">System Configuration & Account</h2>
            <p className="text-xs text-zinc-400">
              Manage your Google account, API keys, and cloud deployment tokens
            </p>
          </div>
        </div>
      </div>

      {/* Connected Google Account / Profile Card */}
      <div
        className={`p-6 rounded-3xl border shadow-xl backdrop-blur-md space-y-4 transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/85 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-purple-500/15 dark:border-purple-500/15">
          <div className="flex items-center gap-2">
            <User className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
            <h3 className="text-sm font-bold">User Account</h3>
          </div>
          {session?.user && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                isDark
                  ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                  : "bg-rose-500/15 text-rose-700 border-rose-400/30"
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              Google Verified
            </span>
          )}
        </div>

        {session?.user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {session.user.image ? (
                <img
                  src={session.user.image}
                  alt={session.user.name || "Google Profile"}
                  className="w-12 h-12 rounded-2xl object-cover border border-white/20 shadow-md"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white font-bold flex items-center justify-center text-lg">
                  {(session.user.name || session.user.email || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-sm font-bold">{session.user.name || "Google User"}</p>
                <p className="text-xs text-zinc-400">{session.user.email}</p>
              </div>
            </div>

            <Interactive3DButton
              variant="danger"
              glowColor="rose"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="!px-4 !py-2 !text-xs self-start sm:self-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </Interactive3DButton>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-zinc-400">
                You are currently browsing in device-isolated Standard User mode. Sign in with Google to tie your sessions to your Google profile.
              </p>
              <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={() => setLoginModalOpen(true)}
                className="!px-4 !py-2 !text-xs shrink-0"
              >
                <span>Continue with Google</span>
              </Interactive3DButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Display Name (Optional Local)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs outline-none ${
                    isDark
                      ? "bg-black/60 border-purple-500/25 text-white placeholder:text-zinc-500 focus:border-purple-500"
                      : "bg-rose-50/50 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Notification Email (Optional Local)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-xs outline-none ${
                    isDark
                      ? "bg-black/60 border-purple-500/25 text-white placeholder:text-zinc-500 focus:border-purple-500"
                      : "bg-rose-50/50 border-rose-200 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500"
                  }`}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Interactive3DButton
                variant="secondary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={handleSaveProfile}
                className="!px-4 !py-2 !text-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Local Preferences</span>
              </Interactive3DButton>
            </div>
          </div>
        )}
      </div>

      {/* API Keys Card */}
      <div
        className={`p-6 rounded-3xl border shadow-xl backdrop-blur-md space-y-5 transition-colors ${
          isDark
            ? "bg-[#12121b]/80 border-purple-500/20 text-white"
            : "bg-white/85 border-rose-200/80 text-zinc-900"
        }`}
      >
        <div className="flex items-center gap-2 pb-3 border-b border-purple-500/15 dark:border-purple-500/15">
          <Key className={`w-4 h-4 ${isDark ? "text-purple-400" : "text-rose-600"}`} />
          <h3 className="text-sm font-bold">Neural Models & Cloud Tokens</h3>
        </div>

        {/* Gemini API Key */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold">Google Gemini API Key (BYOK)</label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className={`text-[11px] font-semibold underline flex items-center gap-1 ${
                isDark ? "text-purple-400 hover:text-purple-300" : "text-rose-600 hover:text-rose-500"
              }`}
            >
              Get Free Key <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showApiKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AQ... or AIza... (Uses server .env if empty)"
                className={`w-full border rounded-xl px-3.5 py-2.5 text-xs outline-none font-mono ${
                  isDark
                    ? "bg-black/60 border-purple-500/25 text-white focus:border-purple-500"
                    : "bg-rose-50/50 border-rose-200 text-zinc-900 focus:border-rose-500"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-2.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={handleSaveApiKey}
              className="!px-3.5 !py-2.5 !text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </Interactive3DButton>
          </div>
        </div>

        {/* Vercel Deployments Token */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold">Vercel Deployment Token</label>
            <a
              href="https://vercel.com/account/tokens"
              target="_blank"
              rel="noreferrer"
              className={`text-[11px] font-semibold underline flex items-center gap-1 ${
                isDark ? "text-purple-400 hover:text-purple-300" : "text-rose-600 hover:text-rose-500"
              }`}
            >
              Generate Token <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showVercelToken ? "text" : "password"}
                value={vercelToken}
                onChange={(e) => setVercelToken(e.target.value)}
                placeholder="vcp_... (Used for 1-click global edge hosting)"
                className={`w-full border rounded-xl px-3.5 py-2.5 text-xs outline-none font-mono ${
                  isDark
                    ? "bg-black/60 border-purple-500/25 text-white focus:border-purple-500"
                    : "bg-rose-50/50 border-rose-200 text-zinc-900 focus:border-rose-500"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowVercelToken(!showVercelToken)}
                className="absolute right-3 top-2.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                {showVercelToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <Interactive3DButton
              variant="secondary"
              glowColor={isDark ? "purple" : "rose"}
              onClick={handleSaveVercelToken}
              className="!px-3.5 !py-2.5 !text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </Interactive3DButton>
          </div>
        </div>
      </div>
    </div>
  );
}
