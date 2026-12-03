// ============================================
// Studio Visual Generation API Route — POST /api/images/generate
// Primary (when configured): Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
// Secondary / Fallback: Google GenAI (GEMINI_API_KEY), Hugging Face, Pollinations.ai
// ============================================

import { NextResponse } from "next/server";
import {
  requireAuthenticatedUser,
  checkRateLimit,
  validateInputLength,
  sanitizeApiError,
  MAX_PROMPT_CHARS,
} from "@/lib/security";
import { generateVisualArtwork } from "@/lib/ai/image-generator";
import { saveGeneratedImageToSupabase } from "@/lib/supabaseImages";
import type { ApiResponse } from "@/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (!auth.ok) return auth.response;

    const rateLimited = checkRateLimit(request, "images", auth.user.email);
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { prompt, style, size, apiKey } = body as {
      prompt?: string;
      style?: string;
      size?: string;
      apiKey?: string;
    };

    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "A non-empty prompt is required to synthesize artwork.",
        } satisfies ApiResponse,
        { status: 400 }
      );
    }

    const lengthError = validateInputLength(prompt.trim(), MAX_PROMPT_CHARS, "Prompt");
    if (lengthError) return lengthError;

    const hfToken = request.headers.get("x-hf-token") || undefined;
    const geminiApiKey =
      request.headers.get("x-gemini-key") ||
      (typeof apiKey === "string" && apiKey.trim() ? apiKey.trim() : undefined);
    const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || undefined;
    const cloudflareApiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || undefined;

    const result = await generateVisualArtwork({
      prompt,
      style,
      size,
      hfToken,
      geminiApiKey,
      cloudflareAccountId,
      cloudflareApiToken,
    });

    const userEmail = auth.user.email;

    const savedRecord = !result.isFallback
      ? await saveGeneratedImageToSupabase({
          prompt: result.prompt,
          image_url: result.imageUrl,
          user_email: userEmail,
        })
      : null;

    return NextResponse.json(
      {
        success: true,
        data: {
          ...result,
          id: savedRecord?.id,
          createdAt: savedRecord?.created_at,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/images/generate] Error:", error);
    const errorMessage = sanitizeApiError(error, "Failed to synthesize visual artwork.");

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      } satisfies ApiResponse,
      { status: 500 }
    );
  }
}
