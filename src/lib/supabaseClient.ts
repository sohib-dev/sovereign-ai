// ============================================
// Shared Supabase Config & Fetch Helper
// Reads SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY.
// ============================================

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
      "Supabase is not configured. Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in environment variables."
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
