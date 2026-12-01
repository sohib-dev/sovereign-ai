// ============================================
// Admin-Only Self-Upgrade API — POST /api/self-upgrade
// Powered by GitHub REST API + Gemini, strictly gated by ADMIN_SECRET
// ============================================

import { NextResponse } from "next/server";
import { chatWithGemini } from "@/lib/ai/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cleanEnv(val?: string): string {
  return (val ?? "").trim().replace(/^["']+|["']+$/g, "");
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "verify" | "preview" | "commit";
      adminSecret?: string;
      filePath?: string;
      instruction?: string;
      upgradedCode?: string;
      sha?: string;
      summary?: string;
    };

    const expectedSecret = cleanEnv(process.env.ADMIN_SECRET);
    const providedSecret = (body.adminSecret || "").trim();

    if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid or missing ADMIN_SECRET." },
        { status: 401 }
      );
    }

    if (body.action === "verify") {
      return NextResponse.json({ success: true });
    }

    const githubToken = cleanEnv(process.env.GITHUB_TOKEN);
    const githubOwner = cleanEnv(process.env.GITHUB_OWNER);
    const githubRepo = cleanEnv(process.env.GITHUB_REPO);

    if (!githubToken || !githubOwner || !githubRepo) {
      return NextResponse.json(
        {
          success: false,
          error:
            "GitHub integration is not configured. Set GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO in Vercel environment variables.",
        },
        { status: 500 }
      );
    }

    const filePath = (body.filePath || "").trim().replace(/^\/+/, "");
    if (!filePath) {
      return NextResponse.json(
        { success: false, error: "filePath is required." },
        { status: 400 }
      );
    }

    const githubUrl = `https://api.github.com/repos/${encodeURIComponent(
      githubOwner
    )}/${encodeURIComponent(githubRepo)}/contents/${filePath
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    const githubHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    };

    if (body.action === "preview") {
      const instruction = (body.instruction || "").trim();
      if (!instruction) {
        return NextResponse.json(
          { success: false, error: "Upgrade instruction is required." },
          { status: 400 }
        );
      }

      const ghRes = await fetch(githubUrl, {
        method: "GET",
        headers: githubHeaders,
        cache: "no-store",
      });

      if (!ghRes.ok) {
        const errText = await ghRes.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `GitHub fetch failed (${ghRes.status}): ${errText.slice(0, 200)}`,
          },
          { status: ghRes.status }
        );
      }

      const ghData = (await ghRes.json()) as {
        content?: string;
        sha?: string;
        encoding?: string;
      };

      const originalCode = ghData.content
        ? Buffer.from(ghData.content.replace(/\n/g, ""), "base64").toString("utf8")
        : "";
      const sha = ghData.sha || "";

      const prompt = `You are a senior TypeScript & Next.js architect upgrading "${filePath}" for Sovereign AI.
Apply the user's requested upgrade cleanly without breaking existing TypeScript types, imports, or functionality.

USER UPGRADE REQUEST:
${instruction}

CURRENT FILE CONTENT (${filePath}):
\`\`\`
${originalCode}
\`\`\`

Return ONLY a valid JSON object with this exact shape (no markdown code fences around the JSON):
{
  "summary": "Short 5-10 word commit summary of the upgrade",
  "upgradedCode": "THE COMPLETE UPDATED FILE SOURCE CODE"
}`;

      const aiReply = await chatWithGemini(
        [{ role: "user", content: prompt }],
        "You are a precise code upgrade engine. Output valid JSON only.",
        undefined,
        false
      );

      let summary = instruction.slice(0, 60);
      let upgradedCode = "";

      const jsonMatch = aiReply.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]) as {
            summary?: string;
            upgradedCode?: string;
          };
          if (parsed.summary) summary = parsed.summary.trim();
          if (parsed.upgradedCode) upgradedCode = parsed.upgradedCode;
        } catch {
          // fallback below
        }
      }

      if (!upgradedCode) {
        return NextResponse.json(
          {
            success: false,
            error: "Gemini could not produce a valid upgraded file. Please refine your prompt and try again.",
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        originalCode,
        upgradedCode,
        sha,
        summary,
      });
    }

    if (body.action === "commit") {
      const upgradedCode = body.upgradedCode || "";
      const sha = (body.sha || "").trim();
      const shortSummary = (body.summary || "self-upgrade").trim().slice(0, 72);

      if (!upgradedCode || !sha) {
        return NextResponse.json(
          { success: false, error: "upgradedCode and sha are required to commit." },
          { status: 400 }
        );
      }

      const encodedContent = Buffer.from(upgradedCode, "utf8").toString("base64");
      const putRes = await fetch(githubUrl, {
        method: "PUT",
        headers: githubHeaders,
        body: JSON.stringify({
          message: `chore(self-upgrade): ${shortSummary}`,
          content: encodedContent,
          sha,
          branch: "main",
        }),
      });

      const putData = (await putRes.json().catch(() => ({}))) as {
        commit?: { sha?: string; html_url?: string };
        content?: { html_url?: string };
        message?: string;
      };

      if (!putRes.ok) {
        return NextResponse.json(
          {
            success: false,
            error: `GitHub commit failed (${putRes.status}): ${putData.message || "Unknown error"}`,
          },
          { status: putRes.status }
        );
      }

      return NextResponse.json({
        success: true,
        commitSha: putData.commit?.sha || "",
        commitUrl: putData.commit?.html_url || "",
        fileUrl: putData.content?.html_url || "",
      });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action. Use 'verify', 'preview', or 'commit'." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/self-upgrade] Error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Self-upgrade failed.",
      },
      { status: 500 }
    );
  }
}
