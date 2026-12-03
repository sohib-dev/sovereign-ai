// ============================================
// Self-Upgrade Studio API
// POST /api/self-upgrade
// - action: "list_files" -> GitHub Git Trees API (recursive=1), filtered to editable code files
// - action: "preview"    -> Fetch 1-3 selected files (+ SHA), LLM strict JSON { summary, edits },
//                           reject lazy truncation, apply & verify patches in memory
// - action: "create_pr"  -> Create branch self-upgrade-<timestamp> from default branch (main),
//                           commit UTF-8 base64 files with latest SHA, open GitHub PR targeting main
// ============================================

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  checkRateLimit,
  validateInputLength,
  sanitizeApiError,
  MAX_CODE_PAYLOAD_CHARS,
} from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cleanEnv(val?: string): string {
  return (val ?? "").trim().replace(/^["']+|["']+$/g, "");
}

export interface PatchHunk {
  search: string;
  replace: string;
}

export interface RawLLMEdit {
  file?: string;
  find?: string;
  replace?: string;
}

export interface PreparedFileChange {
  path: string;
  sha: string;
  type: "patch";
  originalCode: string;
  upgradedCode: string;
  patches: PatchHunk[];
}

// ─── Editable File Filtering ─────────────────────────────────────────────────
const IGNORED_PATH_SEGMENTS = [
  "node_modules/",
  ".next/",
  ".git/",
  ".vercel/",
  "dist/",
  "build/",
  "coverage/",
  "out/",
];

const IGNORED_EXACT_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "tsconfig.tsbuildinfo",
]);

const IGNORED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".bmp",
  ".tiff",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".mp3",
  ".mp4",
  ".wav",
  ".ogg",
  ".webm",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".map",
  ".lock",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".css",
  ".scss",
  ".json",
  ".md",
  ".sql",
  ".prisma",
  ".html",
  ".yml",
  ".yaml",
]);

const PROTECTED_FOLDER_NAMES = new Set(["auth", "supabase", "self-upgrade"]);

function isProtectedRepoPath(filePath: string): boolean {
  const norm = filePath.trim().replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
  if (!norm || norm.includes("..")) return true;

  const segments = norm.split("/").filter(Boolean);
  const baseName = segments[segments.length - 1] || "";

  // Protected root/config/secret files
  if (
    baseName.startsWith(".env") ||
    baseName === "package.json" ||
    baseName === "package-lock.json" ||
    baseName.startsWith("next.config.") ||
    baseName.startsWith("middleware.")
  ) {
    return true;
  }

  // Any file inside auth, supabase, or self-upgrade folders
  if (segments.some((seg) => PROTECTED_FOLDER_NAMES.has(seg))) {
    return true;
  }

  return false;
}

function sanitizeErrorMessage(raw: string): string {
  let msg = (raw || "").split(/\r?\n/)[0].trim();
  // Strip stack-trace markers if any
  msg = msg.replace(/\s+at\s+\S+\s*\([^)]+\)/g, "");
  // Redact common API keys / tokens / bearer headers
  msg = msg
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\b(ghp|gho|ghu|ghs|ghr|github_pat|AIza|gsk|sk|vcp)_[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_TOKEN]");

  if (!msg) return "An unexpected error occurred.";
  return msg.slice(0, 240);
}

function isEditableRepoFile(filePath: string): boolean {
  const normalized = filePath.trim();
  if (!normalized || isProtectedRepoPath(normalized)) return false;

  const lower = normalized.toLowerCase();
  if (IGNORED_PATH_SEGMENTS.some((seg) => lower.includes(seg))) return false;

  const baseName = lower.split("/").pop() || "";
  if (IGNORED_EXACT_FILES.has(baseName)) return false;

  const dotIdx = baseName.lastIndexOf(".");
  const ext = dotIdx !== -1 ? baseName.slice(dotIdx) : "";
  if (ext && IGNORED_EXTENSIONS.has(ext)) return false;
  if (ext && ALLOWED_EXTENSIONS.has(ext)) return true;

  return false;
}

