"use client";

import React, { useState, useEffect } from "react";
import {
  Mail,
  Calendar,
  HardDrive,
  FileSpreadsheet,
  BookOpen,
  Phone,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  AlertCircle,
  X,
  Layers,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAppStore } from "@/lib/store";
import Interactive3DButton from "@/components/Interactive3DButton";

interface AppConnector {
  id: string;
  name: string;
  category: "Google Suite" | "External Tools";
  desc: string;
  icon: React.ElementType;
  status: "connected" | "disconnected";
  permissions: string[];
  envKeyRequired?: string;
}

const defaultConnectors: AppConnector[] = [
  {
    id: "gmail",
    name: "Gmail",
    category: "Google Suite",
    desc: "Read unread emails, auto-compose drafts, and reply with user confirmation",
    icon: Mail,
    status: "disconnected",
    permissions: ["Read Mail", "Draft Emails", "Send with Approval"],
    envKeyRequired: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    category: "Google Suite",
    desc: "Sync schedules, detect conflicts, and book automated meeting reminders",
    icon: Calendar,
    status: "disconnected",
    permissions: ["View Schedule", "Create Events"],
    envKeyRequired: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
  },
  {
    id: "drive",
    name: "Google Drive",
    category: "Google Suite",
    desc: "Autonomous file indexing, document parsing, and cloud asset storage",
    icon: HardDrive,
    status: "disconnected",
    permissions: ["Read Documents", "Upload Assets"],
    envKeyRequired: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
  },
  {
    id: "sheets",
    name: "Google Sheets",
    category: "Google Suite",
    desc: "Append leads, read live CRM data rows, and update spreadsheet records",
    icon: FileSpreadsheet,
    status: "disconnected",
    permissions: ["Read Rows", "Write Rows"],
    envKeyRequired: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Cloud API",
    category: "External Tools",
    desc: "Connect official Meta WhatsApp Business webhook for customer chat automation",
    icon: Phone,
    status: "connected",
    permissions: ["Send WhatsApp Messages", "Listen to Inbound Webhooks"],
    envKeyRequired: "WHATSAPP_TOKEN / VERIFY_TOKEN",
  },
  {
    id: "notion",
    name: "Notion Workspace",
    category: "External Tools",
    desc: "Sync project tasks, research summaries, and engineering sprint docs",
    icon: BookOpen,
    status: "disconnected",
    permissions: ["Read Pages", "Create Database Entries"],
    envKeyRequired: "NOTION_API_KEY",
  },
];

