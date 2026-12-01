// ============================================
// Supabase Storage Helper for `generated_websites`
// Reads SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY.
// ============================================

export interface GeneratedWebsiteRow {
  id: string;
  slug: string;
  title: string;
  prompt: string;
  category: string;
  html_content: string;
  user_email: string | null;
  created_at: string;
}

export interface SaveWebsiteInput {
  slug: string;
  title: string;
  prompt: string;
  category: string;
  html_content: string;
  user_email?: string | null;
}

export interface SupabaseConfig {
  url: string;
  key: string;
}

function cleanEnv(raw?: string): string {
  return (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/(\\r|\\n|\r|\n)/g, "")
    .trim();
}

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = cleanEnv(
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  ).replace(/\/+$/, "");
  const key = cleanEnv(
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  if (!url || !key) return null;
  return { url, key };
}

export function assertSupabaseConfig(): SupabaseConfig {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in environment variables, and run supabase/migrations/001_generated_websites.sql."
    );
  }
  return cfg;
}

function buildSupabaseHeaders(
  key: string,
  extra?: Record<string, string>,
  forceBearer = false
) {
  const isJwt = key.startsWith("eyJ");
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    ...extra,
  };
  // Legacy JWT keys (eyJ...) and explicit bearer mode send Authorization: Bearer;
  // opaque sb_secret_ / sb_publishable_ keys must not be parsed as JWT Bearer tokens.
  if (isJwt || forceBearer) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function supabaseFetch(
  cfg: SupabaseConfig,
  pathAndQuery: string,
  init: RequestInit & { extraHeaders?: Record<string, string> }
): Promise<Response> {
  const { extraHeaders, ...rest } = init;
  let res = await fetch(`${cfg.url}${pathAndQuery}`, {
    ...rest,
    headers: buildSupabaseHeaders(cfg.key, extraHeaders, false),
    cache: "no-store",
  });

  if ((res.status === 401 || res.status === 403) && !cfg.key.startsWith("eyJ")) {
    res = await fetch(`${cfg.url}${pathAndQuery}`, {
      ...rest,
      headers: buildSupabaseHeaders(cfg.key, extraHeaders, true),
      cache: "no-store",
    });
  }

  return res;
}

/**
 * Verifies the `generated_websites` table exists in Supabase and surfaces
 * exact diagnostics if missing or permission-blocked.
 */
export async function ensureGeneratedWebsitesTable(cfg: SupabaseConfig): Promise<void> {
  const checkRes = await supabaseFetch(
    cfg,
    "/rest/v1/generated_websites?select=id&limit=1",
    { method: "GET" }
  );

  if (checkRes.ok) return;

  const errText = await checkRes.text().catch(() => "");
  console.error("[Supabase] Table check failed:", {
    status: checkRes.status,
    keyPrefix: cfg.key.slice(0, 10),
    errText: errText.slice(0, 400),
  });

  if (
    checkRes.status === 404 ||
    errText.includes("PGRST205") ||
    /does not exist|Could not find the table/i.test(errText)
  ) {
    throw new Error(
      `Supabase table "generated_websites" does not exist yet (${checkRes.status}): ${errText.slice(0, 240)}`
    );
  }

  throw new Error(
    `Supabase check failed (${checkRes.status}, keyPrefix=${cfg.key.slice(0, 10)}): ${errText.slice(0, 300)}`
  );
}

export async function saveGeneratedWebsiteToSupabase(
  input: SaveWebsiteInput
): Promise<GeneratedWebsiteRow> {
  const cfg = assertSupabaseConfig();
  await ensureGeneratedWebsitesTable(cfg);

  let candidateSlug = input.slug;
  let lastError = "Failed to save website to Supabase.";

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await supabaseFetch(cfg, "/rest/v1/generated_websites", {
      method: "POST",
      extraHeaders: {
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        slug: candidateSlug,
        title: input.title,
        prompt: input.prompt,
        category: input.category,
        html_content: input.html_content,
        user_email: input.user_email || null,
      }),
    });

    if (res.ok) {
      const rows = (await res.json()) as GeneratedWebsiteRow[];
      if (Array.isArray(rows) && rows[0]) {
        return rows[0];
      }
      return {
        id: "",
        slug: candidateSlug,
        title: input.title,
        prompt: input.prompt,
        category: input.category,
        html_content: input.html_content,
        user_email: input.user_email || null,
        created_at: new Date().toISOString(),
      };
    }

    const errBody = await res.text().catch(() => "");
    if (res.status === 409 || errBody.includes("23505")) {
      const suffix = Math.floor(1000 + Math.random() * 9000);
      candidateSlug = `${input.slug.slice(0, 40)}-${suffix}`;
      lastError = `Slug conflict (${res.status}): ${errBody}`;
      continue;
    }

    throw new Error(
      `Failed to save website to Supabase (${res.status}): ${errBody.slice(0, 280)}`
    );
  }

  throw new Error(lastError);
}

export async function getGeneratedWebsiteBySlug(
  slug: string
): Promise<GeneratedWebsiteRow | null> {
  const cfg = assertSupabaseConfig();
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const res = await supabaseFetch(
    cfg,
    `/rest/v1/generated_websites?slug=eq.${encodeURIComponent(cleanSlug)}&select=id,slug,title,prompt,category,html_content,user_email,created_at&limit=1`,
    { method: "GET" }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Supabase query failed for slug "${cleanSlug}" (${res.status}): ${errText.slice(0, 240)}`
    );
  }

  const rows = (await res.json()) as GeneratedWebsiteRow[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export type GeneratedWebsiteSummary = Omit<GeneratedWebsiteRow, "html_content">;

export async function listGeneratedWebsites(
  userEmail?: string | null
): Promise<{ items: GeneratedWebsiteSummary[]; warning?: string }> {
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
      `/rest/v1/generated_websites?select=id,slug,title,prompt,category,user_email,created_at&order=created_at.desc&limit=50${userFilter}`,
      { method: "GET" }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        items: [],
        warning: `Could not load websites history (${res.status}): ${errText.slice(0, 160)}`,
      };
    }

    const rows = (await res.json()) as GeneratedWebsiteSummary[];
    return { items: Array.isArray(rows) ? rows : [] };
  } catch (err) {
    return {
      items: [],
      warning: err instanceof Error ? err.message : "Failed to load websites history.",
    };
  }
}

export async function deleteGeneratedWebsite(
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
    `/rest/v1/generated_websites?id=eq.${encodeURIComponent(id.trim())}${userFilter}`,
    { method: "DELETE" }
  );

  return res.ok;
}

export async function updateGeneratedWebsiteHtml(input: {
  slug?: string;
  id?: string;
  html_content: string;
}): Promise<GeneratedWebsiteRow> {
  const cfg = assertSupabaseConfig();
  const cleanSlug = (input.slug || "").trim();
  const cleanId = (input.id || "").trim();

  if (!cleanSlug && !cleanId) {
    throw new Error("Either slug or id is required to update a website.");
  }

  const filter = cleanSlug
    ? `slug=eq.${encodeURIComponent(cleanSlug)}`
    : `id=eq.${encodeURIComponent(cleanId)}`;

  const res = await supabaseFetch(cfg, `/rest/v1/generated_websites?${filter}`, {
    method: "PATCH",
    extraHeaders: {
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      html_content: input.html_content,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Failed to update website in Supabase (${res.status}): ${errText.slice(0, 240)}`
    );
  }

  const rows = (await res.json()) as GeneratedWebsiteRow[];
  if (!Array.isArray(rows) || !rows[0]) {
    throw new Error("Website record not found in Supabase.");
  }
  return rows[0];
}
