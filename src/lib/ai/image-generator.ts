// ============================================
// Shared Serverless Visual Generation Engine
// 1. Translates Hindi/Hinglish/multilingual prompts into clean English prompts
// 2. Primary (when configured): Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
// 3. Secondary: Google GenAI (GEMINI_API_KEY) / optional Hugging Face FLUX.1-schnell
// 4. Fallback: Pollinations.ai (with 503/429 retries) -> Stylized Fallback SVG
// ============================================

export type VisualProvider =
  | "cloudflare"
  | "gemini"
  | "pollinations"
  | "huggingface"
  | "fallback";

export interface GenerateVisualInput {
  prompt: string;
  style?: string;
  size?: string;
  hfToken?: string;
  geminiApiKey?: string;
  cloudflareAccountId?: string;
  cloudflareApiToken?: string;
}

export interface GenerateVisualResult {
  imageUrl: string;
  base64: string;
  mimeType: string;
  prompt: string;
  translatedPrompt: string;
  enhancedPrompt: string;
  style: string;
  size: string;
  width: number;
  height: number;
  provider: VisualProvider;
  isFallback: boolean;
  attempts: number;
  warning?: string;
}

interface ProviderAttemptResponse {
  ok: boolean;
  status: number;
  data?: {
    base64: string;
    mimeType: string;
  };
  reason: string;
  skipRetry?: boolean;
}

const MAX_CAPACITY_RETRIES = 2;
const RETRY_DELAY_MS = 1500;

const STYLE_MODIFIERS: Record<string, string> = {
  "realistic photo":
    "photorealistic, 8k uhd, dslr, studio lighting, sharp focus, ultra detailed, natural textures",
  "cinematic 3d":
    "cinematic 3d octane render, unreal engine 5, volumetric lighting, ray tracing, ultra realistic materials",
  cyberpunk:
    "cyberpunk aesthetic, neon purple and crimson glow, futuristic sci-fi city atmosphere, dramatic reflections",
  anime:
    "high quality anime key visual, cel shaded, vibrant colors, crisp linework, Studio aesthetic",
  "minimal vector":
    "clean minimal vector illustration, flat geometric shapes, modern graphic design, crisp edges, balanced composition",
};

const HINGLISH_OR_FILLER_PATTERN =
  /[\u0900-\u097F]|[^\x00-\x7F]|\b(ki|ke|ka|ko|mein|aur|ek|do|teen|char|paanch|bana|banao|banado|bana\s+do|dikhao|dikha|tasveer|chitra|wala|wali|wale|par|hai|hain|karo|kardo|kar\s+do|chahiye|bhejo|mujhe|mera|meri|mere|please\s+make)\b/i;

