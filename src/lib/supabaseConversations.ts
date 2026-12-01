// ============================================
// Optional Supabase Persistence for User-Isolated Chat Sessions
// Automatically used whenever SUPABASE_URL & key are configured;
// gracefully no-ops otherwise so localStorage remains primary.
// ============================================

import { getSupabaseConfig } from "@/lib/supabaseWebsites";
import type { Conversation } from "@/types";

interface SupabaseChatRow {
  id: string;
  user_scope: string;
  title: string;
  messages: unknown;
  created_at: string;
  updated_at: string;
}

function buildHeaders(key: string, extra?: Record<string, string>) {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    ...extra,
  };
  if (key.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function listConversationsFromSupabase(
  userScope: string
): Promise<Conversation[]> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userScope) return [];

  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/chat_sessions?user_scope=eq.${encodeURIComponent(
        userScope
      )}&select=id,user_scope,title,messages,created_at,updated_at&order=updated_at.desc`,
      {
        method: "GET",
        headers: buildHeaders(cfg.key),
        cache: "no-store",
      }
    );

    if (!res.ok) return [];
    const rows = (await res.json()) as SupabaseChatRow[];
    if (!Array.isArray(rows)) return [];

    return rows.map((r) => ({
      id: r.id,
      userDeviceId: r.user_scope,
      title: r.title || "Chat session",
      messages: Array.isArray(r.messages) ? r.messages : [],
      createdAt: new Date(r.created_at),
      updatedAt: new Date(r.updated_at),
    }));
  } catch {
    return [];
  }
}

export async function syncConversationToSupabase(
  userScope: string,
  conversation: Conversation
): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userScope || !conversation?.id) return;

  try {
    await fetch(`${cfg.url}/rest/v1/chat_sessions`, {
      method: "POST",
      headers: buildHeaders(cfg.key, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: conversation.id,
        user_scope: userScope,
        title: conversation.title || "Chat session",
        messages: conversation.messages || [],
        created_at: conversation.createdAt
          ? new Date(conversation.createdAt).toISOString()
          : new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    });
  } catch {
    // Non-fatal: localStorage + server tmp store remain active
  }
}

export async function deleteConversationFromSupabase(
  userScope: string,
  id: string
): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userScope || !id) return;

  try {
    await fetch(
      `${cfg.url}/rest/v1/chat_sessions?id=eq.${encodeURIComponent(
        id
      )}&user_scope=eq.${encodeURIComponent(userScope)}`,
      {
        method: "DELETE",
        headers: buildHeaders(cfg.key),
        cache: "no-store",
      }
    );
  } catch {
    // Non-fatal
  }
}
