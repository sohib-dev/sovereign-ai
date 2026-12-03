// ============================================
// Expressive Neural Voice TTS Route — POST /api/tts
// Uses Microsoft Edge Neural TTS (msedge-tts) at zero API cost
// Supports expressive Indian English, US English & Hindi voices
// ============================================

import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import {
  requireAuthenticatedUser,
  checkRateLimit,
  validateInputLength,
  MAX_CODE_PAYLOAD_CHARS,
} from "@/lib/security";

const ALLOWED_VOICES = [
  "en-IN-NeerjaExpressiveNeural",
  "en-US-AriaNeural",
  "hi-IN-SwaraNeural",
  "en-IN-PrabhatNeural",
  "en-US-GuyNeural",
] as const;

function cleanTextForSpeech(raw: string): string {
  let cleaned = raw
    // Replace markdown code blocks with a brief spoken cue
    .replace(/```[\s\S]*?```/g, " Here is the code snippet. ")
    // Replace markdown links [label](url) with just label
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    // Strip inline code ticks, bold/italic markers, headings, blockquotes
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_~>]+/g, " ")
    // Strip raw URLs so TTS doesn't spell out https://...
    .replace(/https?:\/\/[^\s]+/g, "the live link")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length > 1400) {
    const cut = cleaned.slice(0, 1400);
    const lastPeriod = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("!"), cut.lastIndexOf("?"));
    cleaned = lastPeriod > 400 ? cut.slice(0, lastPeriod + 1) : cut + "...";
  }

  return cleaned;
}

function selectVoice(text: string, requestedVoice?: string): string {
  if (requestedVoice && (ALLOWED_VOICES as readonly string[]).includes(requestedVoice)) {
    return requestedVoice;
  }
  // If Devanagari characters are present, use Hindi neural voice
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi-IN-SwaraNeural";
  }
  return "en-IN-NeerjaExpressiveNeural";
}

async function synthesizeEdgeAudio(
  text: string,
  voiceName: string,
  rate: string | number,
  pitch: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 18000 });
  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, {
      rate,
      pitch,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (!auth.ok) return auth.response;

    const rateLimited = checkRateLimit(request, "tts", auth.user.email);
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { text, voice, rate, pitch } = body as {
      text?: string;
      voice?: string;
      rate?: string | number;
      pitch?: string;
    };

    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const lengthError = validateInputLength(text, MAX_CODE_PAYLOAD_CHARS, "TTS text");
    if (lengthError) return lengthError;

    const spokenText = cleanTextForSpeech(text);
    if (!spokenText) {
      return NextResponse.json(
        { success: false, error: "No speakable text found." },
        { status: 400 }
      );
    }

    const primaryVoice = selectVoice(spokenText, voice);
    const appliedRate = rate ?? 1.03;
    const appliedPitch = pitch ?? "+2Hz";

    let audioBuffer: Buffer | null = null;
    const candidateVoices = [primaryVoice, "en-US-AriaNeural"].filter(
      (v, idx, arr) => arr.indexOf(v) === idx
    );

    let lastErr: unknown = null;
    for (const v of candidateVoices) {
      try {
        const buf = await synthesizeEdgeAudio(spokenText, v, appliedRate, appliedPitch);
        if (buf.byteLength > 0) {
          audioBuffer = buf;
          break;
        }
      } catch (err) {
        lastErr = err;
        console.warn(`[POST /api/tts] Voice ${v} failed, trying fallback...`, err);
      }
    }

    if (!audioBuffer) {
      throw lastErr instanceof Error ? lastErr : new Error("TTS synthesis returned empty audio.");
    }

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audioBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[POST /api/tts] Error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to synthesize neural speech.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
