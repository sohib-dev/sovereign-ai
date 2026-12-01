// ============================================
// Website Generator Adapter (Real Gemini AI Synthesis)
// Delegates to generateWebsiteWithGemini — zero hardcoded demo templates.
// ============================================

import { generateWebsiteWithGemini } from "./website-generator";

export interface GeneratedWebsite {
  title: string;
  slug: string;
  html: string;
  css: string;
  js: string;
}

export { buildWebsiteSlug as generateSlug } from "./website-generator";

export async function generateSmartWebsite(
  prompt: string,
  templateHint?: string,
  customApiKey?: string
): Promise<GeneratedWebsite> {
  const result = await generateWebsiteWithGemini({
    prompt,
    category: templateHint,
    customApiKey,
  });

  return {
    title: result.title,
    slug: result.slug,
    html: result.html_content,
    css: "",
    js: "",
  };
}