// ─── GitHub Error Formatter ──────────────────────────────────────────────────
async function formatGitHubError(res: Response, context: string): Promise<string> {
  let apiMessage = "";
  try {
    const data = (await res.json()) as { message?: string; errors?: Array<{ message?: string }> };
    apiMessage = data?.message || "";
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
      const extra = data.errors.map((e) => e.message).filter(Boolean).join("; ");
      if (extra) apiMessage = `${apiMessage} (${extra})`;
    }
  } catch {
    apiMessage = await res.text().catch(() => "");
  }

  const remaining = res.headers.get("x-ratelimit-remaining");
  const reset = res.headers.get("x-ratelimit-reset");

  if (res.status === 401) {
    return `${context}: GitHub authentication failed (401).`;
  }
  if (res.status === 403) {
    if (remaining === "0" && reset) {
      const resetDate = new Date(Number(reset) * 1000).toLocaleTimeString();
      return `${context}: GitHub API rate limit exceeded (403). Resets at ${resetDate}.`;
    }
    return sanitizeErrorMessage(
      `${context}: GitHub permission denied (403). Ensure your token has Contents and Pull Requests read/write permissions. ${apiMessage}`
    );
  }
  if (res.status === 404) {
    return sanitizeErrorMessage(
      `${context}: Repository, branch, or file not found on GitHub (404). ${apiMessage}`
    );
  }
  if (res.status === 422) {
    return sanitizeErrorMessage(
      `${context}: GitHub validation error (422): ${apiMessage || "Invalid branch, SHA, or PR payload."}`
    );
  }
  return sanitizeErrorMessage(
    `${context}: GitHub API error (${res.status}): ${apiMessage || "Unknown error."}`
  );
}

// ─── Lazy Truncation Detector ────────────────────────────────────────────────
const TRUNCATION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\/\/\s*\.\.\.\s*(rest|remaining|existing|more|unchanged|omitted)/i,
    reason: "Contains '// ...rest of code' truncation placeholder",
  },
  {
    pattern: /\/\*\s*\.\.\.\s*(rest|remaining|existing|more|unchanged|omitted)[\s\S]*?\*\//i,
    reason: "Contains '/* ...rest of code */' truncation placeholder",
  },
  {
    pattern: /\{\s*\/\*\s*\.\.\.\s*(rest|remaining|existing|more|unchanged|omitted)[\s\S]*?\*\/\s*\}/i,
    reason: "Contains JSX '{/* ...rest */}' truncation placeholder",
  },
  {
    pattern: /^\s*\/\/\s*\.\.\.\s*$/m,
    reason: "Contains standalone '// ...' placeholder line",
  },
  {
    pattern: /^\s*\/\/\s*existing code\s*$/im,
    reason: "Contains '// existing code' placeholder",
  },
];

function detectLazyTruncation(snippet: string): string | null {
  for (const { pattern, reason } of TRUNCATION_PATTERNS) {
    if (pattern.test(snippet)) {
      return reason;
    }
  }
  return null;
}

