// ============================================
// Real AI Website Generation API Route — POST /api/websites/generate
// Generates bespoke single-file HTML via Gemini & persists to Supabase
// ============================================

import { NextResponse } from "next/server";
import {
  requireAuthenticatedUser,
  checkRateLimit,
  validateInputLength,
  sanitizeApiError,
  MAX_PROMPT_CHARS,
} from "@/lib/security";
import { generateWebsiteWithGemini } from "@/lib/ai/website-generator";
import {
  assertSupabaseConfig,
  saveGeneratedWebsiteToSupabase,
} from "@/lib/supabaseWebsites";
import type { ApiResponse } from "@/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (!auth.ok) return auth.response;

    const rateLimited = checkRateLimit(request, "websites", auth.user.email);
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { prompt, category, template, tier } = body as {
      prompt?: string;
      category?: string;
      template?: string;
      tier?: "demo" | "pro";
    };

    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "A non-empty prompt is required to build a website.",
        } satisfies ApiResponse,
        { status: 400 }
      );
    }

    const lengthError = validateInputLength(prompt.trim(), MAX_PROMPT_CHARS, "Prompt");
    if (lengthError) return lengthError;

    // Fail fast with clear instructions if Supabase env vars are missing
    assertSupabaseConfig();

    const resolvedCategory = (category || template || "general").trim();
    const customApiKey =
      request.headers.get("x-gemini-api-key") ||
      request.headers.get("x-gemini-key") ||
      undefined;

    const userEmail = auth.user.email;

    const generated = await generateWebsiteWithGemini({
      prompt: prompt.trim(),
      category: resolvedCategory,
      customApiKey,
      tier: tier === "pro" ? "pro" : "demo",
    });

    const saved = await saveGeneratedWebsiteToSupabase({
      slug: generated.slug,
      title: generated.title,
      prompt: prompt.trim(),
      category: resolvedCategory,
      html_content: generated.html_content,
      user_email: userEmail,
    });

    const liveUrl = `/sites/${saved.slug}`;

    return NextResponse.json(
      {
        success: true,
        data: {
          id: saved.id,
          slug: saved.slug,
          title: saved.title,
          prompt: saved.prompt,
          category: saved.category,
          html_content: saved.html_content,
          html: saved.html_content,
          liveUrl,
          createdAt: saved.created_at,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/websites/generate] Error:", error);
    const errorMessage = sanitizeApiError(error, "Failed to generate website.");

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      } satisfies ApiResponse,
      { status: 500 }
    );
  }
}
