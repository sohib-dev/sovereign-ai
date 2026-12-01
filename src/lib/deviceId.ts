// ============================================
// User & Device Isolated Session Storage Helper
// Ties chats strictly to logged-in Google email/ID or device UUID
// ============================================

import type { Conversation } from "@/types";

const DEVICE_ID_KEY = "sovereign_user_device_id";
const SESSIONS_PREFIX = "sovereign_chat_sessions_";
const ACTIVE_SESSION_PREFIX = "sovereign_active_conv_";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

/**
 * Returns this visitor's unique persistent UUID from localStorage,
 * creating one on their very first visit.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.trim().length < 6) {
      id = generateUuid();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return generateUuid();
  }
}

/**
 * Computes an isolated storage scope key:
 * - Signed-in user: strictly tied to their Google email/ID
 * - Guest user: strictly tied to their browser's unique device UUID
 */
export function getUserScopeKey(userEmailOrId?: string | null, deviceId?: string | null): string {
  if (userEmailOrId && typeof userEmailOrId === "string" && userEmailOrId.trim().length > 0) {
    const cleanUser = userEmailOrId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    return `user_${cleanUser}`;
  }
  return deviceId || getOrCreateDeviceId();
}

export function getDeviceSessionsKey(scopeKey: string): string {
  return `${SESSIONS_PREFIX}${scopeKey}`;
}

export function loadActiveConversationId(scopeKey: string): string | null {
  if (typeof window === "undefined" || !scopeKey) return null;
  try {
    return localStorage.getItem(`${ACTIVE_SESSION_PREFIX}${scopeKey}`) || null;
  } catch {
    return null;
  }
}

export function saveActiveConversationId(scopeKey: string, convId: string | null): void {
  if (typeof window === "undefined" || !scopeKey) return;
  try {
    const key = `${ACTIVE_SESSION_PREFIX}${scopeKey}`;
    if (convId) {
      localStorage.setItem(key, convId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function mergeConversations(
  primary: Conversation[],
  secondary: Conversation[]
): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const conv of [...secondary, ...primary]) {
    if (!conv?.id) continue;
    const existing = byId.get(conv.id);
    if (!existing) {
      byId.set(conv.id, conv);
      continue;
    }
    const existingMsgs = existing.messages?.length || 0;
    const nextMsgs = conv.messages?.length || 0;
    const existingTime = new Date(existing.updatedAt || 0).getTime();
    const nextTime = new Date(conv.updatedAt || 0).getTime();
    if (nextMsgs > existingMsgs || (nextMsgs === existingMsgs && nextTime >= existingTime)) {
      byId.set(conv.id, conv);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );
}

export function loadLocalConversations(scopeKey: string): Conversation[] {
  if (typeof window === "undefined" || !scopeKey) return [];
  try {
    const raw = localStorage.getItem(getDeviceSessionsKey(scopeKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalConversations(scopeKey: string, conversations: Conversation[]): void {
  if (typeof window === "undefined" || !scopeKey) return;
  const key = getDeviceSessionsKey(scopeKey);
  try {
    localStorage.setItem(key, JSON.stringify(conversations));
  } catch {
    try {
      const stripped = conversations.map((c) => ({
        ...c,
        messages: (c.messages || []).map((m) =>
          m.imageUrl && m.imageUrl.length > 50000
            ? { ...m, imageUrl: undefined, content: m.content || "[Image]" }
            : m
        ),
      }));
      localStorage.setItem(key, JSON.stringify(stripped));
    } catch {
      // ignore storage quota errors
    }
  }
}
