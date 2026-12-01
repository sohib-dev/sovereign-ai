// ============================================
// User-Isolated Conversations API Route
// Strictly scoped by verified Google session OR user_device_id
// Never exposes global history
// ============================================

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getAllConversations,
  appendMessageToConversation,
  deleteConversationById,
  saveConversation,
} from "@/lib/historyStore";
import {
  deleteConversationFromSupabase,
  listConversationsFromSupabase,
  syncConversationToSupabase,
} from "@/lib/supabaseConversations";
import { mergeConversations } from "@/lib/deviceId";
import type { ApiResponse, Conversation } from "@/types";

async function resolveScopeKey(request: Request, bodyDeviceId?: string): Promise<string | null> {
  try {
    const session = await getServerSession(authOptions);
    const userEmail = session?.user?.email;
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (userEmail || userId) {
      const raw = (userEmail || userId || "").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      return `user_${raw}`;
    }
  } catch {
    // proceed to device ID check if session lookup unavailable
  }

  const headerId = request.headers.get("x-user-device-id");
  const { searchParams } = new URL(request.url);
  const queryId = searchParams.get("deviceId");
  return (headerId || queryId || bodyDeviceId || "").trim() || null;
}

export async function GET(request: Request) {
  try {
    const scopeKey = await resolveScopeKey(request);
    if (!scopeKey) {
      return NextResponse.json({ success: true, data: [] } satisfies ApiResponse<Conversation[]>);
    }

    const localList = getAllConversations(scopeKey);
    const remoteList = await listConversationsFromSupabase(scopeKey);
    const merged = mergeConversations(localList, remoteList);
    return NextResponse.json({ success: true, data: merged } satisfies ApiResponse<Conversation[]>);
  } catch (error) {
    console.error("[GET /api/conversations] Error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch conversations" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { conversationId, message, conversation, userDeviceId } = body;
    const scopeKey = await resolveScopeKey(request, userDeviceId);

    if (!scopeKey) {
      return NextResponse.json(
        { success: false, error: "Authentication or user_device_id is required." },
        { status: 400 }
      );
    }

    if (conversation) {
      saveConversation(conversation, scopeKey);
      await syncConversationToSupabase(scopeKey, conversation);
      return NextResponse.json({ success: true, data: conversation });
    }

    if (!conversationId || !message) {
      return NextResponse.json(
        { success: false, error: "Missing conversationId or message" },
        { status: 400 }
      );
    }

    const updated = appendMessageToConversation(conversationId, message, scopeKey);
    if (updated) {
      await syncConversationToSupabase(scopeKey, updated);
    }
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("[POST /api/conversations] Error:", error);
    return NextResponse.json({ success: false, error: "Failed to save history" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const scopeKey = await resolveScopeKey(request);

    if (!id || !scopeKey) {
      return NextResponse.json(
        { success: false, error: "Missing id or user scope" },
        { status: 400 }
      );
    }

    const ok = deleteConversationById(id, scopeKey);
    await deleteConversationFromSupabase(scopeKey, id);
    return NextResponse.json({ success: ok, message: ok ? "Deleted" : "Not found" });
  } catch (error) {
    console.error("[DELETE /api/conversations] Error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete" }, { status: 500 });
  }
}
