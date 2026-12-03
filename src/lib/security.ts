// ============================================
// Shared Server Security Helper
// - Verified NextAuth session/JWT authentication
// - Input length validation (4,000 chars prompts / 15,000 chars code payloads)
// - Per-user / IP sliding-window rate limiter (15 req / min)
// - Safe error sanitizer (never leaks tokens, env vars, or stack traces)
// ============================================

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export const MAX_PROMPT_CHARS = 4000;
export const MAX_CODE_PAYLOAD_CHARS = 15000;
export const DEFAULT_RATE_LIMIT_MAX = 15;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

export interface AuthenticatedUser {
  id: string;
  email: string;
  scopeKey: string;
}

export async function requireAuthenticatedUser(): Promise<
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse }
> {
  try {
    const session = await getServerSession(authOptions);
    const email = (session?.user?.email || "").trim().toLowerCase();

    if (!email) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            success: false,
            error: "Unauthorized: Please sign in with Google to use AI tools.",
          },
          { status: 401 }
        ),
      };
    }

    const rawId = (session?.user as { id?: string } | undefined)?.id;
    const id = (rawId || email).trim();
    const scopeKey = `user_${email.replace(/[^a-z0-9_-]/g, "_")}`;

    return {
      ok: true,
      user: { id, email, scopeKey },
    };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Could not verify your session.",
        },
        { status: 401 }
      ),
    };
  }
}

export function validateInputLength(
  text: string,
  maxChars: number = MAX_PROMPT_CHARS,
  fieldName: string = "Input"
): NextResponse | null {
  if (typeof text !== "string") return null;
  if (text.length > maxChars) {
    return NextResponse.json(
      {
        success: false,
        error: `${fieldName} is too long (${text.length.toLocaleString()} characters). Maximum allowed is ${maxChars.toLocaleString()} characters.`,
      },
      { status: 400 }
    );
  }
  return null;
}

// ─── Sliding-Window Rate Limiter ─────────────────────────────────────────────
const rateLimitStore = new Map<string, number[]>();
let lastCleanupAt = 0;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown-ip";
}

export function checkRateLimit(
  request: Request,
  bucket: string,
  userIdentifier?: string | null,
  maxRequests: number = DEFAULT_RATE_LIMIT_MAX,
  windowMs: number = DEFAULT_RATE_LIMIT_WINDOW_MS
): NextResponse | null {
  const now = Date.now();
  const windowStart = now - windowMs;

  // Periodic cleanup to prevent unbounded memory growth
  if (now - lastCleanupAt > windowMs * 2) {
    lastCleanupAt = now;
    for (const [k, timestamps] of rateLimitStore.entries()) {
      const active = timestamps.filter((t) => t > windowStart);
      if (active.length === 0) {
        rateLimitStore.delete(k);
      } else {
        rateLimitStore.set(k, active);
      }
    }
  }

  const identity = (userIdentifier || "").trim().toLowerCase() || getClientIp(request);
  const key = `${bucket}:${identity}`;
  const recent = (rateLimitStore.get(key) || []).filter((t) => t > windowStart);

  if (recent.length >= maxRequests) {
    const oldestInWindow = recent[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    return NextResponse.json(
      {
        success: false,
        error: `Too many requests. Limit is ${maxRequests} requests per minute. Please try again in ${retryAfterSec}s.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
        },
      }
    );
  }

  recent.push(now);
  rateLimitStore.set(key, recent);
  return null;
}

// ─── Safe Error Sanitizer ────────────────────────────────────────────────────
export function sanitizeApiError(
  err: unknown,
  fallbackMessage: string = "Request failed. Please try again."
): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  let msg = raw.split(/\r?\n/)[0].trim();

  // Strip stack traces, env references, and raw tokens/keys
  msg = msg
    .replace(/\s+at\s+\S+\s*\([^)]+\)/g, "")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/process\.env\.[A-Z0-9_]+/g, "[ENV]")
    .replace(
      /\b(ghp|gho|ghu|ghs|ghr|github_pat|AIza|gsk|sk|vcp|eyJ)[A-Za-z0-9._-]{8,}\b/g,
      "[REDACTED]"
    );

  if (!msg) return fallbackMessage;
  return msg.slice(0, 240);
}
