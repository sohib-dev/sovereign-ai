import { NextResponse } from "next/server";
import { publishedSitesStore } from "@/lib/siteStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { title, slug, html, css, js, siteName, name } = body;

    const rawName = siteName || title || name || slug || "smart-site";
    const headerToken = request.headers.get("x-vercel-token");
    const envToken = process.env.VERCEL_TOKEN;
    const vercelToken = (headerToken || envToken || "").trim();

    // If Vercel token is available, attempt true Vercel Deployments API v13 deployment
    if (vercelToken && vercelToken !== "your_vercel_token_here") {
      let safeName = ("sovereign-" + rawName.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")).slice(0, 48);
      if (safeName.length < 3 || safeName === "sovereign-") {
        safeName = "sovereign-site-" + Date.now();
      }

      let fullHtml = html || "<h1>Live Sovereign AI Site</h1>";
      if (!fullHtml.includes("<!DOCTYPE html>") && !fullHtml.includes("<html")) {
        fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${rawName}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #000; color: #fff; }
    ${css || ""}
  </style>
</head>
<body>
  ${html}
  <script>${js || ""}</script>
</body>
</html>`;
      }

      const vercelRes = await fetch("https://api.vercel.com/v13/deployments", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${vercelToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: safeName,
          files: [{ file: "index.html", data: fullHtml }],
          projectSettings: { framework: null },
        }),
      });

      const vercelData = await vercelRes.json();
      if (vercelRes.ok && vercelData.url) {
        const liveUrl = vercelData.url.startsWith("http") ? vercelData.url : `https://${vercelData.url}`;
        publishedSitesStore.set(safeName, {
          slug: safeName,
          title: rawName,
          html: fullHtml,
          css: css || "",
          js: js || "",
          createdAt: new Date().toISOString(),
        });

        return NextResponse.json({
          success: true,
          data: {
            slug: safeName,
            liveUrl,
            url: liveUrl,
            message: "Deployed live to Vercel!",
            provider: "vercel",
          },
        });
      }
    }

    // Fallback to internal route if no VERCEL_TOKEN configured
    const cleanSlug = (slug || rawName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const siteData = {
      slug: cleanSlug,
      title: rawName,
      html: html || "<h1>Welcome</h1>",
      css: css || "body { font-family: sans-serif; padding: 20px; }",
      js: js || "",
      createdAt: new Date().toISOString(),
    };

    publishedSitesStore.set(cleanSlug, siteData);
    const internalUrl = `/sites/${cleanSlug}`;

    return NextResponse.json({
      success: true,
      data: {
        slug: cleanSlug,
        liveUrl: internalUrl,
        url: internalUrl,
        fullUrl: `http://localhost:3000${internalUrl}`,
        message: "Site published to internal preview (configure VERCEL_TOKEN for public .vercel.app deployment).",
        provider: "internal",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