// ─── Coding LLM Fallback Chain ───────────────────────────────────────────────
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

  const envModel = cleanEnv(process.env.GEMINI_MODEL);
  const geminiModels = Array.from(
    new Set([envModel, "gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"].filter(Boolean))
  );

  const failureReasons: string[] = [];

  if (geminiKeys.length > 0) {
    for (const model of geminiModels) {
      for (let kIdx = 0; kIdx < geminiKeys.length; kIdx++) {
        const apiKey = geminiKeys[kIdx];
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
                  temperature: 0.15,
                  maxOutputTokens: 16384,
                  responseMimeType: "application/json",
                },
              }),
              signal: AbortSignal.timeout(40000),
            }
          );

          if (res.status === 429) {
            failureReasons.push(`${model} (key #${kIdx + 1}): rate limited (429)`);
            continue;
          }

          if (!res.ok) {
            const errBody = await res.text().catch(() => "");
            failureReasons.push(`${model}: HTTP ${res.status} ${errBody.slice(0, 120)}`);
            continue;
          }

          const data = (await res.json()) as {
            candidates?: Array<{
              finishReason?: string;
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          const text =
            data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
          if (text.trim()) {
            return { text: text.trim(), modelUsed: `gemini:${model}` };
          }
          failureReasons.push(
            `${model}: empty response (finishReason: ${data?.candidates?.[0]?.finishReason || "unknown"})`
          );
        } catch (err) {
          failureReasons.push(
            `${model}: ${err instanceof Error ? err.message : "request failed"}`
          );
        }
      }
    }
  } else {
    failureReasons.push("GEMINI_API_KEY is not configured");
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
          temperature: 0.15,
          max_tokens: 8192,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(35000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content || "";
        if (text.trim()) return { text: text.trim(), modelUsed: "groq:llama-3.3-70b" };
        failureReasons.push("groq: empty response");
      } else {
        const errBody = await res.text().catch(() => "");
        failureReasons.push(`groq: HTTP ${res.status} ${errBody.slice(0, 120)}`);
      }
    } catch (err) {
      failureReasons.push(`groq: ${err instanceof Error ? err.message : "request failed"}`);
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
          temperature: 0.15,
          max_tokens: 8192,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(35000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content || "";
        if (text.trim()) return { text: text.trim(), modelUsed: "openrouter:qwen-coder-free" };
        failureReasons.push("openrouter: empty response");
      } else {
        const errBody = await res.text().catch(() => "");
        failureReasons.push(`openrouter: HTTP ${res.status} ${errBody.slice(0, 120)}`);
      }
    } catch (err) {
      failureReasons.push(`openrouter: ${err instanceof Error ? err.message : "request failed"}`);
    }
  }

  throw new Error(
    sanitizeErrorMessage(
      `All coding models failed: ${failureReasons.slice(0, 4).join(" | ")}`
    )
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
    if (!search) {
      errors.push(`Edit #${i + 1} has an empty 'find' snippet.`);
      continue;
    }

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
      const preview = search.trim().split("\n")[0].slice(0, 70);
      errors.push(`Edit #${i + 1} 'find' snippet did not match ("${preview}...")`);
    }
  }

  return { updated: content, errors };
}

function stripCodeFencesAndExtractJson(raw: string): string {
  const withoutFences = raw
    .trim()
    .replace(/^```(?:json|JSON)?\s*\r?\n?/g, "")
    .replace(/\r?\n?\s*```\s*$/g, "")
    .trim();

  const first = withoutFences.indexOf("{");
  const last = withoutFences.lastIndexOf("}");
  if (first !== -1 && last > first) {
    return withoutFences.slice(first, last + 1);
  }
  return withoutFences;
}

async function verifyOwnerSession(): Promise<
  | { ok: true; email: string }
  | { ok: false; response: NextResponse }
> {
  const adminEmail = cleanEnv(process.env.ADMIN_EMAIL).toLowerCase();
  if (!adminEmail) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Forbidden: Owner access is not configured." },
        { status: 403 }
      ),
    };
  }

  const session = await getServerSession(authOptions);
  const userEmail = (session?.user?.email || "").trim().toLowerCase();

  if (!userEmail) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Unauthorized: Please sign in to access Self-Upgrade." },
        { status: 401 }
      ),
    };
  }

  if (userEmail !== adminEmail) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Forbidden: Owner account required." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, email: userEmail };
}

