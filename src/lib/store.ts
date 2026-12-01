"use client";

import { create } from "zustand";
import { Conversation, Message } from "@/types";
import {
  getOrCreateDeviceId,
  saveActiveConversationId,
  saveLocalConversations,
} from "@/lib/deviceId";

// ============================================
// AI Agent Platform — Zustand State Store
// Strictly isolated per visitor browser UUID (user_device_id)
// ============================================

interface AppState {
  // Visitor Device Isolation
  deviceId: string;
  setDeviceId: (id: string) => void;

  // Sidebar
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  // Conversations (strictly scoped to this device's localStorage)
  conversations: Conversation[];
  currentConversation: Conversation | null;
  setConversations: (conversations: Conversation[]) => void;
  addConversation: (conversation: Conversation) => void;
  setCurrentConversation: (conversation: Conversation | null) => void;
  deleteConversation: (id: string) => void;
  updateConversation: (id: string, updates: Partial<Conversation>) => void;
  appendMessageToSession: (convId: string, message: Message, fallbackTitle?: string) => void;
  updateMessageInSession: (convId: string, messageId: string, content: string) => void;

  // Messages (for the active conversation)
  messages: Message[];
  setMessages: (messages: Message[]) => void;
  addMessage: (message: Message) => void;
  clearMessages: () => void;

  // Loading state
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;

  // Model selection
  selectedModel: string;
  setSelectedModel: (model: string) => void;

  // Theme & Ambience
  themeMode: "dark" | "light";
  setThemeMode: (mode: "dark" | "light") => void;
  toggleTheme: () => void;
  bgmPlaying: boolean;
  toggleBgm: () => void;

  // Voice & TTS
  autoVoice: boolean;
  setAutoVoice: (enabled: boolean) => void;
  toggleAutoVoice: () => void;
  selectedVoice: string;
  setSelectedVoice: (voice: string) => void;

