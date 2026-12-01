import { NextResponse } from "next/server";
import { publishedSitesStore } from "@/lib/siteStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { html, css, js, title, siteName, name } = body;

    // Read VERCEL_TOKEN from request header (BYOK) or server environment
    const headerToken = request.headers.get("x-vercel-token");
    const envToken = process.env.VERCEL_TOKEN;
    const vercelToken = (headerToken || envToken || "").trim();

    if (!vercelToken || vercelToken === "your_vercel_token_here") {
      return NextResponse.json(
        {
          success: false,
          error:
            "VERCEL_TOKEN is not configured in .env. Please generate a personal access token at https://vercel.com/account/tokens and add it to .env (VERCEL_TOKEN=...).",
        },
        { status: 400 }
      );
    }

    if (!html || typeof html !== "string") {
      return NextResponse.json(
        { success: false, error: "HTML content is required to publish a site." },
        { status: 400 }
      );
    }

    const rawName = siteName || title || name || "sovereign-site";
    let safeName = ("sovereign-" + rawName.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")).slice(0, 48);
    if (safeName.length < 3 || safeName === "sovereign-") {
      safeName = "sovereign-site-" + Date.now();
    }

    // Assemble complete standalone index.html
    let fullHtml = html;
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
  <script>
    ${js || ""}
  </script>
</body>
</html>`;
    }

    // Deploy to Vercel Deployments API v13
    const vercelRes = await fetch("https://api.vercel.com/v13/deployments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${vercelToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: safeName,
        files: [
          {
            file: "index.html",
            data: fullHtml,
          },
        ],
        projectSettings: {
          framework: null,
        },
      }),
    });

    const vercelData = await vercelRes.json();

    if (!vercelRes.ok) {
      const errorMsg =
        vercelData.error?.message ||
        vercelData.message ||
        `Vercel deployment failed with status ${vercelRes.status}`;
      return NextResponse.json({ success: false, error: errorMsg }, { status: vercelRes.status });
    }

    let liveUrl = vercelData.url || "";
    if (liveUrl && !liveUrl.startsWith("http://") && !liveUrl.startsWith("https://")) {
      liveUrl = `https://${liveUrl}`;
    }

    // Store in internal backup store
    try {
      publishedSitesStore.set(safeName, {
        slug: safeName,
        title: rawName,
        html: fullHtml,
        css: css || "",
        js: js || "",
        createdAt: new Date().toISOString(),
      });
    } catch {
      // non-fatal
    }

    return NextResponse.json({
      success: true,
      data: {
        url: liveUrl,
        id: vercelData.id,
        name: vercelData.name,
        readyState: vercelData.readyState,
        message: "Site deployed successfully to Vercel!",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
