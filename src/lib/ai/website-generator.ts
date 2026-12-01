// ============================================
// Real AI Single-File Website Generator (Gemini)
// Zero hardcoded demo templates — synthesizes tailored, responsive HTML5 + Tailwind CDN sites
// ============================================

export interface WebsiteGenerationInput {
  prompt: string;
  category?: string;
  customApiKey?: string;
  tier?: "demo" | "pro";
}

export interface GeneratedWebsiteOutput {
  slug: string;
  title: string;
  category: string;
  html_content: string;
}

export function buildWebsiteSlug(titleOrPrompt: string): string {
  const base = titleOrPrompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 36);
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${base || "sovereign-site"}-${suffix}`;
}

function cleanApiKey(raw?: string): string {
  const val = (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/(\\r|\\n|\r|\n)/g, "")
    .trim();
  if (!val || val === "your_gemini_api_key_here") return "";
  return val;
}

function stripMarkdownFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json|html)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function extractTitleFromHtml(html: string, fallbackPrompt: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (match?.[1]?.trim()) {
    return match[1].trim().slice(0, 80);
  }
  const h1 = html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
  if (h1?.[1]?.trim()) {
    return h1[1].trim().slice(0, 80);
  }
  return fallbackPrompt.trim().slice(0, 50) || "AI Generated Website";
}

function normalizeFullHtmlDocument(rawHtml: string, title: string): string {
  let html = stripMarkdownFences(rawHtml);

  // Extract from JSON wrapper if Gemini returned JSON despite plain HTML or vice versa
  if (html.startsWith("{")) {
    try {
      const parsed = JSON.parse(html) as {
        title?: string;
        html_content?: string;
        html?: string;
      };
      html = (parsed.html_content || parsed.html || html).trim();
    } catch {
      // fall through
    }
  }

  // Ensure Tailwind CSS CDN is present for utility classes
  const hasTailwind = /cdn\.tailwindcss\.com/i.test(html);
  const hasDoctype = /<!doctype\s+html/i.test(html) && /<html[\s>]/i.test(html);

  if (hasDoctype) {
    if (!hasTailwind && /<\/head>/i.test(html)) {
      html = html.replace(
        /<\/head>/i,
        '  <script src="https://cdn.tailwindcss.com"></script>\n</head>'
      );
    }
    return html;
  }

  return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title.replace(/[<>&"]/g, "")}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-zinc-950 text-white antialiased">
${html}
</body>
</html>`;
}

function parseGeminiSiteResponse(
  rawText: string,
  prompt: string,
  category: string
): GeneratedWebsiteOutput | null {
  const cleaned = stripMarkdownFences(rawText);

  // Try JSON object first: { "title": "...", "html_content": "<!DOCTYPE html>..." }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(jsonSlice) as {
        title?: string;
        slug?: string;
        html_content?: string;
        html?: string;
      };
      const rawHtml = (parsed.html_content || parsed.html || "").trim();
      if (rawHtml.length > 150) {
        const title =
          (parsed.title || "").trim() || extractTitleFromHtml(rawHtml, prompt);
        const html_content = normalizeFullHtmlDocument(rawHtml, title);
        const slug = buildWebsiteSlug(parsed.slug || title || prompt);
        return { slug, title, category, html_content };
      }
    } catch {
      // Fall back to direct HTML extraction below
    }
  }

  // Direct HTML fallback if model returned <!DOCTYPE html>...</html> directly
  const doctypeIdx = cleaned.search(/<!doctype\s+html|<html[\s>]/i);
  if (doctypeIdx !== -1) {
    const htmlSlice = cleaned.slice(doctypeIdx);
    const title = extractTitleFromHtml(htmlSlice, prompt);
    const html_content = normalizeFullHtmlDocument(htmlSlice, title);
    const slug = buildWebsiteSlug(title || prompt);
    return { slug, title, category, html_content };
  }

  return null;
}

