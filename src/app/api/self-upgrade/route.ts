// ============================================
// Autonomous "Mini-Antigravity" Multi-File Self-Upgrade API
// POST /api/self-upgrade
// - Repo Tree Scanner + Multi-File Planner
// - Token-saving SEARCH/REPLACE & CREATE_FILE Engine
// - Atomic Multi-File GitHub Commit (Git Data API)
// - Free Model Fallback Chain: Gemini (3.8-flash -> 3.5-flash-lite, multi-key rotation) -> Groq -> OpenRouter
// ============================================

import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cleanEnv(val?: string): string {
  return (val ?? "").trim().replace(/^["']+|["']+$/g, "");
}

export interface PatchHunk {
  search: string;
  replace: string;
}

export type UpgradeOperation =
  | { type: "patch"; path: string; patches: PatchHunk[] }
  | { type: "create"; path: string; content: string };

export interface PreparedFileChange {
  path: string;
  type: "patch" | "create";
  originalCode: string;
  upgradedCode: string;
  patches?: PatchHunk[];
  patchErrors?: string[];
}

// ─── Free Coding LLM Fallback Chain ──────────────────────────────────────────
async function callCodingLLM(
  systemPrompt: string,
  userPrompt: string
): Promise<{ text: string; modelUsed: string }> {
  const geminiKeys = cleanEnv(process.env.GEMINI_API_KEY)
    .split(",")
    .map((k) => cleanEnv(k))
    .filter(Boolean);
  const groqKey = cleanEnv(process.env.GROQ_API_KEY);
  const openRouterKey = cleanEnv(process.env.OPENROUTER_API_KEY);

  const geminiModels = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];

  if (geminiKeys.length > 0) {
    for (const model of geminiModels) {
      for (const apiKey of geminiKeys) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
              apiKey
            )}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                generationConfig: {
                  temperature: 0.2,
                  maxOutputTokens: 8192,
                  responseMimeType: "application/json",
                },
              }),
              signal: AbortSignal.timeout(25000),
            }
          );

          if (res.status === 429) {
            // Rate-limited on this key; rotate to next key
            continue;
          }

          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text =
              data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
            if (text.trim()) {
              return { text: text.trim(), modelUsed: `gemini:${model}` };
            }
          }
        } catch {
          // try next key / model in fallback chain
        }
      }
    }
  }

  if (groqKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content || "";
        if (text.trim()) return { text: text.trim(), modelUsed: "groq:llama-3.3-70b" };
      }
    } catch {
      // fall through
    }
  }

  if (openRouterKey) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: "qwen/qwen-2.5-coder-32b-instruct:free",
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content || "";
        if (text.trim()) return { text: text.trim(), modelUsed: "openrouter:qwen-coder-free" };
      }
    } catch {
      // fall through
    }
  }

  throw new Error(
    "All free coding models (Gemini, Groq, OpenRouter) failed or hit rate limits. Please try again shortly."
  );
}

