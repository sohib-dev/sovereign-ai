// ============================================
// Published Sites Registry (In-Memory + Disk Sync)
// Keeps all generated websites alive with instant live URLs
// ============================================

import fs from "fs";
import path from "path";

export interface PublishedSite {
  slug: string;
  title: string;
  html: string;
  css: string;
  js: string;
  createdAt: string;
  vercelUrl?: string;
}

const CACHE_FILE = path.join(process.cwd(), ".published-sites-cache.json");

// Global registry shared across Next.js API routes & server components
const globalSites = global as unknown as { __PUBLISHED_SITES__?: Map<string, PublishedSite> };
if (!globalSites.__PUBLISHED_SITES__) {
  globalSites.__PUBLISHED_SITES__ = new Map();
  // Try to load cached sites from disk if available
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, "utf-8");
      const list: PublishedSite[] = JSON.parse(raw);
      if (Array.isArray(list)) {
        for (const item of list) {
          if (item && item.slug) {
            globalSites.__PUBLISHED_SITES__.set(item.slug, item);
          }
        }
      }
    }
  } catch (err) {
    console.warn("[siteStore] Could not load disk cache:", err);
  }
}

export const publishedSitesStore = globalSites.__PUBLISHED_SITES__;

// Helper to save site to memory + disk
export function savePublishedSite(site: PublishedSite) {
  publishedSitesStore.set(site.slug, site);
  try {
    const all = Array.from(publishedSitesStore.values());
    fs.writeFileSync(CACHE_FILE, JSON.stringify(all, null, 2), "utf-8");
  } catch {
    // Disk write may fail in strict serverless read-only contexts, memory remains active
  }
}

// Helper to get site
export function getPublishedSite(slug: string): PublishedSite | undefined {
  if (publishedSitesStore.has(slug)) {
    return publishedSitesStore.get(slug);
  }
  // Fallback to disk read
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, "utf-8");
      const list: PublishedSite[] = JSON.parse(raw);
      const found = list.find((s) => s.slug === slug);
      if (found) {
        publishedSitesStore.set(slug, found);
        return found;
      }
    }
  } catch {}
  return undefined;
}