export async function generateWebsiteWithGemini(
  input: WebsiteGenerationInput
): Promise<GeneratedWebsiteOutput> {
  const prompt = input.prompt.trim();
  const category = (input.category || "general").trim();
  const tier = input.tier === "pro" ? "pro" : "demo";
  const apiKey = cleanApiKey(input.customApiKey || process.env.GEMINI_API_KEY);

  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in environment variables or Platform Settings to generate AI websites."
    );
  }

  const candidateModels = [
    process.env.GEMINI_MODEL?.trim(),
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-3.8-flash",
    "gemini-flash-lite-latest",
  ].filter(Boolean) as string[];

  const dynamicPalettes = [
    "Warm Ivory & Espresso (Light Mode: #FAF7F2 background, #1F1712 text, #C2410C terracotta & #D97706 warm accent)",
    "Crisp White Editorial & Cobalt (Light Mode: #FFFFFF background, #0F172A ink, #2563EB electric cobalt & #38BDF8 sky accent)",
    "Deep Ocean Navy & Cyan (Dark Mode: #071324 background, #F8FAFC text, #06B6D4 cyan & #3B82F6 azure accent)",
    "Emerald Forest & Mint Cream (Light Mode: #F2F9F5 background, #064E3B deep forest text, #059669 emerald & #10B981 mint accent)",
    "Royal Indigo & Violet Glow (Dark Mode: #0F0A1E background, #F5F3FF text, #8B5CF6 violet & #EC4899 magenta accent)",
    "Terracotta & Sage Cream (Light Mode: #FDF8F3 background, #292524 text, #EA580C burnt orange & #65A30D olive sage accent)",
    "Cyberpunk Neon & Midnight Slate (Dark Mode: #090D16 background, #F1F5F9 text, #00F5D4 neon mint & #F72585 neon pink accent)",
    "Rose-Gold & Blush Pastel (Light Mode: #FFF5F7 background, #3B0764 plum ink, #E11D48 rose & #F472B6 blush accent)",
  ];
  const paletteSeed = Math.floor(Math.random() * dynamicPalettes.length);
  const suggestedPalette = dynamicPalettes[paletteSeed];

  const proTierInstructions =
    tier === "pro"
      ? `
7. **3D PRO STUDIO EDITION (COMPLETE, NON-TRUNCATED, UNMISTAKABLE 3D WEBGL):**
   - Write clean, compact Tailwind HTML/JS so the ENTIRE website completes cleanly with closing </body></html> tags.
   - Include ALL sections in order:
     1) Floating glassmorphism Navbar
     2) Full-screen Hero (relative overflow-hidden min-h-screen flex items-center) with <canvas id="hero-3d" style="position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;"></canvas> and Hero headline, badge, and CTA buttons inside a relative z-10 container with opacity: 1 (NEVER use data-aos or opacity: 0 hidden elements).
     3) About Us section
     4) Complete Menu / Services Grid (6+ cards with ₹ INR prices, images.unsplash.com URLs with onerror="this.style.display='none'" over a gradient fallback container, and class="tilt-card")
     5) Customer Reviews + Google Maps Location & Hours + Floating WhatsApp CTA + Footer.
   - Include Three.js CDN (<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js"></script>) and a compact (~25-line) inline <script> wrapped in try/catch that renders a glowing, continuously rotating 3D wireframe THREE.TorusKnotGeometry + 250 floating 3D particles (THREE.Points) inside #hero-3d, reacting interactively to mousemove.
   - **SYNC 3D COLORS TO SITE PALETTE:** Dynamically set the Three.js TorusKnotGeometry wireframe hex color and THREE.Points particle hex color to match THIS website's chosen primary & accent hex colors (never hardcode gold!). On light backgrounds use higher opacity (0.45–0.7) with THREE.NormalBlending so the 3D geometry is crisp and visible; on dark backgrounds use THREE.AdditiveBlending with glowing opacity (0.6–0.85).
   - Include a compact 12-line inline <script> that applies smooth 3D perspective tilt (perspective(900px) rotateX(...) rotateY(...)) on mousemove / mouseleave over all .tilt-card menu/service cards.`
      : "";

  const systemPrompt = `You are a world-class frontend architect and conversion copywriter.
Generate a complete, production-ready, single-file responsive HTML5 website tailored STRICTLY to the user's prompt and category.

REQUIREMENTS:
1. Return ONLY raw HTML starting with <!DOCTYPE html> and ending with </html>. Do NOT wrap in markdown code fences or JSON.
2. Include <meta charset="UTF-8">, <meta name="viewport" content="width=device-width, initial-scale=1.0">, and a clear <title> matching the business/brand name.
3. Include Tailwind CSS CDN in <head>: <script src="https://cdn.tailwindcss.com"></script>.
4. Include custom <style> CSS (glassmorphism, gradient glow accents matching the business vibe, smooth fonts) and interactive vanilla <script> at the bottom of <body> (mobile menu toggle, interactive pricing/plan selector or booking/inquiry modal feedback, smooth anchor scrolling).
5. Tailor EVERY brand name, city/location, features/zones/services, pricing/packages, testimonials/FAQ, and prominent Contact + WhatsApp CTA (https://wa.me/...) directly to the user's prompt. Never use generic unrelated demo brands.
6. **DYNAMIC & UNIQUE COLOR PALETTE (CRITICAL):** STRICTLY FORBIDDEN from defaulting to dark-black + gold/amber. Pick a distinct, high-contrast color scheme tailored to the business's brand personality (varying between light and dark modes). Suggested starting direction for this build: ${suggestedPalette}. Ensure high text contrast (WCAG AA) on every section, button, and card.${proTierInstructions}`;

  let lastError = "Gemini could not generate website markup.";

  for (const model of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `Prompt: ${prompt}\nCategory: ${category}\nReturn ONLY the complete single-file responsive <!DOCTYPE html> website.`,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 16384,
              },
            }),
            signal: AbortSignal.timeout(45000),
          }
        );

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          lastError = `Gemini(${model}) returned ${res.status}: ${
            errJson?.error?.message?.split("\n")[0] || res.statusText
          }`;
          if ((res.status === 503 || res.status === 429) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          break;
        }

        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };

        const rawText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("") || "";

        const parsed = parseGeminiSiteResponse(rawText, prompt, category);
        if (parsed) {
          return parsed;
        }

        lastError = `Gemini(${model}) returned incomplete HTML output.`;
        break;
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : `Gemini(${model}) request failed`;
        break;
      }
    }
  }

  throw new Error(lastError);
}