// ─── Safe SEARCH / REPLACE with whitespace-tolerant fallback ─────────────────
function applyPatchesSafely(
  original: string,
  patches: PatchHunk[]
): { updated: string; errors: string[] } {
  let content = original;
  const errors: string[] = [];

  for (let i = 0; i < patches.length; i++) {
    const { search, replace } = patches[i];
    if (!search) continue;

    // 1. Exact match
    if (content.includes(search)) {
      content = content.replace(search, replace);
      continue;
    }

    // 2. Normalized CRLF -> LF exact match
    const normContent = content.replace(/\r\n/g, "\n");
    const normSearch = search.replace(/\r\n/g, "\n");
    if (normContent.includes(normSearch)) {
      content = normContent.replace(normSearch, replace.replace(/\r\n/g, "\n"));
      continue;
    }

    // 3. Trimmed line-by-line tolerant match
    const contentLines = normContent.split("\n");
    const searchLines = normSearch.split("\n").map((l) => l.trim());
    while (searchLines.length > 0 && searchLines[0] === "") searchLines.shift();
    while (searchLines.length > 0 && searchLines[searchLines.length - 1] === "") searchLines.pop();

    let matchedStart = -1;
    if (searchLines.length > 0) {
      for (let idx = 0; idx <= contentLines.length - searchLines.length; idx++) {
        let allMatch = true;
        for (let j = 0; j < searchLines.length; j++) {
          if (contentLines[idx + j].trim() !== searchLines[j]) {
            allMatch = false;
            break;
          }
        }
        if (allMatch) {
          matchedStart = idx;
          break;
        }
      }
    }

    if (matchedStart !== -1) {
      const before = contentLines.slice(0, matchedStart);
      const after = contentLines.slice(matchedStart + searchLines.length);
      content = [...before, replace.replace(/\r\n/g, "\n"), ...after].join("\n");
    } else {
      errors.push(`Patch #${i + 1} search block not found in file.`);
    }
  }

  return { updated: content, errors };
}

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first !== -1 && last > first) {
    return cleaned.slice(first, last + 1);
  }
  return cleaned;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "verify" | "preview" | "commit";
      adminSecret?: string;
      instruction?: string;
      buildErrorLog?: string;
      hintFilePath?: string;
      summary?: string;
      files?: Array<{ path: string; content: string }>;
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
            "GitHub integration is not configured. Set GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO in environment variables.",
        },
        { status: 500 }
      );
    }

    const repoBase = `https://api.github.com/repos/${encodeURIComponent(
      githubOwner
    )}/${encodeURIComponent(githubRepo)}`;

    const githubHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    };

    // ─── ACTION: PREVIEW (Autonomous Repo Scan + Multi-File Plan + Patch) ────
    if (body.action === "preview") {
      const instruction = (body.instruction || "").trim();
      const buildErrorLog = (body.buildErrorLog || "").trim();
      const hintFilePath = (body.hintFilePath || "").trim();

      if (!instruction && !buildErrorLog) {
        return NextResponse.json(
          { success: false, error: "Provide a feature request or paste a build error log." },
          { status: 400 }
        );
      }

      const executionLogs: string[] = [];

      // 1. Scan repository file tree
      const treeRes = await fetch(`${repoBase}/git/trees/main?recursive=1`, {
        method: "GET",
        headers: githubHeaders,
        cache: "no-store",
      });

      if (!treeRes.ok) {
        const errText = await treeRes.text().catch(() => "");
        return NextResponse.json(
          { success: false, error: `GitHub tree scan failed (${treeRes.status}): ${errText.slice(0, 180)}` },
          { status: treeRes.status }
        );
      }

      const treeData = (await treeRes.json()) as {
        tree?: Array<{ path?: string; type?: string }>;
      };

      const allFiles = (treeData.tree || [])
        .filter(
          (item) =>
            item.type === "blob" &&
            item.path &&
            (item.path.startsWith("src/") || item.path === "package.json") &&
            !item.path.includes("node_modules")
        )
        .map((item) => item.path as string);

      executionLogs.push(`Scanned Repo: ${allFiles.length} source files indexed.`);

      // 2. Ask AI to select 1–4 relevant existing files to inspect
      const selectorPrompt = `User Request: ${instruction || "Fix the pasted build error cleanly."}
${buildErrorLog ? `\nBuild Error Log:\n${buildErrorLog.slice(0, 2000)}` : ""}
${hintFilePath ? `\nOptional File Hint: ${hintFilePath}` : ""}

Repository Files:
${allFiles.join("\n")}

Select 1 to 4 existing files from the list above that MUST be read to implement this change or fix the error.
Return ONLY raw JSON: { "filesToRead": ["src/..."] }`;

      const selectRes = await callCodingLLM(
        "You are a senior repository navigator. Output valid JSON only.",
        selectorPrompt
      );

      let filesToRead: string[] = [];
      try {
        const parsed = JSON.parse(extractJsonObject(selectRes.text)) as {
          filesToRead?: string[];
        };
        if (Array.isArray(parsed.filesToRead)) {
          filesToRead = parsed.filesToRead
            .filter((p) => allFiles.includes(p))
            .slice(0, 4);
        }
      } catch {
        // fallback to hintFilePath if provided
      }
      if (filesToRead.length === 0 && hintFilePath && allFiles.includes(hintFilePath)) {
        filesToRead = [hintFilePath];
      }

      executionLogs.push(
        `Reading Files (${filesToRead.length}): ${filesToRead.join(", ") || "none (creating new files)"}`
      );

      // 3. Fetch contents of selected files from GitHub
      const fileContents: Record<string, string> = {};
      await Promise.all(
        filesToRead.map(async (fPath) => {
          const encodedPath = fPath.split("/").map(encodeURIComponent).join("/");
          const fRes = await fetch(`${repoBase}/contents/${encodedPath}?ref=main`, {
            method: "GET",
            headers: githubHeaders,
            cache: "no-store",
          });
          if (fRes.ok) {
            const fJson = (await fRes.json()) as { content?: string };
            if (fJson.content) {
              fileContents[fPath] = Buffer.from(
                fJson.content.replace(/\n/g, ""),
                "base64"
              ).toString("utf8");
            }
          }
        })
      );

      // 4. Generate token-saving SEARCH/REPLACE patches & CREATE_FILE operations
      const filesContext = Object.entries(fileContents)
        .map(([p, code]) => `=== FILE: ${p} ===\n${code}`)
        .join("\n\n");

      const patchPrompt = `Implement the following upgrade cleanly without breaking TypeScript types or existing features.

USER REQUEST:
${instruction || "Fix the pasted build error cleanly."}
${buildErrorLog ? `\nBUILD ERROR LOG:\n${buildErrorLog.slice(0, 2500)}` : ""}

EXISTING FILE CONTENTS:
${filesContext || "(No existing files selected — create new file(s) as needed.)"}

RULES:
1. For existing files, ALWAYS use "patch" with exact SEARCH / REPLACE blocks (never rewrite the whole file).
2. Copy the "search" string verbatim from the existing file content above, including enough surrounding lines to be unique.
3. For brand-new files, use "create" with the complete file "content".
4. Return ONLY valid JSON matching this exact shape:
{
  "plan": "Clear 1-2 sentence explanation of the architectural changes",
  "summary": "short 4-8 word git commit summary",
  "operations": [
    {
      "type": "patch",
      "path": "src/...",
      "patches": [{ "search": "exact existing snippet", "replace": "new snippet" }]
    },
    {
      "type": "create",
      "path": "src/...",
      "content": "full new file code"
    }
  ]
}`;

      const patchRes = await callCodingLLM(
        "You are Mini-Antigravity, an expert Next.js & TypeScript multi-file coding agent. Output valid JSON only.",
        patchPrompt
      );

      const parsedPlan = JSON.parse(extractJsonObject(patchRes.text)) as {
        plan?: string;
        summary?: string;
        operations?: UpgradeOperation[];
      };

      const operations = Array.isArray(parsedPlan.operations) ? parsedPlan.operations : [];
      if (operations.length === 0) {
        return NextResponse.json(
          { success: false, error: "AI returned zero file operations. Please refine your prompt." },
          { status: 500 }
        );
      }

      const modifiedFiles: PreparedFileChange[] = [];
      for (const op of operations) {
        const cleanPath = (op.path || "").trim().replace(/^\/+/, "");
        if (!cleanPath) continue;

        if (op.type === "create") {
          modifiedFiles.push({
            path: cleanPath,
            type: "create",
            originalCode: "",
            upgradedCode: op.content || "",
          });
        } else if (op.type === "patch") {
          const orig = fileContents[cleanPath] || "";
          const { updated, errors } = applyPatchesSafely(orig, op.patches || []);
          modifiedFiles.push({
            path: cleanPath,
            type: "patch",
            originalCode: orig,
            upgradedCode: updated,
            patches: op.patches || [],
            patchErrors: errors.length > 0 ? errors : undefined,
          });
        }
      }

      executionLogs.push(
        `Applying Patches (${patchRes.modelUsed}): ${modifiedFiles.length} file(s) staged.`
      );

      return NextResponse.json({
        success: true,
        plan: parsedPlan.plan || instruction,
        summary: parsedPlan.summary || "multi-file self-upgrade",
        modelUsed: patchRes.modelUsed,
        executionLogs,
        modifiedFiles,
      });
    }

    // ─── ACTION: COMMIT (Atomic Multi-File GitHub Commit via Git Data API) ───
    if (body.action === "commit") {
      const files = Array.isArray(body.files) ? body.files : [];
      const shortSummary = (body.summary || "multi-file self-upgrade").trim().slice(0, 72);

      if (files.length === 0) {
        return NextResponse.json(
          { success: false, error: "No files provided to commit." },
          { status: 400 }
        );
      }

      // 1. Get current main ref
      const refRes = await fetch(`${repoBase}/git/ref/heads/main`, {
        method: "GET",
        headers: githubHeaders,
        cache: "no-store",
      });
      if (!refRes.ok) {
        throw new Error(`Failed to fetch main branch ref (${refRes.status})`);
      }
      const refJson = (await refRes.json()) as { object?: { sha?: string } };
      const baseCommitSha = refJson.object?.sha || "";

      // 2. Get base tree SHA
      const commitRes = await fetch(`${repoBase}/git/commits/${baseCommitSha}`, {
        method: "GET",
        headers: githubHeaders,
        cache: "no-store",
      });
      if (!commitRes.ok) {
        throw new Error(`Failed to fetch base commit (${commitRes.status})`);
      }
      const commitJson = (await commitRes.json()) as { tree?: { sha?: string } };
      const baseTreeSha = commitJson.tree?.sha || "";

      // 3. Create blobs for all modified/created files
      const treeItems = await Promise.all(
        files.map(async (file) => {
          const blobRes = await fetch(`${repoBase}/git/blobs`, {
            method: "POST",
            headers: githubHeaders,
            body: JSON.stringify({
              content: Buffer.from(file.content, "utf8").toString("base64"),
              encoding: "base64",
            }),
          });
          if (!blobRes.ok) {
            throw new Error(`Failed to create blob for ${file.path} (${blobRes.status})`);
          }
          const blobJson = (await blobRes.json()) as { sha: string };
          return {
            path: file.path.replace(/^\/+/, ""),
            mode: "100644",
            type: "blob",
            sha: blobJson.sha,
          };
        })
      );

      // 4. Create new tree
      const newTreeRes = await fetch(`${repoBase}/git/trees`, {
        method: "POST",
        headers: githubHeaders,
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeItems,
        }),
      });
      if (!newTreeRes.ok) {
        throw new Error(`Failed to create Git tree (${newTreeRes.status})`);
      }
      const newTreeJson = (await newTreeRes.json()) as { sha: string };

      // 5. Create atomic commit
      const newCommitRes = await fetch(`${repoBase}/git/commits`, {
        method: "POST",
        headers: githubHeaders,
        body: JSON.stringify({
          message: `chore(self-upgrade): ${shortSummary}`,
          tree: newTreeJson.sha,
          parents: [baseCommitSha],
        }),
      });
      if (!newCommitRes.ok) {
        throw new Error(`Failed to create Git commit (${newCommitRes.status})`);
      }
      const newCommitJson = (await newCommitRes.json()) as {
        sha: string;
        html_url?: string;
      };

      // 6. Update refs/heads/main
      const updateRefRes = await fetch(`${repoBase}/git/refs/heads/main`, {
        method: "PATCH",
        headers: githubHeaders,
        body: JSON.stringify({
          sha: newCommitJson.sha,
        }),
      });
      if (!updateRefRes.ok) {
        throw new Error(`Failed to update main branch ref (${updateRefRes.status})`);
      }

      return NextResponse.json({
        success: true,
        commitSha: newCommitJson.sha,
        commitUrl:
          newCommitJson.html_url ||
          `https://github.com/${githubOwner}/${githubRepo}/commit/${newCommitJson.sha}`,
        filesCount: files.length,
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
