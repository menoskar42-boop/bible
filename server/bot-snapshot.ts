import type { Request, Response, NextFunction } from "express";
import { storage } from "./storage";

const BOT_UA_PATTERN = /Googlebot|bingbot|GPTBot|ClaudeBot|PerplexityBot|Applebot|DuckDuckBot|YandexBot|Baiduspider|Slurp|facebookexternalhit|Twitterbot|LinkedInBot|WhatsApp/i;

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const SITE = "https://mybible.oscardevs.com";
const OG_IMAGE = `${SITE}/opengraph.jpg`;
const MAX_CACHE = 400;
const snapshotCache = new Map<string, { html: string; ts: number }>();
const CACHE_TTL = 24 * 60 * 60 * 1000;

function evictOldest() {
  if (snapshotCache.size <= MAX_CACHE) return;
  let oldestKey = "";
  let oldestTs = Infinity;
  for (const [k, v] of snapshotCache) {
    if (v.ts < oldestTs) { oldestTs = v.ts; oldestKey = k; }
  }
  if (oldestKey) snapshotCache.delete(oldestKey);
}

function isBot(ua: string): boolean {
  return BOT_UA_PATTERN.test(ua);
}

function wrapHtml(title: string, description: string, canonical: string, bodyContent: string, schemaJson: object): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="الكتاب المقدس رفيقي">
<meta property="og:image" content="${OG_IMAGE}">
<meta property="og:locale" content="ar_AR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${OG_IMAGE}">
<meta name="robots" content="index, follow">
<script type="application/ld+json">
${JSON.stringify(schemaJson)}
</script>
</head>
<body style="font-family:'Noto Naskh Arabic',serif;max-width:800px;margin:0 auto;padding:20px;direction:rtl;text-align:right;background:#faf8f5;color:#2c1810">
<header>
<nav><a href="/">الرئيسية</a> | <a href="/bible">الكتاب المقدس</a> | <a href="/plans">خطط القراءة</a> | <a href="/emotions">المشاعر</a> | <a href="/kids">الأطفال</a> | <a href="/search">البحث</a></nav>
</header>
<main>
${bodyContent}
</main>
<footer>
<p>&copy; الكتاب المقدس رفيقي - <a href="${SITE}">mybible.oscardevs.com</a></p>
<p><a href="mailto:Contact@oscardevs.com">Contact@oscardevs.com</a></p>
</footer>
</body>
</html>`;
}

function buildChapterSnapshot(bookName: string, chapter: number, verses: Array<{ verse: number; text: string }>, allBooks: Array<{ name: string; chaptersCount: number }>): string {
  const title = `تفسير ${bookName} الإصحاح ${chapter} | قراءة الإصحاح كامل`;
  const description = `اقرأ تفسير ${bookName} الإصحاح ${chapter} كامل مع إمكانية الاستماع والمشاركة. يحتوي على ${verses.length} آية من الكتاب المقدس باللغة العربية.`;
  const canonical = `${SITE}/bible?book=${encodeURIComponent(bookName)}&chapter=${chapter}`;

  const versesHtml = verses.map(v =>
    `<p><strong>${v.verse}</strong> ${esc(v.text)}</p>`
  ).join("\n");

  const relatedLinks: string[] = [];
  const currentBook = allBooks.find(b => b.name === bookName);
  if (currentBook) {
    if (chapter > 1)
      relatedLinks.push(`<a href="/bible?book=${encodeURIComponent(bookName)}&chapter=${chapter - 1}">تفسير ${esc(bookName)} ${chapter - 1}</a>`);
    if (chapter < currentBook.chaptersCount)
      relatedLinks.push(`<a href="/bible?book=${encodeURIComponent(bookName)}&chapter=${chapter + 1}">تفسير ${esc(bookName)} ${chapter + 1}</a>`);
  }
  relatedLinks.push(`<a href="/bible?book=${encodeURIComponent(bookName)}">تفسير ${esc(bookName)} كامل</a>`);
  const bookIdx = allBooks.findIndex(b => b.name === bookName);
  if (bookIdx > 0)
    relatedLinks.push(`<a href="/bible?book=${encodeURIComponent(allBooks[bookIdx - 1].name)}">تفسير ${esc(allBooks[bookIdx - 1].name)}</a>`);
  if (bookIdx < allBooks.length - 1)
    relatedLinks.push(`<a href="/bible?book=${encodeURIComponent(allBooks[bookIdx + 1].name)}">تفسير ${esc(allBooks[bookIdx + 1].name)}</a>`);

  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": title,
    "description": description,
    "url": canonical,
    "inLanguage": "ar",
    "isPartOf": {
      "@type": "Book",
      "name": bookName,
      "inLanguage": "ar",
      "about": "الكتاب المقدس"
    },
    "publisher": {
      "@type": "Organization",
      "name": "الكتاب المقدس رفيقي",
      "url": SITE
    }
  };

  const body = `<h1>تفسير ${esc(bookName)} الإصحاح ${chapter}</h1>