export function parseAspectDimensions(size?: string): {
  width: number;
  height: number;
  normalizedSize: string;
  aspectRatio: "1:1" | "9:16" | "16:9";
} {
  switch (size) {
    case "1024x1792":
    case "9:16":
      return { width: 576, height: 1024, normalizedSize: "1024x1792", aspectRatio: "9:16" };
    case "1792x1024":
    case "16:9":
      return { width: 1024, height: 576, normalizedSize: "1792x1024", aspectRatio: "16:9" };
    case "512x512":
      return { width: 512, height: 512, normalizedSize: "512x512", aspectRatio: "1:1" };
    case "1024x1024":
    case "1:1":
    default:
      return { width: 1024, height: 1024, normalizedSize: "1024x1024", aspectRatio: "1:1" };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateSeed(previousSeed?: number): number {
  let next = Math.floor(Math.random() * 1_000_000_000);
  if (previousSeed !== undefined && next === previousSeed) {
    next = (next + 7919) % 1_000_000_000;
  }
  return next;
}

function isRetryableStatus(status: number): boolean {
  return status === 503 || status === 429;
}

/**
 * Retries a visual generation attempt up to MAX_CAPACITY_RETRIES (2) times
 * with a 1.5s delay and a different seed whenever HTTP 503 or 429 occurs.
 */
async function executeWithCapacityRetries(
  providerName: string,
  attemptFn: (seed: number, attemptIndex: number) => Promise<ProviderAttemptResponse>
): Promise<{ result?: { base64: string; mimeType: string }; attempts: number; lastReason: string }> {
  let seed: number | undefined;
  let attempts = 0;
  let lastReason = `${providerName} failed`;

  for (let i = 0; i <= MAX_CAPACITY_RETRIES; i++) {
    seed = generateSeed(seed);
    attempts = i + 1;

    try {
      const res = await attemptFn(seed, i);
      if (res.ok && res.data) {
        return { result: res.data, attempts, lastReason: "" };
      }

      lastReason = res.reason;
      const shouldRetry =
        isRetryableStatus(res.status) && !res.skipRetry && i < MAX_CAPACITY_RETRIES;

      if (!shouldRetry) {
        break;
      }

      console.warn(
        `[ImageGen] ${providerName} returned HTTP ${res.status} on attempt ${attempts}/${MAX_CAPACITY_RETRIES + 1}; retrying in ${RETRY_DELAY_MS}ms with new seed...`
      );
      await sleep(RETRY_DELAY_MS);
    } catch (err) {
      lastReason =
        err instanceof Error && err.name === "TimeoutError"
          ? `${providerName} timed out`
          : err instanceof Error
          ? err.message
          : `${providerName} network error`;
      if (i >= MAX_CAPACITY_RETRIES) {
        break;
      }
      await sleep(RETRY_DELAY_MS);
    }
  }

  return { attempts, lastReason };
}

function cleanHinglishFallback(prompt: string): string {
  const cleaned = prompt
    .replace(/\b(ki|ke|ka)\s+(pic|photo|image|tasveer|chitra|wallpaper)\s*(bana|banao|banado|bana\s+do|dikhao)?\b/gi, "")
    .replace(/\b(bana|banao|banado|bana\s+do|dikhao|dikha|kardo|kar\s+do|mujhe|ek)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || prompt;
}

/**
 * Translates Hindi/Hinglish/multilingual prompts (e.g. "2 cute red pandas ki pic bana")
 * into clean English image prompts internally using the configured GEMINI_API_KEY.
 */
export async function translatePromptToEnglish(
  rawPrompt: string,
  geminiApiKey?: string
): Promise<{ englishPrompt: string; wasTranslated: boolean }> {
  const trimmed = rawPrompt.trim();
  if (!HINGLISH_OR_FILLER_PATTERN.test(trimmed)) {
    return { englishPrompt: trimmed, wasTranslated: false };
  }

  const key = (geminiApiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "your_gemini_api_key_here") {
    const cleaned = cleanHinglishFallback(trimmed);
    return { englishPrompt: cleaned, wasTranslated: cleaned !== trimmed };
  }

  const translationModels = [
    "gemini-3.5-flash",
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest",
  ];

  for (const model of translationModels) {
    for (let retry = 0; retry <= 1; retry++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text:
                        "Translate this Hindi, Hinglish, or multilingual visual request into a clean, vivid English image generation prompt. Remove filler request verbs (like bana, banao, dikhao, ki pic, please make). Output ONLY the English visual prompt with no quotes or markdown:\n" +
                        trimmed,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 200,
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
            signal: AbortSignal.timeout(7000),
          }
        );

        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          const translated = json?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join(" ")
            .trim()
            .replace(/^["'`]+|["'`]+$/g, "");

          if (translated && translated.length >= 3) {
            return {
              englishPrompt: translated,
              wasTranslated: translated.toLowerCase() !== trimmed.toLowerCase(),
            };
          }
        }

        if (isRetryableStatus(res.status) && retry === 0) {
          await sleep(750);
          continue;
        }
        break;
      } catch {
        break;
      }
    }
  }

  const fallbackCleaned = cleanHinglishFallback(trimmed);
  return { englishPrompt: fallbackCleaned, wasTranslated: fallbackCleaned !== trimmed };
}

function resolveGeminiApiKey(customKey?: string): string {
  const key = (customKey || process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "your_gemini_api_key_here") return "";
  return key;
}

function cleanCredential(raw?: string): string {
  return (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/(\\r|\\n|\r|\n)/g, "")
    .trim();
}

function resolveCloudflareCredentials(
  customAccountId?: string,
  customApiToken?: string
): { accountId: string; apiToken: string } | null {
  const accountId = cleanCredential(customAccountId || process.env.CLOUDFLARE_ACCOUNT_ID);
  const apiToken = cleanCredential(customApiToken || process.env.CLOUDFLARE_API_TOKEN);
  if (!accountId || !apiToken) return null;
  return { accountId, apiToken };
}

function detectImageMimeFromBase64(base64: string): string {
  if (base64.startsWith("iVBOR")) return "image/png";
  if (base64.startsWith("UklGR")) return "image/webp";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  return "image/jpeg";
}

async function generateWithCloudflarePrimary(
  enhancedPrompt: string,
  _width: number,
  _height: number,
  accountId: string,
  apiToken: string
): Promise<{ result?: { base64: string; mimeType: string }; attempts: number; lastReason: string }> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
  const clippedPrompt = enhancedPrompt.slice(0, 2048);

  const callCloudflare = async (body: Record<string, unknown>) =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });

  return executeWithCapacityRetries("Cloudflare", async (seed) => {
    let res = await callCloudflare({ prompt: clippedPrompt, steps: 4, seed });

    // If strict schema rejects seed/steps, retry cleanly with minimal { prompt }
    if (res.status === 400) {
      res = await callCloudflare({ prompt: clippedPrompt });
    }

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim();

    if (res.ok && contentType.startsWith("image/")) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > 256) {
        return {
          ok: true,
          status: res.status,
          data: { base64: buf.toString("base64"), mimeType: contentType },
          reason: "",
        };
      }
    }

    const rawText = await res.text().catch(() => "");
    let json: {
      success?: boolean;
      result?: { image?: string };
      errors?: Array<{ message?: string; code?: number }>;
    } = {};
    try {
      json = JSON.parse(rawText);
    } catch {
      // non-JSON response
    }

    if (res.ok && json?.result?.image && json.result.image.length > 256) {
      const base64 = json.result.image.trim();
      return {
        ok: true,
        status: res.status,
        data: {
          base64,
          mimeType: detectImageMimeFromBase64(base64),
        },
        reason: "",
      };
    }

    const cfErr =
      json?.errors?.map((e) => `${e.code ? `[${e.code}] ` : ""}${e.message || ""}`).filter(Boolean).join("; ") ||
      rawText.slice(0, 200) ||
      `HTTP ${res.status}`;

    console.error("[ImageGen] Cloudflare error:", {
      status: res.status,
      cfErr,
      accountIdLength: accountId.length,
    });

    return {
      ok: false,
      status: res.status,
      reason: `Cloudflare Workers AI (${res.status}): ${cfErr}`,
    };
  });
}

