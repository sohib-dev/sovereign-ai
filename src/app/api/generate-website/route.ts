// ============================================
// Website Generation Legacy Alias Route — POST /api/generate-website
// Delegates directly to /api/websites/generate
// ============================================

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export { POST } from "@/app/api/websites/generate/route";
