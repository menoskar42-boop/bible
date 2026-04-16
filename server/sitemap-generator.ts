import { storage } from "./storage";
import type { Request, Response } from "express";

const SITE = "https://mybible.oscardevs.com";

let sitemapCache: { xml: string; ts: number } | null = null;
const CACHE_TTL = 12 * 60 * 60 * 1000;

const STATIC_PAGES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/bible", changefreq: "weekly", priority: "0.9" },
  { path: "/plans", changefreq: "weekly", priority: "0.8" },
  { path: "/emotions", changefreq: "weekly", priority: "0.8" },
  { path: "/kids", changefreq: "weekly", priority: "0.8" },
  { path: "/search", changefreq: "weekly", priority: "0.7" },
  { path: "/about", changefreq: "monthly", priority: "0.6" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy", changefreq: "monthly", priority: "0.4" },
];

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildUrl(loc: string, changefreq: string, priority: string, lastmod: string): string {
  return `  <url>
    <loc>${xmlEscape(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

async function generateSitemapXml(): Promise<string> {
  const books = await storage.getAllBooks();
  const today = new Date().toISOString().split("T")[0];

  const urls: string[] = [];

  for (const page of STATIC_PAGES) {
    const loc = page.path === "/" ? SITE : `${SITE}${page.path}`;
    urls.push(buildUrl(loc, page.changefreq, page.priority, today));
  }

  for (const book of books) {
    const bookLoc = `${SITE}/bible?book=${encodeURIComponent(book.name)}`;
    urls.push(buildUrl(bookLoc, "weekly", "0.7", today));

    for (let ch = 1; ch <= book.chaptersCount; ch++) {
      const loc = `${SITE}/bible?book=${encodeURIComponent(book.name)}&chapter=${ch}`;
      urls.push(buildUrl(loc, "monthly", "0.6", today));
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`;
}

export async function sitemapHandler(_req: Request, res: Response) {
  try {
    if (sitemapCache && Date.now() - sitemapCache.ts < CACHE_TTL) {
      res.set("Content-Type", "application/xml; charset=utf-8");
      res.set("Cache-Control", "public, max-age=43200");
      return res.send(sitemapCache.xml);
    }

    const xml = await generateSitemapXml();
    sitemapCache = { xml, ts: Date.now() };

    res.set("Content-Type", "application/xml; charset=utf-8");
    res.set("Cache-Control", "public, max-age=43200");
    res.send(xml);
  } catch (err) {
    console.error("[sitemap] Error generating sitemap:", err);
    res.status(500).send("Error generating sitemap");
  }
}

export async function robotsHandler(_req: Request, res: Response) {
  const txt = `User-agent: *
Allow: /
Allow: /bible
Allow: /plans
Allow: /emotions
Allow: /kids
Allow: /search
Allow: /about
Allow: /privacy
Allow: /contact

Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.set("Cache-Control", "public, max-age=86400");
  res.send(txt);
}