async function generateWithGeminiPrimary(
  enhancedPrompt: string,
  aspectRatio: "1:1" | "9:16" | "16:9",
  apiKey: string
): Promise<{ result?: { base64: string; mimeType: string }; attempts: number; lastReason: string }> {
  const candidateModels = [
    process.env.GEMINI_IMAGE_MODEL?.trim(),
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-image",
    "gemini-3.1-flash-lite-image",
    "gemini-3-pro-image",
  ].filter(Boolean) as string[];

  let totalAttempts = 0;
  let lastReason = "Gemini image model unavailable";

  for (const model of candidateModels) {
    const attemptOutcome = await executeWithCapacityRetries(`Gemini(${model})`, async (seed) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: enhancedPrompt }],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { aspectRatio },
            seed,
          },
        }),
        signal: AbortSignal.timeout(20000),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
        error?: { message?: string };
      };

      if (res.ok) {
        const parts = payload?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find((p) => p.inlineData?.data && p.inlineData.data.length > 256);
        if (imagePart?.inlineData?.data) {
          return {
            ok: true,
            status: res.status,
            data: {
              base64: imagePart.inlineData.data,
              mimeType: imagePart.inlineData.mimeType || "image/png",
            },
            reason: "",
          };
        }
        return {
          ok: false,
          status: 502,
          reason: `Gemini(${model}) returned no inline image data`,
          skipRetry: true,
        };
      }

      const apiErrMsg = payload?.error?.message?.split("\n")[0] || `HTTP ${res.status}`;
      // If Free Tier quota is strictly limit: 0, don't stall 3s retrying the exact same model
      const isHardZeroQuota =
        res.status === 429 && /limit:\s*0\b/i.test(payload?.error?.message || "");

      return {
        ok: false,
        status: res.status,
        reason: `Gemini(${model}) ${res.status}: ${apiErrMsg}`,
        skipRetry: isHardZeroQuota,
      };
    });

    totalAttempts += attemptOutcome.attempts;
    if (attemptOutcome.result) {
      return { result: attemptOutcome.result, attempts: totalAttempts, lastReason: "" };
    }
    lastReason = attemptOutcome.lastReason;
  }

  return { attempts: totalAttempts, lastReason };
}

async function generateWithHuggingFace(
  enhancedPrompt: string,
  width: number,
  height: number,
  hfToken: string
): Promise<{ result?: { base64: string; mimeType: string }; attempts: number; lastReason: string }> {
  return executeWithCapacityRetries("HuggingFace", async (seed) => {
    const res = await fetch(
      "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${hfToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputs: enhancedPrompt,
          parameters: { width, height, seed },
        }),
        signal: AbortSignal.timeout(20000),
      }
    );

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (res.ok && contentType.startsWith("image/")) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > 1024) {
        return {
          ok: true,
          status: res.status,
          data: { base64: buf.toString("base64"), mimeType: contentType },
          reason: "",
        };
      }
    }

    return {
      ok: false,
      status: res.status,
      reason: `HF inference returned status ${res.status}`,
    };
  });
}