<section>
<p><em>${esc(description)}</em></p>
</section>
<article>
${versesHtml}
</article>
${relatedLinks.length > 0 ? `<nav><h2>أصحاحات ذات صلة</h2><ul>${relatedLinks.map(l => `<li>${l}</li>`).join("")}</ul></nav>` : ""}`;

  return wrapHtml(title, description, canonical, body, schema);
}

function buildBookSnapshot(bookName: string, chaptersCount: number, allBooks: Array<{ name: string; chaptersCount: number }>): string {
  const title = `تفسير ${bookName} كامل | قراءة ودراسة | الكتاب المقدس رفيقي`;
  const description = `تفسير ${bookName} كامل مع مقدمة عن السفر، قراءة مباشرة، واستماع صوتي لكل إصحاح. يحتوي على ${chaptersCount} إصحاح.`;
  const canonical = `${SITE}/bible?book=${encodeURIComponent(bookName)}`;

  const chapterLinks = [];
  for (let ch = 1; ch <= chaptersCount; ch++) {
    chapterLinks.push(`<li><a href="/bible?book=${encodeURIComponent(bookName)}&chapter=${ch}">تفسير ${esc(bookName)} الإصحاح ${ch}</a></li>`);
  }

  const adjacentLinks: string[] = [];
  const bookIdx = allBooks.findIndex(b => b.name === bookName);
  if (bookIdx > 0)
    adjacentLinks.push(`<a href="/bible?book=${encodeURIComponent(allBooks[bookIdx - 1].name)}">تفسير ${esc(allBooks[bookIdx - 1].name)} كامل</a>`);
  if (bookIdx < allBooks.length - 1)
    adjacentLinks.push(`<a href="/bible?book=${encodeURIComponent(allBooks[bookIdx + 1].name)}">تفسير ${esc(allBooks[bookIdx + 1].name)} كامل</a>`);

  const schema = {
    "@context": "https://schema.org",
    "@type": "Book",
    "name": bookName,
    "inLanguage": "ar",
    "about": "الكتاب المقدس",
    "numberOfPages": chaptersCount,
    "url": canonical,
    "publisher": {
      "@type": "Organization",
      "name": "الكتاب المقدس رفيقي",
      "url": SITE
    }
  };

  const body = `<h1>تفسير ${esc(bookName)} كامل</h1>
<section>
<p><em>${esc(description)}</em></p>
</section>
<nav>
<h2>الإصحاحات</h2>
<ul>${chapterLinks.join("\n")}</ul>
</nav>
${adjacentLinks.length > 0 ? `<nav><h2>أسفار ذات صلة</h2><ul>${adjacentLinks.map(l => `<li>${l}</li>`).join("")}</ul></nav>` : ""}`;

  return wrapHtml(title, description, canonical, body, schema);
}

function buildStaticPageSnapshot(path: string): string | null {
  const pages: Record<string, { title: string; desc: string; schema: object }> = {
    "/": {
      title: "الكتاب المقدس رفيقي | قراءة يومية، تفسير، خطط روحية",
      desc: "موقع الكتاب المقدس العربي للقراءة اليومية مع التفسير، خطط القراءة، آيات حسب المشاعر، وقسم قصص الأطفال. رفيقك الروحي اليومي.",
      schema: { "@context": "https://schema.org", "@type": "WebApplication", "name": "الكتاب المقدس رفيقي", "applicationCategory": "ReligiousApplication", "operatingSystem": "Web", "inLanguage": "ar", "url": SITE }
    },
    "/bible": {
      title: "الكتاب المقدس كاملاً بالعربية | العهد القديم والجديد مع التفسير",
      desc: "اقرأ الكتاب المقدس كاملاً باللغة العربية مع تفسير لكل آية. 66 سفراً من العهد القديم والجديد.",
      schema: { "@context": "https://schema.org", "@type": "Book", "name": "الكتاب المقدس", "inLanguage": "ar", "bookFormat": "https://schema.org/EBook", "numberOfPages": 1189, "genre": "Religious text" }
    },
    "/plans": {
      title: "خطط قراءة الكتاب المقدس | 30 إلى 730 يوم",
      desc: "خطط قراءة منظمة للكتاب المقدس: 30، 60، 90، 180، 365، و730 يوم. ابدأ رحلتك الروحية اليوم.",
      schema: { "@context": "https://schema.org", "@type": "HowTo", "name": "خطط قراءة الكتاب المقدس", "inLanguage": "ar" }
    },
    "/emotions": {
      title: "آيات حسب المشاعر | التغذية الروحية | الكتاب المقدس رفيقي",
      desc: "اعثر على آيات الكتاب المقدس المناسبة لمشاعرك: الفرح، الحزن، القلق، الخوف، الأمل، والمزيد.",
      schema: { "@context": "https://schema.org", "@type": "Article", "headline": "التغذية الروحية من الكتاب المقدس", "inLanguage": "ar" }
    },
    "/kids": {
      title: "قصص الكتاب المقدس للأطفال | فيديوهات وقصص مسيحية",
      desc: "قصص الكتاب المقدس المصورة للأطفال مع فيديوهات تعليمية. محتوى آمن ومناسب للأعمار الصغيرة.",
      schema: { "@context": "https://schema.org", "@type": "CollectionPage", "name": "قصص الكتاب المقدس للأطفال", "inLanguage": "ar" }
    },
    "/search": {
      title: "البحث في الكتاب المقدس | بحث ذكي في أكثر من 31,000 آية",
      desc: "ابحث في نصوص الكتاب المقدس كاملة. بحث ذكي في أكثر من 31,000 آية باللغة العربية.",
      schema: { "@context": "https://schema.org", "@type": "WebPage", "name": "البحث في الكتاب المقدس", "inLanguage": "ar" }
    },
    "/about": {
      title: "عن الموقع | الكتاب المقدس رفيقي",
      desc: "تعرف على موقع الكتاب المقدس رفيقي - رفيقك الروحي اليومي للقراءة والتأمل في كلمة الله.",
      schema: { "@context": "https://schema.org", "@type": "AboutPage", "name": "عن الكتاب المقدس رفيقي", "inLanguage": "ar" }
    },
    "/contact": {
      title: "اتصل بنا | الكتاب المقدس رفيقي",
      desc: "تواصل معنا عبر البريد الإلكتروني Contact@oscardevs.com أو من خلال نموذج الاتصال.",
      schema: { "@context": "https://schema.org", "@type": "ContactPage", "name": "اتصل بنا", "inLanguage": "ar" }
    },
    "/privacy": {
      title: "سياسة الخصوصية | الكتاب المقدس رفيقي",
      desc: "سياسة الخصوصية لموقع الكتاب المقدس رفيقي. تعرّف على كيفية حماية بياناتك.",
      schema: { "@context": "https://schema.org", "@type": "WebPage", "name": "سياسة الخصوصية", "inLanguage": "ar" }
    }
  };

  const page = pages[path];
  if (!page) return null;

  const canonical = `${SITE}${path === '/' ? '' : path}`;
  const body = `<h1>${page.title.split('|')[0].trim()}</h1>
