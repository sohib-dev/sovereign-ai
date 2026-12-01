// ============================================
// Images History API Route — GET & DELETE /api/images/history
// Fetches or removes user-scoped rows from Supabase `generated_images`
// ============================================

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  deleteGeneratedImage,
  listGeneratedImages,
} from "@/lib/supabaseImages";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions).catch(() => null);
    const userEmail = session?.user?.email || null;
    const { items, warning } = await listGeneratedImages(userEmail);

    return NextResponse.json({
      success: true,
      data: items,
      authenticated: Boolean(userEmail),
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    console.error("[GET /api/images/history] Error:", error);
    return NextResponse.json({
      success: true,
      data: [],
      warning: "Images history is currently unavailable.",
    });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Image id is required." },
        { status: 400 }
      );
    }

    const session = await getServerSession(authOptions).catch(() => null);
    const userEmail = session?.user?.email || null;
    const deleted = await deleteGeneratedImage(id, userEmail);

    return NextResponse.json({
      success: deleted,
      ...(deleted ? {} : { error: "Could not delete image record." }),
    });
  } catch (error) {
    console.error("[DELETE /api/images/history] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete image." },
      { status: 500 }
    );
  }
}