async function generateWithPollinationsFallback(
  enhancedPrompt: string,
  width: number,
  height: number
): Promise<{ result?: { base64: string; mimeType: string }; attempts: number; lastReason: string }> {
  const encodedPrompt = encodeURIComponent(enhancedPrompt);

  return executeWithCapacityRetries("Pollinations", async (seed, attemptIndex) => {
    // Vary model/seed on retries to bypass transient 503/429 node contention
    const modelParam = attemptIndex === 2 ? "&model=turbo" : "";
    const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&seed=${seed}${modelParam}&nologo=true`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "image/*,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(20000),
    });

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (res.ok && contentType.startsWith("image/")) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > 1024) {
        return {
          ok: true,
          status: res.status,
          data: { base64: buf.toString("base64"), mimeType: contentType },
          reason: "",
        };
      }
    }

    let detail = "";
    if (!contentType.startsWith("image/")) {
      try {
        const text = await res.text();
        const parsed = JSON.parse(text) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          detail = ` (${parsed.error.message})`;
        }
      } catch {
        // ignore parse failures
      }
    }

    const reason =
      res.status === 402 || res.status === 429 || res.status === 503
        ? `Free image generator rate/capacity limit (${res.status})${detail}.`
        : `Image service returned status ${res.status}${detail}`;

    return {
      ok: false,
      status: res.status,
      reason,
    };
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildFallbackSvg(
  prompt: string,
  style: string,
  width: number,
  height: number,
  reason: string
): string {
  const displayPrompt = prompt.length > 64 ? prompt.slice(0, 61) + "..." : prompt;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const r = Math.round(Math.min(width, height) * 0.36);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="auraBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#09090b" />
      <stop offset="50%" stop-color="#2e1065" />
      <stop offset="100%" stop-color="#4c0519" />
    </linearGradient>
    <radialGradient id="auraGlow" cx="50%" cy="42%" r="55%">
      <stop offset="0%" stop-color="#a855f7" stop-opacity="0.45" />
      <stop offset="55%" stop-color="#f43f5e" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#09090b" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#auraBg)" />
  <circle cx="${cx}" cy="${cy - Math.round(height * 0.06)}" r="${r}" fill="url(#auraGlow)" />
  <circle cx="${cx}" cy="${cy - Math.round(height * 0.06)}" r="${Math.round(r * 0.55)}" fill="none" stroke="#c084fc" stroke-opacity="0.35" stroke-width="2" />
  <text x="50%" y="42%" text-anchor="middle" font-family="system-ui,sans-serif" font-size="42" fill="#e9d5ff">✦</text>
  <text x="50%" y="52%" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="700" fill="#c084fc" letter-spacing="3">${escapeXml(style.toUpperCase())}</text>
  <text x="50%" y="60%" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="600" fill="#ffffff">${escapeXml(displayPrompt)}</text>
  <text x="50%" y="88%" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" fill="#fda4af" opacity="0.85">${escapeXml(reason)}</text>
</svg>`;
}

export async function generateVisualArtwork(
  input: GenerateVisualInput
): Promise<GenerateVisualResult> {
  const cleanPrompt = input.prompt.trim();
  const resolvedStyle = (input.style || "realistic photo").trim();
  const styleKey = resolvedStyle.toLowerCase();
  const modifier = STYLE_MODIFIERS[styleKey] || `${resolvedStyle} style, high detail`;
  const { width, height, normalizedSize, aspectRatio } = parseAspectDimensions(input.size);

  const geminiKey = resolveGeminiApiKey(input.geminiApiKey);
  const { englishPrompt } = await translatePromptToEnglish(cleanPrompt, geminiKey);
  const enhancedPrompt = `${englishPrompt}, ${modifier}`;

  let totalAttempts = 0;
  const reasons: string[] = [];

  // 1. Primary (when configured): Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
  const cfCreds = resolveCloudflareCredentials(
    input.cloudflareAccountId,
    input.cloudflareApiToken
  );
  if (cfCreds) {
    const cfAttempt = await generateWithCloudflarePrimary(
      enhancedPrompt,
      width,
      height,
      cfCreds.accountId,
      cfCreds.apiToken
    );
    totalAttempts += cfAttempt.attempts;

    if (cfAttempt.result) {
      return {
        imageUrl: `data:${cfAttempt.result.mimeType};base64,${cfAttempt.result.base64}`,
        base64: cfAttempt.result.base64,
        mimeType: cfAttempt.result.mimeType,
        prompt: cleanPrompt,
        translatedPrompt: englishPrompt,
        enhancedPrompt,
        style: resolvedStyle,
        size: normalizedSize,
        width,
        height,
        provider: "cloudflare",
        isFallback: false,
        attempts: totalAttempts,
      };
    }

    if (cfAttempt.lastReason) reasons.push(cfAttempt.lastReason);
  }

  // 2. Secondary (when configured): Google GenAI (GEMINI_API_KEY) image generation with 503/429 retry logic
  if (geminiKey) {
    const geminiAttempt = await generateWithGeminiPrimary(
      enhancedPrompt,
      aspectRatio,
      geminiKey
    );
    totalAttempts += geminiAttempt.attempts;

    if (geminiAttempt.result) {
      return {
        imageUrl: `data:${geminiAttempt.result.mimeType};base64,${geminiAttempt.result.base64}`,
        base64: geminiAttempt.result.base64,
        mimeType: geminiAttempt.result.mimeType,
        prompt: cleanPrompt,
        translatedPrompt: englishPrompt,
        enhancedPrompt,
        style: resolvedStyle,
        size: normalizedSize,
        width,
        height,
        provider: "gemini",
        isFallback: false,
        attempts: totalAttempts,
      };
    }

    if (geminiAttempt.lastReason) reasons.push(geminiAttempt.lastReason);
  }

  // 3. Optional Hugging Face FLUX.1-schnell if token configured
  const hfToken = (
    input.hfToken ||
    process.env.HF_TOKEN ||
    process.env.HUGGINGFACE_API_KEY ||
    ""
  ).trim();

  if (hfToken) {
    const hfAttempt = await generateWithHuggingFace(
      enhancedPrompt,
      width,
      height,
      hfToken
    );
    totalAttempts += hfAttempt.attempts;

    if (hfAttempt.result) {
      return {
        imageUrl: `data:${hfAttempt.result.mimeType};base64,${hfAttempt.result.base64}`,
        base64: hfAttempt.result.base64,
        mimeType: hfAttempt.result.mimeType,
        prompt: cleanPrompt,
        translatedPrompt: englishPrompt,
        enhancedPrompt,
        style: resolvedStyle,
        size: normalizedSize,
        width,
        height,
        provider: "huggingface",
        isFallback: false,
        attempts: totalAttempts,
      };
    }

    if (hfAttempt.lastReason) reasons.push(hfAttempt.lastReason);
  }

  // 4. Automatic Free External Fallback: Pollinations.ai (up to 2 retries, 1.5s delay, new seed on 503/429)
  const pollAttempt = await generateWithPollinationsFallback(
    enhancedPrompt,
    width,
    height
  );
  totalAttempts += pollAttempt.attempts;

  if (pollAttempt.result) {
    return {
      imageUrl: `data:${pollAttempt.result.mimeType};base64,${pollAttempt.result.base64}`,
      base64: pollAttempt.result.base64,
      mimeType: pollAttempt.result.mimeType,
      prompt: cleanPrompt,
      translatedPrompt: englishPrompt,
      enhancedPrompt,
      style: resolvedStyle,
      size: normalizedSize,
      width,
      height,
      provider: "pollinations",
      isFallback: false,
      attempts: totalAttempts,
    };
  }

  if (pollAttempt.lastReason) reasons.push(pollAttempt.lastReason);
  const lastReason =
    reasons.join(" | ") || "Image synthesis capacity reached";

  // 4. Clean High-Res Stylized Fallback Artwork (only after primary + all retries exhaust)
  const fallbackSvg = buildFallbackSvg(
    englishPrompt,
    resolvedStyle,
    width,
    height,
    lastReason
  );
  const fallbackBase64 = Buffer.from(fallbackSvg).toString("base64");

  return {
    imageUrl: `data:image/svg+xml;base64,${fallbackBase64}`,
    base64: fallbackBase64,
    mimeType: "image/svg+xml",
    prompt: cleanPrompt,
    translatedPrompt: englishPrompt,
    enhancedPrompt,
    style: resolvedStyle,
    size: normalizedSize,
    width,
    height,
    provider: "fallback",
    isFallback: true,
    attempts: totalAttempts,
    warning: lastReason,
  };
}