export async function GET() {
  try {
    const ownerCheck = await verifyOwnerSession();
    if (!ownerCheck.ok) {
      return ownerCheck.response;
    }

    return NextResponse.json({
      success: true,
      authorized: true,
      email: ownerCheck.email,
    });
  } catch (err) {
    console.error("[GET /api/self-upgrade] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to verify owner session." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ownerCheck = await verifyOwnerSession();
    if (!ownerCheck.ok) {
      return ownerCheck.response;
    }

    const rateLimited = checkRateLimit(req, "self-upgrade", ownerCheck.email);
    if (rateLimited) return rateLimited;

    const body = (await req.json()) as {
      action?: "verify" | "list_files" | "preview" | "create_pr";
      adminSecret?: string;
      selectedFiles?: string[];
      instruction?: string;
      buildErrorLog?: string;
      summary?: string;
      files?: Array<{ path: string; content: string; sha?: string }>;
    };

    const expectedSecret = cleanEnv(process.env.ADMIN_SECRET);
    const providedSecret = (body.adminSecret || "").trim();

    if (!expectedSecret) {
      return NextResponse.json(
        { success: false, error: "Server configuration error: Admin access is not configured." },
        { status: 500 }
      );
    }

    if (!providedSecret || providedSecret !== expectedSecret) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid admin access key." },
        { status: 401 }
      );
    }

    if (body.action === "verify") {
      return NextResponse.json({ success: true });
    }

    const githubToken = cleanEnv(process.env.GITHUB_TOKEN);
    const githubOwner = cleanEnv(process.env.GITHUB_OWNER);
    const githubRepo = cleanEnv(process.env.GITHUB_REPO);
    const defaultBranch = cleanEnv(process.env.GITHUB_BRANCH) || "main";

    if (!githubToken || !githubOwner || !githubRepo) {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration error: GitHub repository integration is incomplete.",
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

    // ─── ACTION: LIST_FILES (GitHub Git Trees API recursive=1) ───────────────
    if (body.action === "list_files") {
      const treeRes = await fetch(
        `${repoBase}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
        {
          method: "GET",
          headers: githubHeaders,
          cache: "no-store",
        }
      );

      if (!treeRes.ok) {
        const msg = await formatGitHubError(treeRes, "Repo tree load failed");
        return NextResponse.json({ success: false, error: msg }, { status: treeRes.status });
      }

      const treeData = (await treeRes.json()) as {
        truncated?: boolean;
        tree?: Array<{ path?: string; type?: string }>;
      };

      const editableFiles = (treeData.tree || [])
        .filter((item) => item.type === "blob" && item.path && isEditableRepoFile(item.path))
        .map((item) => item.path as string)
        .sort((a, b) => {
          const aSrc = a.startsWith("src/") ? 0 : 1;
          const bSrc = b.startsWith("src/") ? 0 : 1;
          if (aSrc !== bSrc) return aSrc - bSrc;
          return a.localeCompare(b);
        });

      return NextResponse.json({
        success: true,
        branch: defaultBranch,
        truncated: Boolean(treeData.truncated),
        files: editableFiles,
      });
    }

    // ─── ACTION: PREVIEW (Step 1: Fetch 1-3 Selected Files + Strict JSON Plan & Diff) ───
    if (body.action === "preview") {
      const instruction = (body.instruction || "").trim();
      const buildErrorLog = (body.buildErrorLog || "").trim();
      const selectedFiles = Array.isArray(body.selectedFiles)
        ? Array.from(
            new Set(
              body.selectedFiles
                .map((p) => (p || "").trim().replace(/^\/+/, ""))
                .filter(Boolean)
            )
          )
        : [];

      if (selectedFiles.length === 0 || selectedFiles.length > 3) {
        return NextResponse.json(
          {
            success: false,
            error: "Select between 1 and 3 target files before running Plan & Diff.",
          },
          { status: 400 }
        );
      }

      const blockedSelected = selectedFiles.find((f) => isProtectedRepoPath(f));
      if (blockedSelected) {
        return NextResponse.json(
          {
            success: false,
            error: `Forbidden: '${blockedSelected}' is a protected file and cannot be read or modified.`,
          },
          { status: 403 }
        );
      }

      if (!instruction && !buildErrorLog) {
        return NextResponse.json(
          { success: false, error: "Provide an upgrade prompt or paste a build error log." },
          { status: 400 }
        );
      }

      const payloadLengthErr = validateInputLength(
        `${instruction}\n${buildErrorLog}`,
        MAX_CODE_PAYLOAD_CHARS,
        "Upgrade prompt and error log"
      );
      if (payloadLengthErr) return payloadLengthErr;

      const executionLogs: string[] = [
        `Target files (${selectedFiles.length}): ${selectedFiles.join(", ")}`,
      ];

      // 1. Fetch exact content + SHA of the 1-3 selected files from GitHub
      const fileContents: Record<string, string> = {};
      const fileShas: Record<string, string> = {};

      for (const fPath of selectedFiles) {
        const encodedPath = fPath.split("/").map(encodeURIComponent).join("/");
        const fRes = await fetch(
          `${repoBase}/contents/${encodedPath}?ref=${encodeURIComponent(defaultBranch)}`,
          {
            method: "GET",
            headers: githubHeaders,
            cache: "no-store",
          }
        );

        if (!fRes.ok) {
          const msg = await formatGitHubError(fRes, `Failed to fetch '${fPath}'`);
          return NextResponse.json({ success: false, error: msg }, { status: fRes.status });
        }

        const fJson = (await fRes.json()) as { content?: string; sha?: string; encoding?: string };
        if (!fJson.content || !fJson.sha) {
          return NextResponse.json(
            {
              success: false,
              error: `GitHub did not return file content or SHA for '${fPath}'.`,
            },
            { status: 422 }
          );
        }

        fileContents[fPath] = Buffer.from(
          fJson.content.replace(/\n/g, ""),
          "base64"
        ).toString("utf-8");
        fileShas[fPath] = fJson.sha;
      }

      executionLogs.push(`Fetched ${selectedFiles.length} file(s) & SHAs from '${defaultBranch}'.`);

      // 2. Call LLM with ONLY the selected files and force strict JSON
      const filesContext = selectedFiles
        .map((p) => `=== FILE: ${p} ===\n${fileContents[p]}`)
        .join("\n\n");

      const systemPrompt =
        "You are a senior Next.js & TypeScript engineer. Return strictly valid JSON only (no markdown fences, no commentary).";

      const patchPrompt = `Apply the requested change cleanly to the selected file(s) without breaking TypeScript types or existing functionality.

USER REQUEST:
${instruction || "Diagnose and fix the pasted build error cleanly."}
${buildErrorLog ? `\nBUILD ERROR LOG:\n${buildErrorLog.slice(0, 3000)}` : ""}

SELECTED FILE CONTENTS:
${filesContext}

STRICT RULES:
1. Only edit files from the SELECTED FILE CONTENTS above.
2. Each "find" string MUST be copied verbatim from the file content above, with enough surrounding lines to be unique.
3. NEVER use lazy truncation placeholders like "// ...rest of code", "/* ...rest */", or "// ...". Provide the complete replacement snippet for every edit block.
4. Output ONLY raw JSON matching this exact schema:
{
  "summary": "short explanation of changes",
  "edits": [
    { "file": "path/to/file", "find": "exact existing snippet", "replace": "new snippet" }
  ]
}`;

      const llmRes = await callCodingLLM(systemPrompt, patchPrompt);
      executionLogs.push(`LLM responded via ${llmRes.modelUsed}.`);

      // 3. Strip markdown code fences & parse strict JSON
      const cleanedJson = stripCodeFencesAndExtractJson(llmRes.text);
      let parsed: { summary?: string; edits?: RawLLMEdit[] };
      try {
        parsed = JSON.parse(cleanedJson) as { summary?: string; edits?: RawLLMEdit[] };
      } catch (err) {
        const parseErr = err instanceof Error ? err.message : "Invalid JSON";
        return NextResponse.json(
          {
            success: false,
            error: `LLM returned invalid JSON (${parseErr}). Preview: ${cleanedJson.slice(0, 180)}`,
          },
          { status: 422 }
        );
      }

      const rawEdits = Array.isArray(parsed.edits) ? parsed.edits : [];
      if (rawEdits.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Model returned zero edits. Try making your prompt more specific.",
          },
          { status: 422 }
        );
      }

      // 4. Validate edits (no unknown files, no lazy truncation) and group by file
      const patchesByFile: Record<string, PatchHunk[]> = {};
      for (let i = 0; i < rawEdits.length; i++) {
        const edit = rawEdits[i];
        const filePath = (edit.file || "").trim().replace(/^\/+/, "");
        const find = typeof edit.find === "string" ? edit.find : "";
        const replace = typeof edit.replace === "string" ? edit.replace : "";

        if (!filePath || isProtectedRepoPath(filePath)) {
          return NextResponse.json(
            {
              success: false,
              error: `Forbidden: Edit #${i + 1} targets '${filePath || "(empty)"}', which is protected.`,
            },
            { status: 403 }
          );
        }

        if (!selectedFiles.includes(filePath)) {
          return NextResponse.json(
            {
              success: false,
              error: `Edit #${i + 1} targets '${filePath || "(empty)"}', which is not in your selected files (${selectedFiles.join(", ")}).`,
            },
            { status: 422 }
          );
        }

        if (!find) {
          return NextResponse.json(
            {
              success: false,
              error: `Edit #${i + 1} for '${filePath}' has an empty 'find' snippet.`,
            },
            { status: 422 }
          );
        }

        const truncationReason = detectLazyTruncation(replace) || detectLazyTruncation(find);
        if (truncationReason) {
          return NextResponse.json(
            {
              success: false,
              error: `Rejected edit #${i + 1} in '${filePath}': ${truncationReason}.`,
            },
            { status: 422 }
          );
        }

        if (!patchesByFile[filePath]) {
          patchesByFile[filePath] = [];
        }
        patchesByFile[filePath].push({ search: find, replace });
      }

      // 5. Apply patches in memory and verify EVERY 'find' block matches cleanly
      const modifiedFiles: PreparedFileChange[] = [];
      const allPatchErrors: string[] = [];

      for (const [filePath, patches] of Object.entries(patchesByFile)) {
        const orig = fileContents[filePath];
        const { updated, errors } = applyPatchesSafely(orig, patches);
        if (errors.length > 0) {
          errors.forEach((e) => allPatchErrors.push(`${filePath}: ${e}`));
        } else {
          modifiedFiles.push({
            path: filePath,
            sha: fileShas[filePath],
            type: "patch",
            originalCode: orig,
            upgradedCode: updated,
            patches,
          });
        }
      }

      if (allPatchErrors.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Patch matching failed — no files were modified. ${allPatchErrors.join(" | ")}`,
          },
          { status: 422 }
        );
      }

      executionLogs.push(
        `Verified ${rawEdits.length} edit(s) across ${modifiedFiles.length} file(s). Ready for PR.`
      );

      return NextResponse.json({
        success: true,
        summary: (parsed.summary || instruction).trim(),
        modelUsed: llmRes.modelUsed,
        executionLogs,
        modifiedFiles,
      });
    }

    // ─── ACTION: CREATE_PR (Step 2: Branch -> UTF-8 Commit -> Open PR to main) ───
    if (body.action === "create_pr") {
      const files = Array.isArray(body.files) ? body.files : [];
      const shortSummary = (body.summary || "self-upgrade changes")
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, 72);

      if (files.length === 0) {
        return NextResponse.json(
          { success: false, error: "No patched files provided to create a Pull Request." },
          { status: 400 }
        );
      }

      const blockedCommitFile = files.find((f) => isProtectedRepoPath(f.path || ""));
      if (blockedCommitFile) {
        return NextResponse.json(
          {
            success: false,
            error: `Forbidden: '${blockedCommitFile.path}' is a protected file and cannot be modified.`,
          },
          { status: 403 }
        );
      }

      // a) Get base branch SHA and create new branch self-upgrade-<timestamp>
      const refRes = await fetch(
        `${repoBase}/git/ref/heads/${encodeURIComponent(defaultBranch)}`,
        {
          method: "GET",
          headers: githubHeaders,
          cache: "no-store",
        }
      );
      if (!refRes.ok) {
        const msg = await formatGitHubError(refRes, `Failed to read '${defaultBranch}' branch`);
        return NextResponse.json({ success: false, error: msg }, { status: refRes.status });
      }
      const refJson = (await refRes.json()) as { object?: { sha?: string } };
      const baseSha = refJson.object?.sha || "";
      if (!baseSha) {
        return NextResponse.json(
          { success: false, error: `Could not resolve HEAD SHA for branch '${defaultBranch}'.` },
          { status: 500 }
        );
      }

      const branchName = `self-upgrade-${Date.now()}`;
      const createBranchRes = await fetch(`${repoBase}/git/refs`, {
        method: "POST",
        headers: githubHeaders,
        body: JSON.stringify({
          ref: `refs/heads/${branchName}`,
          sha: baseSha,
        }),
      });
      if (!createBranchRes.ok) {
        const msg = await formatGitHubError(createBranchRes, `Failed to create branch '${branchName}'`);
        return NextResponse.json(
          { success: false, error: msg },
          { status: createBranchRes.status }
        );
      }

      // b) Commit patched files sequentially to the new branch with UTF-8 base64 + latest SHA
      for (const file of files) {
        const cleanPath = (file.path || "").trim().replace(/^\/+/, "");
        if (!cleanPath) continue;

        const encodedPath = cleanPath.split("/").map(encodeURIComponent).join("/");

        // Resolve latest SHA on the new branch (or use passed SHA if valid)
        let latestSha = (file.sha || "").trim();
        if (!latestSha) {
          const checkRes = await fetch(
            `${repoBase}/contents/${encodedPath}?ref=${encodeURIComponent(branchName)}`,
            {
              method: "GET",
              headers: githubHeaders,
              cache: "no-store",
            }
          );
          if (checkRes.ok) {
            const checkJson = (await checkRes.json()) as { sha?: string };
            latestSha = checkJson.sha || "";
          }
        }

        const putRes = await fetch(`${repoBase}/contents/${encodedPath}`, {
          method: "PUT",
          headers: githubHeaders,
          body: JSON.stringify({
            message: `chore(self-upgrade): ${shortSummary}`,
            content: Buffer.from(file.content, "utf-8").toString("base64"),
            sha: latestSha || undefined,
            branch: branchName,
          }),
        });

        if (!putRes.ok) {
          const msg = await formatGitHubError(putRes, `Failed to commit '${cleanPath}' to '${branchName}'`);
          return NextResponse.json({ success: false, error: msg }, { status: putRes.status });
        }
      }

      // c) Open Pull Request targeting main
      const prBody = [
        `### Self-Upgrade Summary`,
        shortSummary,
        "",
        `### Modified Files (${files.length})`,
        ...files.map((f) => `- \`${f.path}\``),
        "",
        `_Created via Sovereign AI Self-Upgrade Studio. Review the Vercel Preview deployment before merging into \`${defaultBranch}\`._`,
      ].join("\n");

      const prRes = await fetch(`${repoBase}/pulls`, {
        method: "POST",
        headers: githubHeaders,
        body: JSON.stringify({
          title: `Self-Upgrade: ${shortSummary}`,
          head: branchName,
          base: defaultBranch,
          body: prBody,
        }),
      });

      if (!prRes.ok) {
        const msg = await formatGitHubError(prRes, "Failed to open GitHub Pull Request");
        return NextResponse.json({ success: false, error: msg }, { status: prRes.status });
      }

      const prJson = (await prRes.json()) as {
        html_url?: string;
        number?: number;
      };

      return NextResponse.json({
        success: true,
        branchName,
        prNumber: prJson.number,
        prUrl:
          prJson.html_url ||
          `https://github.com/${githubOwner}/${githubRepo}/pulls`,
        filesCount: files.length,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Invalid action. Use 'verify', 'list_files', 'preview', or 'create_pr'.",
      },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/self-upgrade] Error:", err);
    return NextResponse.json(
      {
        success: false,
        error: sanitizeApiError(err, "Self-upgrade request failed."),
      },
      { status: 500 }
    );
  }
}