<p>${page.desc}</p>`;

  return wrapHtml(page.title, page.desc, canonical, body, page.schema);
}

let cachedBooks: Array<{ id: number; name: string; chaptersCount: number }> | null = null;

async function ensureBooks() {
  if (!cachedBooks) {
    cachedBooks = (await storage.getAllBooks()).map(b => ({
      id: b.id,
      name: b.name,
      chaptersCount: b.chaptersCount
    }));
  }
  return cachedBooks;
}

function serveCached(res: Response, cacheKey: string): boolean {
  const cached = snapshotCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("X-Bot-Snapshot", "cached");
    res.send(cached.html);
    return true;
  }
  return false;
}

function cacheAndServe(res: Response, cacheKey: string, html: string) {
  snapshotCache.set(cacheKey, { html, ts: Date.now() });
  evictOldest();
  res.set("Content-Type", "text/html; charset=utf-8");
  res.set("X-Bot-Snapshot", "fresh");
  res.send(html);
}

export async function botSnapshotMiddleware(req: Request, res: Response, next: NextFunction) {
  const ua = req.headers["user-agent"] || "";
  if (!isBot(ua)) return next();

  const path = req.path;
  const bookParam = req.query.book as string | undefined;
  const chapterParam = req.query.chapter as string | undefined;

  if (path === "/bible" && bookParam) {
    try {
      const books = await ensureBooks();
      const book = books.find(b => b.name === bookParam);
      if (!book) return next();

      if (chapterParam) {
        const chapter = parseInt(chapterParam, 10);
        if (isNaN(chapter) || chapter < 1 || chapter > book.chaptersCount) return next();

        const cacheKey = `ch:${bookParam}:${chapter}`;
        if (serveCached(res, cacheKey)) return;

        const verses = await storage.getVersesByBook(book.id, chapter);
        if (!verses || verses.length === 0) return next();

        const html = buildChapterSnapshot(
          book.name, chapter,
          verses.map(v => ({ verse: v.verse, text: v.text })),
          books
        );
        return cacheAndServe(res, cacheKey, html);
      } else {
        const cacheKey = `bk:${bookParam}`;
        if (serveCached(res, cacheKey)) return;

        const html = buildBookSnapshot(book.name, book.chaptersCount, books);
        return cacheAndServe(res, cacheKey, html);
      }
    } catch (err) {
      console.error("[bot-snapshot] Error:", err);
      return next();
    }
  }

  const staticSnapshot = buildStaticPageSnapshot(path);
  if (staticSnapshot) {
    const cacheKey = `st:${path}`;
    if (serveCached(res, cacheKey)) return;
    return cacheAndServe(res, cacheKey, staticSnapshot);
  }

  next();
}
