// POST /api/intent
// Thin server-side wrapper so the Gemini API key never reaches the browser.
import { NextResponse } from "next/server";
import { classifyIntent } from "@/lib/intentRouter";
import type { RouterResult } from "@/lib/intentRouter";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function POST(req: Request) {
  try {
    const { message } = (await req.json()) as { message?: string };
    if (!message?.trim()) {
      const fallback: RouterResult = { intent: "GENERAL_CHAT" };
      return NextResponse.json(fallback);
    }
    const result = await classifyIntent(message.trim());
    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/intent] error:", err);
    const fallback: RouterResult = { intent: "GENERAL_CHAT" };
    return NextResponse.json(fallback);
  }
}
