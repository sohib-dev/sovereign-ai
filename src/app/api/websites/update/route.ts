// ============================================
// Zero-Token Live Website Update API — POST /api/websites/update
// Updates persisted HTML directly in Supabase for an existing slug/id
// without calling Gemini.
// ============================================

import { NextResponse } from "next/server";
import { updateGeneratedWebsiteHtml } from "@/lib/supabaseWebsites";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      slug?: string;
      id?: string;
      html?: string;
      html_content?: string;
    };

    const html = (body.html || body.html_content || "").trim();
    const slug = (body.slug || "").trim();
    const id = (body.id || "").trim();

    if (!html) {
      return NextResponse.json(
        { success: false, error: "Updated HTML content is required." },
        { status: 400 }
      );
    }

    if (!slug && !id) {
      return NextResponse.json(
        { success: false, error: "Site slug or id is required." },
        { status: 400 }
      );
    }

    const updated = await updateGeneratedWebsiteHtml({
      slug: slug || undefined,
      id: id || undefined,
      html_content: html,
    });

    const url = `/sites/${updated.slug}`;

    return NextResponse.json({
      success: true,
      url,
      slug: updated.slug,
      id: updated.id,
    });
  } catch (err) {
    console.error("[POST /api/websites/update] Error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to update website.",
      },
      { status: 500 }
    );
  }
}
