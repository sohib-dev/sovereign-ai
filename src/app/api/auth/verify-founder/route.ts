// ============================================
// Server-Side Founder Verification Route — POST /api/auth/verify-founder
// Strictly validates against process.env.FOUNDER_ACCESS_KEY using timingSafeEqual
// Never unlocks on empty input, cancel, or client-side bypass
// ============================================

import { NextResponse } from "next/server";
import crypto from "crypto";

function constantTimeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawInput = body?.key ?? body?.passkey;

    if (typeof rawInput !== "string" || rawInput.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: "Founder Access Key is required.",
        },
        { status: 400 }
      );
    }

    const serverKey = (process.env.FOUNDER_ACCESS_KEY || "").trim();
    if (!serverKey) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: "FOUNDER_ACCESS_KEY is not configured on the server.",
        },
        { status: 503 }
      );
    }

    if (constantTimeMatch(rawInput.trim(), serverKey)) {
      return NextResponse.json(
        {
          success: true,
          verified: true,
          role: "owner",
          message: "Founder Mode unlocked.",
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        verified: false,
        error: "Invalid Founder Access Key.",
      },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        verified: false,
        error: "Founder key verification failed.",
      },
      { status: 400 }
    );
  }
}