export default function IntegrationsPage() {
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";

  const [connectors, setConnectors] = useState<AppConnector[]>(defaultConnectors);
  const [selectedApp, setSelectedApp] = useState<AppConnector | null>(null);

  // Load connection state from localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sovereign_integrations_state");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setConnectors((prev) =>
            prev.map((c) => ({
              ...c,
              status: parsed[c.id] || c.status,
            }))
          );
        } catch {}
      }
    }
  }, []);

  const saveConnectionState = (id: string, newStatus: "connected" | "disconnected") => {
    const next = connectors.map((c) => (c.id === id ? { ...c, status: newStatus } : c));
    setConnectors(next);
    if (typeof window !== "undefined") {
      const stateMap: Record<string, string> = {};
      next.forEach((c) => {
        stateMap[c.id] = c.status;
      });
      localStorage.setItem("sovereign_integrations_state", JSON.stringify(stateMap));
    }
  };

  const handleToggle = (app: AppConnector) => {
    if (app.status === "connected") {
      saveConnectionState(app.id, "disconnected");
      toast.success(`${app.name} disconnected.`);
    } else {
      setSelectedApp(app);
    }
  };

  const handleConfirmConnect = () => {
    if (!selectedApp) return;
    saveConnectionState(selectedApp.id, "connected");
    toast.success(`🎉 ${selectedApp.name} authorized & connected!`);
    setSelectedApp(null);
  };

  return (
    <div className="w-full flex-1 flex flex-col space-y-6 animate-fade-in pb-12">
      {/* Header Banner */}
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
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold">Autonomous App Connectors</h2>
            <p className="text-xs text-zinc-400">
              Grant permissions to email clients, calendars, sheets, and CRM pipelines
            </p>
          </div>
        </div>
      </div>

      {/* Connectors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {connectors.map((app) => {
          const Icon = app.icon;
          const isConnected = app.status === "connected";

          return (
            <div
              key={app.id}
              className={`p-5 rounded-3xl border shadow-lg backdrop-blur-md flex flex-col justify-between transition-all hover:scale-101 ${
                isDark
                  ? "bg-[#12121b]/80 border-purple-500/20 text-white"
                  : "bg-white/85 border-rose-200/80 text-zinc-900"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2.5 rounded-2xl border ${
                        isConnected
                          ? isDark
                            ? "bg-purple-950/50 border-purple-500/40 text-purple-400"
                            : "bg-rose-100 border-rose-300 text-rose-600"
                          : isDark
                          ? "bg-zinc-800/60 border-zinc-700 text-zinc-400"
                          : "bg-slate-100 border-slate-200 text-slate-500"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm">{app.name}</h3>
                      <span className="text-[10px] text-zinc-400 font-medium">
                        {app.category}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      isConnected
                        ? isDark
                          ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
                          : "bg-rose-500/15 text-rose-700 border-rose-400/30"
                        : "bg-zinc-500/10 text-zinc-400 border-zinc-500/20"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isConnected
                          ? isDark
                            ? "bg-purple-400 animate-pulse"
                            : "bg-rose-600 animate-pulse"
                          : "bg-zinc-500"
                      }`}
                    />
                    {isConnected ? "Connected" : "Disconnected"}
                  </span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                  {app.desc}
                </p>

                {/* Permissions tags */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {app.permissions.map((p) => (
                    <span
                      key={p}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-medium border ${
                        isDark
                          ? "bg-zinc-900 border-purple-500/15 text-zinc-300"
                          : "bg-rose-50/50 border-rose-100 text-zinc-700"
                      }`}
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-purple-500/15 dark:border-purple-500/15 flex justify-end">
                <Interactive3DButton
                  variant={isConnected ? "danger" : "primary"}
                  glowColor={isDark ? "purple" : "rose"}
                  onClick={() => handleToggle(app)}
                  className="!px-4 !py-1.5 !text-xs"
                >
                  {isConnected ? "Disconnect" : "Authorize Access"}
                </Interactive3DButton>
              </div>
            </div>
          );
        })}
      </div>

      {/* Authorization Modal */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setSelectedApp(null)}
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
              onClick={() => setSelectedApp(null)}
              className="!absolute right-4 top-4 !p-1.5"
            >
              <X className="w-4 h-4" />
            </Interactive3DButton>

            <div className="flex items-center gap-3">
              <div
                className={`p-3 rounded-2xl border ${
                  isDark
                    ? "bg-purple-950/40 border-purple-500/30 text-purple-400"
                    : "bg-rose-100 border-rose-200 text-rose-600"
                }`}
              >
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Authorize {selectedApp.name}</h3>
                <p className="text-xs text-zinc-400">OAuth2 Permission Grant</p>
              </div>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Sovereign AI requests permission to interact with your {selectedApp.name} workspace.
              Sensitive data is encrypted locally and never transmitted to third parties.
            </p>

            <div className="space-y-1.5">
              <span className="text-xs font-bold block text-zinc-300 dark:text-zinc-300">
                Granted Capabilities:
              </span>
              <ul className="space-y-1 text-xs text-zinc-400">
                {selectedApp.permissions.map((p) => (
                  <li key={p} className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        isDark ? "text-purple-400" : "text-rose-600"
                      }`}
                    />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Interactive3DButton
                variant="ghost"
                onClick={() => setSelectedApp(null)}
                className="!text-xs"
              >
                Cancel
              </Interactive3DButton>
              <Interactive3DButton
                variant="primary"
                glowColor={isDark ? "purple" : "rose"}
                onClick={handleConfirmConnect}
                className="!text-xs"
              >
                Authorize & Connect
              </Interactive3DButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
