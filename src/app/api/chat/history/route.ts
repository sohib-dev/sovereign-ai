// GET  /api/chat/history  — fetch user's persistent chat messages
// DELETE /api/chat/history — clear all messages for the user
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  fetchChatHistory,
  clearChatHistory,
} from "@/lib/supabaseChatMemory";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ messages: [], warning: "Not signed in." });
    }
    const messages = await fetchChatHistory(session.user.email);
    return NextResponse.json({ messages });
  } catch (err) {
    console.error("[GET /api/chat/history]", err);
    return NextResponse.json({ messages: [], warning: "Failed to load history." });
  }
}

export async function DELETE() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ success: false, error: "Not signed in." }, { status: 401 });
    }
    const ok = await clearChatHistory(session.user.email);
    return NextResponse.json({ success: ok });
  } catch (err) {
    console.error("[DELETE /api/chat/history]", err);
    return NextResponse.json({ success: false, error: "Failed to clear history." }, { status: 500 });
  }
}