  // Role & Permissions (Owner vs Standard User)
  userRole: "owner" | "guest";
  setUserRole: (role: "owner" | "guest") => void;
  founderModalOpen: boolean;
  setFounderModalOpen: (open: boolean) => void;
  loginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  coins: number;
  setCoins: (coins: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // Visitor Device Isolation
  deviceId: "",
  setDeviceId: (id) => set({ deviceId: id }),

  // Theme & Ambience (strictly defaults to Light Mode)
  themeMode: "light",
  setThemeMode: (mode) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sovereign_theme_mode", mode);
    }
    set({ themeMode: mode });
  },
  toggleTheme: () =>
    set((state) => {
      const next = state.themeMode === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") {
        localStorage.setItem("sovereign_theme_mode", next);
      }
      return { themeMode: next };
    }),
  bgmPlaying: false,
  toggleBgm: () => set((state) => ({ bgmPlaying: !state.bgmPlaying })),

  // Voice & TTS
  autoVoice: false,
  setAutoVoice: (enabled) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sovereign_auto_voice", String(enabled));
    }
    set({ autoVoice: enabled });
  },
  toggleAutoVoice: () =>
    set((state) => {
      const next = !state.autoVoice;
      if (typeof window !== "undefined") {
        localStorage.setItem("sovereign_auto_voice", String(next));
      }
      return { autoVoice: next };
    }),
  selectedVoice: "en-IN-NeerjaExpressiveNeural",
  setSelectedVoice: (voice) => set({ selectedVoice: voice }),

  // Role & Permissions — Locked ("guest" / Standard User) by default for everyone
  userRole: "guest",
  setUserRole: (role) => set({ userRole: role }),
  founderModalOpen: false,
  setFounderModalOpen: (open) => set({ founderModalOpen: open }),
  loginModalOpen: false,
  setLoginModalOpen: (open) => set({ loginModalOpen: open }),
  coins: 99999,
  setCoins: (coins) => set({ coins }),

  // Sidebar
  sidebarOpen: true,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  // Conversations — starts empty and strictly loads only this user/device's private history
  conversations: [],
  currentConversation: null,
  setConversations: (conversations) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      if (scope) {
        saveLocalConversations(scope, conversations);
      }
      return { deviceId: scope || state.deviceId, conversations };
    }),
  addConversation: (conversation) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      const scopedConv = {
        ...conversation,
        userDeviceId: scope || conversation.userDeviceId,
      };
      const next = [scopedConv, ...state.conversations.filter((c) => c.id !== scopedConv.id)];
      if (scope) {
        saveLocalConversations(scope, next);
      }
      return { deviceId: scope || state.deviceId, conversations: next };
    }),
  setCurrentConversation: (conversation) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      if (scope) {
        saveActiveConversationId(scope, conversation?.id || null);
      }
      return {
        deviceId: scope || state.deviceId,
        currentConversation: conversation,
        messages: conversation?.messages || [],
      };
    }),
  deleteConversation: (id) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      const next = state.conversations.filter((c) => c.id !== id);
      if (scope) {
        saveLocalConversations(scope, next);
      }
      const deletedActive = state.currentConversation?.id === id;
      const nextActive = deletedActive ? next[0] || null : state.currentConversation;
      if (scope && deletedActive) {
        saveActiveConversationId(scope, nextActive?.id || null);
      }
      return {
        deviceId: scope || state.deviceId,
        conversations: next,
        currentConversation: nextActive,
        messages: nextActive?.messages || [],
      };
    }),
  updateConversation: (id, updates) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      const next = state.conversations.map((c) => (c.id === id ? { ...c, ...updates } : c));
      if (scope) {
        saveLocalConversations(scope, next);
      }
      return {
        deviceId: scope || state.deviceId,
        conversations: next,
        currentConversation:
          state.currentConversation?.id === id
            ? { ...state.currentConversation, ...updates }
            : state.currentConversation,
      };
    }),
  appendMessageToSession: (convId, message, fallbackTitle) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      const existing = state.conversations.find((c) => c.id === convId);
      let next: Conversation[];
      let updatedActive: Conversation;

      if (existing) {
        const nextMessages = [...(existing.messages || []), message];
        const nextTitle =
          existing.title === "New conversation" && message.role === "user" && message.content
            ? message.content.slice(0, 38) + (message.content.length > 38 ? "..." : "")
            : existing.title;
        updatedActive = {
          ...existing,
          title: nextTitle,
          messages: nextMessages,
          updatedAt: new Date(),
        };
        next = [updatedActive, ...state.conversations.filter((c) => c.id !== convId)];
      } else {
        const rawTitle = fallbackTitle || message.content || "New Session";
        updatedActive = {
          id: convId,
          userDeviceId: scope,
          title: rawTitle.slice(0, 38) + (rawTitle.length > 38 ? "..." : ""),
          messages: [message],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        next = [updatedActive, ...state.conversations];
      }

      if (scope) {
        saveLocalConversations(scope, next);
        saveActiveConversationId(scope, updatedActive.id);
      }

      return {
        deviceId: scope || state.deviceId,
        conversations: next,
        currentConversation: updatedActive,
        messages: updatedActive.messages,
      };
    }),
  updateMessageInSession: (convId, messageId, content) =>
    set((state) => {
      const scope = state.deviceId || getOrCreateDeviceId();
      const target = state.conversations.find((c) => c.id === convId);
      if (!target) return {};

      const updatedMessages = (target.messages || []).map((m) =>
        m.id === messageId ? { ...m, content } : m
      );
      const updatedConv: Conversation = {
        ...target,
        messages: updatedMessages,
        updatedAt: new Date(),
      };
      const next = [updatedConv, ...state.conversations.filter((c) => c.id !== convId)];

      if (scope) {
        saveLocalConversations(scope, next);
      }

      return {
        deviceId: scope || state.deviceId,
        conversations: next,
        currentConversation:
          state.currentConversation?.id === convId ? updatedConv : state.currentConversation,
        messages:
          state.currentConversation?.id === convId ? updatedMessages : state.messages,
      };
    }),

  // Messages
  messages: [],
  setMessages: (messages) => set({ messages }),
  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),
  clearMessages: () => set({ messages: [] }),

  // Loading
  isLoading: false,
  setIsLoading: (loading) => set({ isLoading: loading }),

  // Model
  selectedModel: "gemini-3.5-flash",
  setSelectedModel: (model) => set({ selectedModel: model }),
}));
