// ============================================
// Supabase Storage Helper for `generated_images`
// Reuses getSupabaseConfig & supabaseFetch safely with graceful fallback
// ============================================

import { getSupabaseConfig, supabaseFetch } from "@/lib/supabaseWebsites";

export interface GeneratedImageRow {
  id: string;
  prompt: string;
  image_url: string;
  style?: string | null;
  size?: string | null;
  provider?: string | null;
  user_email: string | null;
  created_at: string;
}

export interface SaveImageInput {
  prompt: string;
  image_url: string;
  user_email?: string | null;
}

export async function saveGeneratedImageToSupabase(
  input: SaveImageInput
): Promise<GeneratedImageRow | null> {
  const cfg = getSupabaseConfig();
  if (!cfg || !input.prompt || !input.image_url) return null;

  try {
    const res = await supabaseFetch(cfg, "/rest/v1/generated_images", {
      method: "POST",
      extraHeaders: {
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        prompt: input.prompt,
        image_url: input.image_url,
        user_email: input.user_email || null,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(
        `[Supabase] Could not persist generated image (${res.status}):`,
        errText.slice(0, 200)
      );
      return null;
    }

    const rows = (await res.json()) as GeneratedImageRow[];
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch (err) {
    console.warn("[Supabase] Error saving generated image:", err);
    return null;
  }
}

export async function listGeneratedImages(
  userEmail?: string | null
): Promise<{ items: GeneratedImageRow[]; warning?: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { items: [], warning: "Supabase is not configured." };
  }

  const userFilter = userEmail?.trim()
    ? `&user_email=eq.${encodeURIComponent(userEmail.trim())}`
    : "&user_email=is.null";

  try {
    const res = await supabaseFetch(
      cfg,
      `/rest/v1/generated_images?select=id,prompt,image_url,user_email,created_at&order=created_at.desc&limit=30${userFilter}`,
      { method: "GET" }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        items: [],
        warning: `Could not load images history (${res.status}): ${errText.slice(0, 160)}`,
      };
    }

    const rows = (await res.json()) as GeneratedImageRow[];
    return { items: Array.isArray(rows) ? rows : [] };
  } catch (err) {
    return {
      items: [],
      warning: err instanceof Error ? err.message : "Failed to load images history.",
    };
  }
}

export async function deleteGeneratedImage(
  id: string,
  userEmail?: string | null
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg || !id.trim()) return false;

  const userFilter = userEmail?.trim()
    ? `&user_email=eq.${encodeURIComponent(userEmail.trim())}`
    : "&user_email=is.null";

  const res = await supabaseFetch(
    cfg,
    `/rest/v1/generated_images?id=eq.${encodeURIComponent(id.trim())}${userFilter}`,
    { method: "DELETE" }
  );

  return res.ok;
}
