// ============================================
// Public Standalone Live Website Route — GET /sites/[slug]
// Serves persisted HTML directly from Supabase without sidebar/auth wrapper
// ============================================

import { NextResponse } from "next/server";
import { getGeneratedWebsiteBySlug } from "@/lib/supabaseWebsites";

export const dynamic = "force-dynamic";

function renderNotFoundHtml(slug: string): string {
  const safeSlug = slug.replace(/[<>&"']/g, "");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>404 — Site Not Found</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 460px; width: 100%; background: rgba(24, 24, 27, 0.85); border: 1px solid rgba(168, 85, 247, 0.25); border-radius: 24px; padding: 32px; text-align: center; }
    h1 { margin: 0 0 8px; font-size: 28px; font-weight: 800; }
    p { margin: 0 0 24px; font-size: 14px; color: #a1a1aa; line-height: 1.6; }
    a { display: inline-block; background: linear-gradient(135deg, #9333ea, #a855f7); color: #fff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 10px 20px; border-radius: 9999px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Site Not Found</h1>
    <p>No published website was found at <code>/sites/${safeSlug}</code>.</p>
    <a href="/websites">Build a Site in Web Studio</a>
  </div>
</body>
</html>`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;

  try {
    const site = await getGeneratedWebsiteBySlug(slug);

    if (!site || !site.html_content) {
      return new NextResponse(renderNotFoundHtml(slug), {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(site.html_content, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error(`[GET /sites/${slug}] Error:`, error);
    const msg =
      error instanceof Error ? error.message : "Database error loading site.";
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:system-ui;background:#09090b;color:#fca5a5;padding:32px"><h2>Unable to load live site</h2><p>${msg.replace(/[<>&"]/g, "")}</p></body></html>`,
      {
        status: 500,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
