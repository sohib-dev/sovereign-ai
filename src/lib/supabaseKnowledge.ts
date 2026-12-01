// ============================================
// Supabase helper — `knowledge_docs` table
// Per-user document storage for RAG (Q&A grounding)
// ============================================

import { getSupabaseConfig, supabaseFetch } from "@/lib/supabaseWebsites";

export interface KnowledgeDocRow {
  id: string;
  user_email: string;
  filename: string;
  content: string;
  created_at: string;
}

// ─── Save a document ──────────────────────────────────────────────────────────
export async function saveKnowledgeDoc(
  userEmail: string,
  filename: string,
  content: string
): Promise<KnowledgeDocRow | null> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userEmail?.trim() || !content?.trim()) return null;
  try {
    const res = await supabaseFetch(cfg, "/rest/v1/knowledge_docs", {
      method: "POST",
      extraHeaders: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_email: userEmail.trim().toLowerCase(),
        filename: filename.trim() || "document.txt",
        // Truncate to 50 000 chars to stay within Supabase row limits
        content: content.slice(0, 50_000),
      }),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as KnowledgeDocRow[];
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    return null;
  }
}

// ─── List all docs for a user ─────────────────────────────────────────────────
export async function listKnowledgeDocs(
  userEmail: string
): Promise<KnowledgeDocRow[]> {
  const cfg = getSupabaseConfig();
  if (!cfg || !userEmail?.trim()) return [];
  try {
    const res = await supabaseFetch(
      cfg,
      `/rest/v1/knowledge_docs?user_email=eq.${encodeURIComponent(
        userEmail.trim().toLowerCase()
      )}&select=id,user_email,filename,content,created_at&order=created_at.desc&limit=20`,
      { method: "GET" }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as KnowledgeDocRow[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

// ─── Delete a single doc ──────────────────────────────────────────────────────
export async function deleteKnowledgeDoc(
  id: string,
  userEmail: string
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg || !id?.trim() || !userEmail?.trim()) return false;
  try {
    const res = await supabaseFetch(
      cfg,
      `/rest/v1/knowledge_docs?id=eq.${encodeURIComponent(id)}&user_email=eq.${encodeURIComponent(
        userEmail.trim().toLowerCase()
      )}`,
      { method: "DELETE" }
    );
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Retrieve relevant snippets (simple keyword search, no vector DB needed) ──
// Splits each doc into 400-char chunks and returns the top-N most relevant.
export function extractRelevantSnippets(
  docs: KnowledgeDocRow[],
  query: string,
  topN = 5,
  chunkSize = 400
): string[] {
  const keywords = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scored: { text: string; score: number }[] = [];

  for (const doc of docs) {
    const text = doc.content;
    for (let i = 0; i < text.length; i += chunkSize) {
      const chunk = text.slice(i, i + chunkSize);
      const lower = chunk.toLowerCase();
      const score = keywords.reduce(
        (acc, kw) => acc + (lower.includes(kw) ? 1 : 0),
        0
      );
      if (score > 0) {
        scored.push({ text: `[${doc.filename}] ${chunk}`, score });
      }
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map((s) => s.text);
}
