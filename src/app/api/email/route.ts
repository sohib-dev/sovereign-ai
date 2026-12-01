// POST /api/email/draft
// Generates a polished email draft via Gemini and returns structured fields.
import { NextResponse } from "next/server";
import { chatWithGemini } from "@/lib/ai/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { prompt } = (await req.json()) as { prompt?: string };
    if (!prompt?.trim()) {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }

    const systemPrompt = `You are a professional email writing assistant for Sovereign AI.
Given a user request, generate a polished email and return ONLY a JSON object with this exact shape (no markdown, no extra text):
{
  "to": "<recipient email or empty string if not specified>",
  "subject": "<concise email subject>",
  "body": "<full professional email body — use \\n for new lines>"
}`;

    const reply = await chatWithGemini([
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt.trim() },
    ]);

    // Try to parse JSON from the reply
    const jsonMatch = reply.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return NextResponse.json({ success: true, data: parsed });
    }

    // Fallback: return raw text as body
    return NextResponse.json({
      success: true,
      data: { to: "", subject: "Email Draft", body: reply },
    });
  } catch (err) {
    console.error("[/api/email/draft]", err);
    return NextResponse.json({ error: "Failed to generate email draft." }, { status: 500 });
  }
}
