// ============================================
// Supabase helper — `chat_messages` table
// Persistent per-user chat memory for /chat
// ============================================

import { getSupabaseConfig, supabaseFetch } from "@/lib/supabaseWebsites";

export interface ChatMessageRow {
  id: string;
  user_email: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

// ─── Save a single message ────────────────────────────────────────────────────
export async function saveChatMessage(
  userEmail: string,
  role: "user" | "assistant",
  content: string
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userEmail?.trim() || !content?.trim()) return false;
  try {
    const res = await supabaseFetch(cfg, "/rest/v1/chat_messages", {
      method: "POST",
      extraHeaders: { Prefer: "return=minimal" },
      body: JSON.stringify({
        user_email: userEmail.trim().toLowerCase(),
        role,
        content,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Fetch recent messages (ascending order = chronological) ─────────────────
export async function fetchChatHistory(
  userEmail: string,
  limit = 60
): Promise<ChatMessageRow[]> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userEmail?.trim()) return [];
  try {
    const res = await supabaseFetch(
      cfg,
      `/rest/v1/chat_messages?user_email=eq.${encodeURIComponent(
        userEmail.trim().toLowerCase()
      )}&select=id,user_email,role,content,created_at&order=created_at.asc&limit=${limit}`,
      { method: "GET" }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as ChatMessageRow[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

// ─── Clear all messages for a user ───────────────────────────────────────────
export async function clearChatHistory(userEmail: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userEmail?.trim()) return false;
  try {
    const res = await supabaseFetch(
      cfg,
      `/rest/v1/chat_messages?user_email=eq.${encodeURIComponent(
        userEmail.trim().toLowerCase()
      )}`,
      { method: "DELETE" }
    );
    return res.ok;
  } catch {
    return false;
  }
}
