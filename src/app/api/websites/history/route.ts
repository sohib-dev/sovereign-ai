// ============================================
// Websites History API Route — GET & DELETE /api/websites/history
// Fetches or removes user-scoped rows from Supabase `generated_websites`
// ============================================

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  deleteGeneratedWebsite,
  listGeneratedWebsites,
} from "@/lib/supabaseWebsites";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions).catch(() => null);
    const userEmail = session?.user?.email || null;
    const { items, warning } = await listGeneratedWebsites(userEmail);

    return NextResponse.json({
      success: true,
      data: items,
      authenticated: Boolean(userEmail),
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    console.error("[GET /api/websites/history] Error:", error);
    return NextResponse.json({
      success: true,
      data: [],
      warning: "Websites history is currently unavailable.",
    });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Website id is required." },
        { status: 400 }
      );
    }

    const session = await getServerSession(authOptions).catch(() => null);
    const userEmail = session?.user?.email || null;
    const deleted = await deleteGeneratedWebsite(id, userEmail);

    return NextResponse.json({
      success: deleted,
      ...(deleted ? {} : { error: "Could not delete website record." }),
    });
  } catch (error) {
    console.error("[DELETE /api/websites/history] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete website." },
      { status: 500 }
    );
  }
}
