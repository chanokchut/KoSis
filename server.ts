import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'node:zlib';
import { marked } from 'marked';
import { fetchCarePlanDataset, formatThaiDateBE, queryCarePlan } from './src/lib/carePlanData.ts';
import { LTC_CARE_PLAN_25691227, LTC_CARE_PLAN_25691227_META } from './src/data/ltcCarePlan25691227.ts';
import type { CarePlanDataset } from './src/types/carePlan.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FaqItem {
  q: string;
  a: string;
}

interface PublicArticle {
  slug: string;
  title: string;
  summary: string;
  category: string;
  content: string;
  sourceNote: string;
  hashtags: string[];
  faqs: FaqItem[];
  isPublic: boolean;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseConfigFile;
}

const fbConfig = loadFirebaseConfig();
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${fbConfig.firestoreDatabaseId}/documents`;

function parseFirestoreValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] })?.values ?? [];
    return arr.map((item) => parseFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> })?.fields ?? {};
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      obj[k] = parseFirestoreValue(v);
    }
    return obj;
  }
  return undefined;
}

function parseArticleDocument(doc: { name?: string; fields?: Record<string, Record<string, unknown>> }): PublicArticle | null {
  if (!doc || !doc.fields) return null;
  const f = doc.fields;
  const isPublic = parseFirestoreValue(f.isPublic) === true;
  if (!isPublic) return null;

  const rawFaqs = parseFirestoreValue(f.faqs);
  const faqs: FaqItem[] = Array.isArray(rawFaqs)
    ? rawFaqs
        .filter((x): x is { q: string; a: string } => Boolean(x && typeof x === 'object' && 'q' in x && 'a' in x))
        .map((x) => ({ q: String(x.q), a: String(x.a) }))
    : [];

  const rawTags = parseFirestoreValue(f.hashtags);
  const hashtags: string[] = Array.isArray(rawTags)
    ? rawTags.map((t) => String(t).replace(/^#+/, '').trim()).filter(Boolean)
    : [];

  return {
    slug: String(parseFirestoreValue(f.slug) ?? ''),
    title: String(parseFirestoreValue(f.title) ?? ''),
    summary: String(parseFirestoreValue(f.summary) ?? ''),
    category: String(parseFirestoreValue(f.category) ?? 'General'),
    content: String(parseFirestoreValue(f.content) ?? ''),
    sourceNote: String(parseFirestoreValue(f.sourceNote) ?? ''),
    hashtags,
    faqs,
    isPublic: true,
    authorName: String(parseFirestoreValue(f.authorName) ?? ''),
    createdAt: String(parseFirestoreValue(f.createdAt) ?? ''),
    updatedAt: String(parseFirestoreValue(f.updatedAt) ?? ''),
  };
}

async function fetchPublicArticle(slug: string): Promise<PublicArticle | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(slug)) return null;
  try {
    const res = await fetch(`${FIRESTORE_BASE}/articles/${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { name?: string; fields?: Record<string, Record<string, unknown>> };
    return parseArticleDocument(data);
  } catch {
    return null;
  }
}

async function fetchPublicArticles(limitCount = 100): Promise<PublicArticle[]> {
  try {
    const res = await fetch(`${FIRESTORE_BASE}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'articles' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'isPublic' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, Record<string, unknown>> } }>;
    const articles: PublicArticle[] = [];
    for (const row of rows) {
      if (row.document) {
        const parsed = parseArticleDocument(row.document);
        if (parsed && parsed.slug) articles.push(parsed);
      }
    }
    return articles.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch {
    return [];
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOrigin(req: express.Request): string {
  const rawHost = req.get('x-forwarded-host') || req.get('host') || '';
  const host = rawHost.split(',')[0].trim();
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1') && !host.startsWith('0.0.0.0')) {
    const rawProto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const proto = rawProto.split(',')[0].trim();
    return `${proto}://${host}`;
  }
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function isExplicitStaticQuery(req: express.Request): boolean {
  return req.query.format === 'static';
}

const INDEXNOW_KEY = 'shortkb2026indexnowkey9a8b7c6d5e4f';

function articleToMarkdown(article: PublicArticle, origin: string): string {
  const tagsLine = article.hashtags.length > 0 ? `- Hashtags: ${article.hashtags.map((t) => `#${t}`).join(' ')}` : '';
  const lines: string[] = [
    `# ${article.title}`,
    '',
    `- URL: ${origin}/k/${article.slug}`,
    `- Category: ${article.category}`,
    tagsLine,
    `- Updated: ${article.updatedAt ? article.updatedAt.slice(0, 10) : ''}`,
    article.sourceNote ? `- Source: ${article.sourceNote}` : '',
    '',
    `## สรุปย่อ (Summary)`,
    article.summary,
    '',
    article.content,
  ].filter((l) => l !== '');

  if (article.faqs.length > 0) {
    lines.push('', '## คำถามที่พบบ่อย (FAQ)');
    for (const item of article.faqs) {
      lines.push(`### ${item.q}`, item.a, '');
    }
  }
  return lines.join('\n');
}

const INLINE_ARTICLE_JSON_MAX_CHARS = 40000;
const ROBOTS_DIRECTIVE = 'index, follow, max-snippet:-1, max-image-preview:large';
const BING_SITE_AUTH = (process.env.BING_SITE_AUTH || '').replace(/[^a-zA-Z0-9_-]/g, '').trim();

function countTableDataRows(html: string): number {
  const tbodyMatches = html.match(/<tbody>([\s\S]*?)<\/tbody>/gi) || [];
  let count = 0;
  for (const tbody of tbodyMatches) {
    count += (tbody.match(/<tr>/gi) || []).length;
  }
  return count;
}

function enhanceSsrTables(rawHtml: string, articleTitle: string): string {
  const safeCaption = escapeHtml(articleTitle);
  return rawHtml
    .replace(/<table>/gi, `<table aria-label="${safeCaption}"><caption class="sr-only">${safeCaption}</caption>`)
    .replace(/<th>/gi, '<th scope="col">');
}

function stripArticleContent(article: PublicArticle): Omit<PublicArticle, 'content'> {
  const { content: _omit, ...rest } = article;
  return rest;
}

function buildArticleInitialStateScript(article: PublicArticle): string {
  if (article.content.length <= INLINE_ARTICLE_JSON_MAX_CHARS) {
    return `<script>window.__INITIAL_ARTICLE__=${JSON.stringify(article).replace(/</g, '\\u003c')};</script>`;
  }
  const metaOnly = stripArticleContent(article);
  return `<script>window.__INITIAL_ARTICLE_META__=${JSON.stringify(metaOnly).replace(/</g, '\\u003c')};</script>`;
}

function buildArticleJsonLd(article: PublicArticle, origin: string, tableRowCount: number): Record<string, unknown> {
  const canonicalUrl = `${origin}/k/${article.slug}`;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      headline: article.title,
      description: article.summary,
      inLanguage: 'th',
      isAccessibleForFree: true,
      articleSection: article.category,
      keywords: article.hashtags.join(', '),
      datePublished: article.createdAt || undefined,
      dateModified: article.updatedAt || undefined,
      author: { '@type': 'Organization', name: article.authorName || 'NHSO9 Knowledge' },
      publisher: { '@type': 'Organization', name: 'NHSO9 Knowledge', url: origin },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      url: canonicalUrl,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NHSO9 Knowledge', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'คลังความรู้ทั้งหมด', item: `${origin}/all` },
        { '@type': 'ListItem', position: 3, name: article.title, item: canonicalUrl },
      ],
    },
  ];

  if (tableRowCount > 0) {
    graph.push({
      '@type': 'Dataset',
      '@id': `${canonicalUrl}#dataset`,
      name: article.title,
      description: article.summary,
      url: canonicalUrl,
      inLanguage: 'th',
      isAccessibleForFree: true,
      dateModified: article.updatedAt || undefined,
      keywords: article.hashtags,
      creator: { '@type': 'Organization', name: article.authorName || 'NHSO9 Knowledge' },
      distribution: [
        { '@type': 'DataDownload', encodingFormat: 'text/html', contentUrl: canonicalUrl },
        { '@type': 'DataDownload', encodingFormat: 'text/markdown', contentUrl: `${origin}/k/${article.slug}.md` },
        { '@type': 'DataDownload', encodingFormat: 'text/plain', contentUrl: `${origin}/k/${article.slug}.txt` },
      ],
    });
  }

  if (article.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: article.faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function sendCompressed(
  req: express.Request,
  res: express.Response,
  statusCode: number,
  contentType: string,
  body: string,
): void {
  res.status(statusCode).setHeader('Content-Type', contentType);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const rawBuffer = Buffer.from(body, 'utf8');
  if (rawBuffer.length > 1024 && /\bgzip\b/i.test(acceptEncoding)) {
    const gzipped = zlib.gzipSync(rawBuffer, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(gzipped.length));
    res.send(gzipped);
    return;
  }
  res.setHeader('Content-Length', String(rawBuffer.length));
  res.send(rawBuffer);
}

function renderSsrArticleHtml(article: PublicArticle, origin: string): { html: string; tableRowCount: number } {
  const rawBodyHtml = marked.parse(article.content, { async: false }) as string;
  const bodyHtml = enhanceSsrTables(rawBodyHtml, article.title);
  const tableRowCount = countTableDataRows(bodyHtml);

  const tagsHtml =
    article.hashtags.length > 0
      ? `<p>หัวข้อที่เกี่ยวข้อง: ${article.hashtags.map((t) => `#${escapeHtml(t)}`).join(' · ')}</p>`
      : '';
  const faqHtml =
    article.faqs.length > 0
      ? `<section aria-label="คำถามที่พบบ่อย"><h2>คำถามที่พบบ่อย (FAQ)</h2><dl>${article.faqs
          .map((item) => `<dt><strong>${escapeHtml(item.q)}</strong></dt><dd>${escapeHtml(item.a)}</dd>`)
          .join('')}</dl></section>`
      : '';

  const updatedDate = article.updatedAt ? article.updatedAt.slice(0, 10) : '';
  const tableSummary =
    tableRowCount > 0 ? `<p>จำนวนรายการข้อมูลในตาราง: <strong>${tableRowCount}</strong> รายการ</p>` : '';

  const html = `<main data-ssr="article" style="max-width:1200px;margin:40px auto;padding:0 24px;font-family:system-ui,sans-serif;line-height:1.7;color:#1c1917;">
  <nav aria-label="Breadcrumb"><a href="${escapeHtml(origin)}/">NHSO9 Knowledge</a> / <a href="${escapeHtml(origin)}/all">คลังความรู้ทั้งหมด</a> / <span>${escapeHtml(article.category)}</span></nav>
  <article itemscope itemtype="https://schema.org/Article">
    <meta itemprop="inLanguage" content="th" />
    <header>
      <p><span itemprop="articleSection">${escapeHtml(article.category)}</span> · ปรับปรุงข้อมูลล่าสุด: ${
        updatedDate
          ? `<time itemprop="dateModified" datetime="${escapeHtml(article.updatedAt)}">${escapeHtml(updatedDate)}</time>`
          : '-'
      } · <code>/k/${escapeHtml(article.slug)}</code></p>
      <h1 itemprop="headline">${escapeHtml(article.title)}</h1>
      ${tagsHtml}
      <p itemprop="description"><strong>สรุปย่อ:</strong> ${escapeHtml(article.summary)}</p>
      ${tableSummary}
      ${article.sourceNote ? `<p><small>แหล่งอ้างอิงเดิม: ${escapeHtml(article.sourceNote)}</small></p>` : ''}
    </header>
    <section itemprop="articleBody">${bodyHtml}</section>
    ${faqHtml}
    <footer style="margin-top:32px;padding-top:16px;border-top:1px solid #e7e5e4;">
      <p><a href="${escapeHtml(origin)}/">กลับหน้าหลัก NHSO9 Knowledge</a> · <a href="${escapeHtml(origin)}/all">ดูคลังความรู้ทั้งหมด</a></p>
    </footer>
  </article>
</main>`;

  return { html, tableRowCount };
}

function renderSsrDirectoryHtml(articles: PublicArticle[], origin: string): string {
  const items = articles
    .map((a) => {
      const tags = a.hashtags.length > 0 ? ` [${a.hashtags.map((t) => `#${escapeHtml(t)}`).join(' ')}]` : '';
      const updated = a.updatedAt ? ` · อัปเดต ${escapeHtml(a.updatedAt.slice(0, 10))}` : '';
      return `<li><a href="${escapeHtml(origin)}/k/${escapeHtml(a.slug)}"><strong>${escapeHtml(a.title)}</strong></a> (<code>/k/${escapeHtml(a.slug)}</code>)${tags}${updated} — ${escapeHtml(a.summary)}</li>`;
    })
    .join('');

  return `<main data-ssr="directory" style="max-width:920px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif;line-height:1.7;color:#1c1917;">
  <header>
    <h1>NHSO9 Knowledge — Public Knowledge Hub for Copilot Chat</h1>
    <p>คลังความรู้สาธารณะแบบ Short URL พร้อม Clean Server-Rendered HTML สำหรับใช้เป็น Knowledge Grounding ใน Microsoft Copilot Chat และ AI Search โดยไม่มีข้อจำกัดเรื่องสิทธิ์ OneDrive หรือ SharePoint</p>
  </header>
  <section>
    <h2>บทความความรู้สาธารณะ (${articles.length})</h2>
    <ul>${items}</ul>
  </section>
  <footer>
    <p><a href="${escapeHtml(origin)}/all">สารบัญทั้งหมด</a> · <a href="${escapeHtml(origin)}/copilot">วิธีเชื่อมต่อ Copilot</a> · <a href="${escapeHtml(origin)}/llms.txt">llms.txt</a> · <a href="${escapeHtml(origin)}/sitemap.xml">sitemap.xml</a></p>
  </footer>
</main>`;
}

function renderPureStaticHtml(meta: {
  title: string;
  description: string;
  keywords?: string;
  canonicalUrl: string;
  ogType?: 'website' | 'article';
  articleMeta?: { publishedTime?: string; modifiedTime?: string; section?: string; tags?: string[] };
  alternates?: Array<{ type: string; href: string }>;
  sitemapUrl?: string;
  jsonLd?: Record<string, unknown>;
  rootHtml: string;
}): string {
  const ogType = meta.ogType || 'article';
  const articleMetaTags = meta.articleMeta
    ? [
        meta.articleMeta.publishedTime
          ? `<meta property="article:published_time" content="${escapeHtml(meta.articleMeta.publishedTime)}" />`
          : '',
        meta.articleMeta.modifiedTime
          ? `<meta property="article:modified_time" content="${escapeHtml(meta.articleMeta.modifiedTime)}" />`
          : '',
        meta.articleMeta.section
          ? `<meta property="article:section" content="${escapeHtml(meta.articleMeta.section)}" />`
          : '',
        ...(meta.articleMeta.tags || []).map((t) => `<meta property="article:tag" content="${escapeHtml(t)}" />`),
      ]
        .filter(Boolean)
        .join('\n    ')
    : '';
  const alternateTags = (meta.alternates || [])
    .map((a) => `<link rel="alternate" type="${escapeHtml(a.type)}" href="${escapeHtml(a.href)}" />`)
    .join('\n    ');

  return `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <meta name="robots" content="${ROBOTS_DIRECTIVE}" />
    ${BING_SITE_AUTH ? `<meta name="msvalidate.01" content="${escapeHtml(BING_SITE_AUTH)}" />` : ''}
    ${meta.keywords ? `<meta name="keywords" content="${escapeHtml(meta.keywords)}" />` : ''}
    <link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />
    ${meta.sitemapUrl ? `<link rel="sitemap" type="application/xml" href="${escapeHtml(meta.sitemapUrl)}" />` : ''}
    ${alternateTags}
    <meta property="og:site_name" content="NHSO9 Knowledge" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />
    <meta property="og:type" content="${ogType}" />
    ${articleMetaTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    ${
      meta.jsonLd
        ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`
        : ''
    }
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; color: #1c1917; background: #fff; margin: 0; }
      table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; }
      th, td { border: 1px solid #d6d3d1; padding: 8px 10px; text-align: left; vertical-align: top; }
      th { background: #f5f5f4; font-weight: 600; }
      .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
    </style>
  </head>
  <body>
    ${meta.rootHtml}
  </body>
</html>`;
}

function injectHeadAndRoot(
  htmlTemplate: string,
  meta: {
    title: string;
    description: string;
    keywords?: string;
    canonicalUrl: string;
    ogType?: 'website' | 'article';
    articleMeta?: { publishedTime?: string; modifiedTime?: string; section?: string; tags?: string[] };
    alternates?: Array<{ type: string; href: string }>;
    sitemapUrl?: string;
    jsonLd?: Record<string, unknown>;
    initialStateScript?: string;
    rootHtml: string;
  },
): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeUrl = escapeHtml(meta.canonicalUrl);
  const ogType = meta.ogType || 'website';

  let out = htmlTemplate
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${ROBOTS_DIRECTIVE}" />`,
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${ogType}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    );

  if (meta.sitemapUrl) {
    out = out.replace(
      /<link\s+rel="sitemap"\s+type="application\/xml"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="sitemap" type="application/xml" href="${escapeHtml(meta.sitemapUrl)}" />`,
    );
  }

  const extraHeadTags = [
    BING_SITE_AUTH ? `<meta name="msvalidate.01" content="${escapeHtml(BING_SITE_AUTH)}" />` : '',
    meta.keywords ? `<meta name="keywords" content="${escapeHtml(meta.keywords)}" />` : '',
    `<link rel="canonical" href="${safeUrl}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    ...(meta.alternates || []).map(
      (a) => `<link rel="alternate" type="${escapeHtml(a.type)}" href="${escapeHtml(a.href)}" />`,
    ),
    ...(meta.articleMeta
      ? [
          meta.articleMeta.publishedTime
            ? `<meta property="article:published_time" content="${escapeHtml(meta.articleMeta.publishedTime)}" />`
            : '',
          meta.articleMeta.modifiedTime
            ? `<meta property="article:modified_time" content="${escapeHtml(meta.articleMeta.modifiedTime)}" />`
            : '',
          meta.articleMeta.section
            ? `<meta property="article:section" content="${escapeHtml(meta.articleMeta.section)}" />`
            : '',
          ...(meta.articleMeta.tags || []).map((t) => `<meta property="article:tag" content="${escapeHtml(t)}" />`),
        ]
      : []),
    meta.jsonLd
      ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  out = out.replace('</head>', `    ${extraHeadTags}\n  </head>`);
  out = out.replace('<div id="root"></div>', `<div id="root">${meta.rootHtml}</div>`);
  if (meta.initialStateScript) {
    out = out.replace('</body>', `    ${meta.initialStateScript}\n  </body>`);
  }
  return out;
}

const RESERVED_TOP_ROUTES = new Set([
  'all',
  'care-plan',
  'ltc-care-plan',
  'watchlist',
  'staff',
  'copilot',
  'studio',
  'k',
  'api',
  'assets',
  'src',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'favicon.ico',
  'bingsiteauth.xml',
  `${INDEXNOW_KEY}.txt`,
]);

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json());

  // IndexNow verification file
  app.get(`/${INDEXNOW_KEY}.txt`, (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain; charset=utf-8').send(INDEXNOW_KEY);
  });

  // Bing Webmaster Tools XML ownership verification file (enabled when BING_SITE_AUTH secret is set)
  app.get('/BingSiteAuth.xml', (_req, res) => {
    if (!BING_SITE_AUTH) {
      res.status(404).type('text/plain; charset=utf-8').send('BING_SITE_AUTH not configured.');
      return;
    }
    const xml = `<?xml version="1.0"?>\n<users>\n\t<user>${escapeHtml(BING_SITE_AUTH)}</user>\n</users>\n`;
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml; charset=utf-8').send(xml);
  });

  // Machine-readable & AI / Search crawler endpoints
  app.get('/robots.txt', (req, res) => {
    const origin = getOrigin(req);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res
      .type('text/plain; charset=utf-8')
      .send(
        [
          'User-agent: Bingbot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: msnbot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: OAI-SearchBot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: GPTBot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: ChatGPT-User',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: ClaudeBot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: PerplexityBot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: Googlebot',
          'Allow: /',
          'Disallow: /staff',
          '',
          'User-agent: *',
          'Allow: /',
          'Disallow: /staff',
          'Disallow: /staff/',
          'Disallow: /staff.html',
          '',
          `Sitemap: ${origin}/sitemap.xml`,
          '',
        ].join('\n'),
      );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const origin = getOrigin(req);
    const articles = await fetchPublicArticles(500);
    const latestMod = articles[0]?.updatedAt ? articles[0].updatedAt.slice(0, 10) : '';
    const lastmodTag = (dateStr: string) => (dateStr ? `<lastmod>${escapeHtml(dateStr)}</lastmod>` : '');
    const urls = [
      `<url><loc>${escapeHtml(origin)}/</loc>${lastmodTag(latestMod)}<changefreq>daily</changefreq><priority>1.0</priority></url>`,
      `<url><loc>${escapeHtml(origin)}/care-plan</loc>${lastmodTag(latestMod)}<changefreq>daily</changefreq><priority>0.95</priority></url>`,
      `<url><loc>${escapeHtml(origin)}/ltc-care-plan</loc><lastmod>2026-12-27</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`,
      `<url><loc>${escapeHtml(origin)}/care-plan/watchlist</loc>${lastmodTag(latestMod)}<changefreq>daily</changefreq><priority>0.85</priority></url>`,
      `<url><loc>${escapeHtml(origin)}/all</loc>${lastmodTag(latestMod)}<changefreq>daily</changefreq><priority>0.8</priority></url>`,
      `<url><loc>${escapeHtml(origin)}/copilot</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
      ...articles.map(
        (a) =>
          `<url><loc>${escapeHtml(origin)}/k/${escapeHtml(a.slug)}</loc>${lastmodTag(
            a.updatedAt ? a.updatedAt.slice(0, 10) : '',
          )}<changefreq>weekly</changefreq><priority>0.9</priority></url>`,
      ),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${urls.join('\n  ')}\n</urlset>\n`;
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    sendCompressed(req, res, 200, 'application/xml; charset=utf-8', xml);
  });

  app.get('/llms.txt', async (req, res) => {
    const origin = getOrigin(req);
    const articles = await fetchPublicArticles(500);
    const lines = [
      '# NHSO9 Knowledge — Public Knowledge Hub for Copilot Chat',
      '',
      '> Public, authentication-free knowledge pages with short URLs optimized for Microsoft Copilot Chat and AI search grounding.',
      '',
      `Base URL: ${origin}`,
      `Sitemap: ${origin}/sitemap.xml`,
      `Robots: ${origin}/robots.txt`,
      '',
      '## Public Knowledge Pages',
      '',
      `- [การดำเนินการ Care Plan กองทุน LTC เขต 9](${origin}/care-plan) (JSON API: ${origin}/api/care-plan) — แดชบอร์ดติดตามกองทุน LTC และหน่วยจัดบริการ 4 จังหวัด เขต 9 นครราชสีมา`,
      `- [LTC Care Plan เขต 9 (ณ 27 ธันวาคม 2569)](${origin}/ltc-care-plan) (JSON API: ${origin}/api/ltc-care-plan) — วิเคราะห์จากไฟล์ดิบ ${LTC_CARE_PLAN_25691227_META.rawFileName} จับคู่ชื่อหน่วยบริการกับไฟล์เดิม (${LTC_CARE_PLAN_25691227.totals.funds} กองทุน, ${LTC_CARE_PLAN_25691227.totals.units} หน่วยจัดบริการ)`,
      `- [บัญชีเร่งรัด LTC รายกองทุน (LTC Priority Watchlist)](${origin}/care-plan/watchlist) — หน้าบันทึกและติดตามกองทุนที่ต้องเร่งรัดระดับเขต`,
      ...articles.map((a) => {
        const tagStr = a.hashtags.length > 0 ? ` (${a.hashtags.map((t) => `#${t}`).join(' ')})` : '';
        const updated = a.updatedAt ? ` [Updated: ${a.updatedAt.slice(0, 10)}]` : '';
        return `- [${a.title}](${origin}/k/${a.slug}) (Markdown: ${origin}/k/${a.slug}.md | Text: ${origin}/k/${a.slug}.txt) — [${a.category}]${updated}${tagStr} ${a.summary}`;
      }),
    ];
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    sendCompressed(req, res, 200, 'text/plain; charset=utf-8', lines.join('\n'));
  });

  app.get('/k/:slug.md', async (req, res) => {
    const slug = req.params.slug.toLowerCase();
    const article = await fetchPublicArticle(slug);
    if (!article) {
      res.status(404).type('text/plain; charset=utf-8').send('404 Knowledge page not found or private.');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
    sendCompressed(req, res, 200, 'text/markdown; charset=utf-8', articleToMarkdown(article, getOrigin(req)));
  });

  app.get('/k/:slug.txt', async (req, res) => {
    const slug = req.params.slug.toLowerCase();
    const article = await fetchPublicArticle(slug);
    if (!article) {
      res.status(404).type('text/plain; charset=utf-8').send('404 Knowledge page not found or private.');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
    sendCompressed(req, res, 200, 'text/plain; charset=utf-8', articleToMarkdown(article, getOrigin(req)));
  });

  // Standalone zero-JS static HTML export (ready for GitHub Pages / Cloudflare Pages / Bing direct crawling)
  app.get('/k/:slug.html', async (req, res) => {
    const slug = req.params.slug.toLowerCase();
    const origin = getOrigin(req);
    const article = await fetchPublicArticle(slug);
    if (!article) {
      res.status(404).type('text/plain; charset=utf-8').send('404 Knowledge page not found or private.');
      return;
    }
    const { html: rootHtml, tableRowCount } = renderSsrArticleHtml(article, origin);
    const jsonLd = buildArticleJsonLd(article, origin, tableRowCount);
    const staticHtml = renderPureStaticHtml({
      title: `${article.title} — NHSO9 Knowledge`,
      description: article.summary,
      keywords: article.hashtags.join(', '),
      canonicalUrl: `${origin}/k/${article.slug}`,
      ogType: 'article',
      sitemapUrl: `${origin}/sitemap.xml`,
      alternates: [
        { type: 'text/markdown', href: `${origin}/k/${article.slug}.md` },
        { type: 'text/plain', href: `${origin}/k/${article.slug}.txt` },
      ],
      articleMeta: {
        publishedTime: article.createdAt || undefined,
        modifiedTime: article.updatedAt || undefined,
        section: article.category || undefined,
        tags: article.hashtags,
      },
      jsonLd,
      rootHtml,
    });
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${article.slug}.html"`);
    }
    sendCompressed(req, res, 200, 'text/html; charset=utf-8', staticHtml);
  });

  app.get('/api/public-articles', async (_req, res) => {
    const articles = await fetchPublicArticles(100);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({ articles });
  });

  app.get('/api/public-articles/:slug', async (req, res) => {
    const article = await fetchPublicArticle(req.params.slug.toLowerCase());
    if (!article) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json({ article });
  });

  let carePlanCache: { data: CarePlanDataset; expiresAt: number } | null = null;
  const getCachedCarePlan = async (forceRefresh = false): Promise<CarePlanDataset> => {
    const now = Date.now();
    if (!forceRefresh && carePlanCache && carePlanCache.expiresAt > now) {
      return carePlanCache.data;
    }
    const fresh = await fetchCarePlanDataset();
    carePlanCache = { data: fresh, expiresAt: now + 5 * 60 * 1000 };
    return fresh;
  };

  const renderCarePlanSsrHtml = (ds: CarePlanDataset, origin: string): string => {
    const provinceRows = ds.provinces
      .map(
        (p) =>
          `<tr><td>${escapeHtml(p.province)}</td><td>${p.totalFunds}</td><td>${p.approved2569 + p.approved2570}</td><td>${p.ending2569}</td><td>${p.inactiveContinuous}</td><td>${p.inactive2568_2570}</td><td>${p.totalUnits}</td><td>${p.activeRatePct.toFixed(2)}%</td></tr>`,
      )
      .join('');
    const hasTracking = ds.funds.some((f) => f.activeCpTotal !== undefined || Boolean(f.earliestEndDate));
    const fundRows = ds.funds
      .map(
        (f) =>
          `<tr><td>${escapeHtml(f.fundCode)}</td><td>${escapeHtml(f.fundName)}</td><td>${escapeHtml(f.province)}</td><td>${escapeHtml(f.district)}</td><td>${escapeHtml(f.subdistrict)}</td><td>${escapeHtml(f.status)}</td>${
            hasTracking
              ? `<td>${f.activeCp2569 ?? 0}</td><td>${f.activeCp2570 ?? 0}</td><td>${f.activeCpTotal ?? 0}</td><td>${escapeHtml(f.earliestEndDate ? `${formatThaiDateBE(f.earliestEndDate)} (${f.earliestEndDate})` : '-')}</td>`
              : ''
          }</tr>`,
      )
      .join('');
    const unitRows = ds.units
      .map(
        (u) =>
          `<tr><td>${escapeHtml(u.unitCode)}</td><td>${escapeHtml(u.unitName)}</td><td>${escapeHtml(u.affiliation)}</td><td>${escapeHtml(u.fundCode)}</td><td>${escapeHtml(u.fundName || '-')}</td><td>${escapeHtml(u.province)}</td><td>${escapeHtml(u.district)}</td><td>${escapeHtml(u.subdistrict)}</td><td>${escapeHtml(u.status)}</td></tr>`,
      )
      .join('');

    return `<main class="max-w-6xl mx-auto px-4 py-8">
  <header>
    <p><a href="${escapeHtml(origin)}/">NHSO9 Knowledge</a> / Care Plan กองทุน LTC เขต 9</p>
    <h1>${escapeHtml(ds.title)}</h1>
    <p>ข้อมูล ณ ${escapeHtml(ds.asOf)} · กองทุน LTC ทั้งหมด ${ds.totals.funds} กองทุน · อนุมัติปี 2569–2570 จำนวน ${ds.totals.activeFunds} กองทุน (${ds.totals.activeRatePct.toFixed(2)}%) · สิ้นสุดปี 2569 จำนวน ${ds.totals.ending2569} กองทุน · ขาดดำเนินการ ${ds.totals.inactiveTotal} กองทุน · หน่วยจัดบริการ ${ds.totals.units} หน่วย${
      hasTracking && ds.totals.activeCpTotal !== undefined
        ? ` · CP อนุมัติที่ยังไม่ถึงวันสิ้นสุดข้อตกลง ${ds.totals.activeCpTotal.toLocaleString()} ราย (2569: ${(ds.totals.activeCp2569 ?? 0).toLocaleString()} · 2570: ${(ds.totals.activeCp2570 ?? 0).toLocaleString()})`
        : ''
    }</p>
  </header>
  <section>
    <h2>สรุปรายจังหวัด</h2>
    <table aria-label="สรุป Care Plan แยกรายจังหวัด">
      <thead><tr><th scope="col">จังหวัด</th><th scope="col">กองทุนทั้งหมด</th><th scope="col">อนุมัติ 2569–2570</th><th scope="col">สิ้นสุด 2569</th><th scope="col">ขาดต่อเนื่อง</th><th scope="col">ขาด 2568–2570</th><th scope="col">หน่วยจัดบริการ</th><th scope="col">ร้อยละอนุมัติ</th></tr></thead>
      <tbody>${provinceRows}</tbody>
    </table>
  </section>
  <section>
    <h2>รายชื่อกองทุน LTC (${ds.totals.funds} กองทุน)</h2>
    <table aria-label="รายชื่อกองทุน LTC เขต 9">
      <thead><tr><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด</th><th scope="col">อำเภอ</th><th scope="col">ตำบล</th><th scope="col">สรุปการดำเนินการ</th>${
        hasTracking
          ? '<th scope="col">CP 2569 (ยังไม่สิ้นสุด)</th><th scope="col">CP 2570 (ยังไม่สิ้นสุด)</th><th scope="col">รวม CP</th><th scope="col">วันที่สิ้นสุดข้อตกลงเร็วที่สุด</th>'
          : ''
      }</tr></thead>
      <tbody>${fundRows}</tbody>
    </table>
  </section>
  <section>
    <h2>รายชื่อหน่วยจัดบริการ (${ds.totals.units} หน่วย)</h2>
    <table aria-label="รายชื่อหน่วยจัดบริการ LTC เขต 9">
      <thead><tr><th scope="col">รหัสหน่วยจัดบริการ</th><th scope="col">ชื่อหน่วยบริการ</th><th scope="col">สังกัด</th><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด</th><th scope="col">อำเภอ</th><th scope="col">ตำบล</th><th scope="col">สถานะกองทุน</th></tr></thead>
      <tbody>${unitRows}</tbody>
    </table>
  </section>
</main>`;
  };

  app.get('/api/care-plan', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const ds = await getCachedCarePlan(forceRefresh);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', forceRefresh ? 'no-cache' : 'public, max-age=180, s-maxage=300');
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const province = typeof req.query.province === 'string' ? req.query.province : '';
      const district = typeof req.query.district === 'string' ? req.query.district : '';
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      if (q || province || district || status) {
        const limit = Number(req.query.limit) || 20;
        res.json(queryCarePlan(ds, { q, province, district, status, limit }));
        return;
      }
      res.json(ds);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to load Google Sheets dataset',
      });
    }
  });

  app.get('/care-plan', async (req, res, next) => {
    try {
      const origin = getOrigin(req);
      const template = await loadHtmlTemplate(req.originalUrl);
      const ds = await getCachedCarePlan(false);
      const canonicalUrl = `${origin}/care-plan`;
      const jsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Dataset',
            name: ds.title,
            description: `แดชบอร์ดติดตามการดำเนินการ Care Plan กองทุน LTC เขต 9 นครราชสีมา ข้อมูล ณ ${ds.asOf} ครอบคลุม ${ds.totals.funds} กองทุน และ ${ds.totals.units} หน่วยจัดบริการ`,
            url: canonicalUrl,
            inLanguage: 'th',
            isAccessibleForFree: true,
            dateModified: ds.fetchedAt,
          },
        ],
      };
      const meta = {
        title: 'แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge',
        description: `สรุปและค้นหาสถานะการจัดทำ Care Plan กองทุน LTC เขต 9 นครราชสีมา (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ) ข้อมูล ณ ${ds.asOf}`,
        canonicalUrl,
        ogType: 'article' as const,
        sitemapUrl: `${origin}/sitemap.xml`,
        jsonLd,
        initialStateScript: '',
        rootHtml: renderCarePlanSsrHtml(ds, origin),
      };
      const html = isExplicitStaticQuery(req)
        ? renderPureStaticHtml(meta)
        : injectHeadAndRoot(template, meta);
      res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300, stale-while-revalidate=3600');
      res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
      res.setHeader('Link', `<${canonicalUrl}>; rel="canonical", <${origin}/sitemap.xml>; rel="sitemap"`);
      sendCompressed(req, res, 200, 'text/html; charset=utf-8', html);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/ltc-care-plan', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const province = typeof req.query.province === 'string' ? req.query.province : '';
    const district = typeof req.query.district === 'string' ? req.query.district : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    if (q || province || district || status) {
      const limit = Number(req.query.limit) || 20;
      res.json(queryCarePlan(LTC_CARE_PLAN_25691227, { q, province, district, status, limit }));
      return;
    }
    res.json({ ...LTC_CARE_PLAN_25691227, analysis: LTC_CARE_PLAN_25691227_META });
  });

  app.get('/ltc-care-plan', async (req, res, next) => {
    try {
      const origin = getOrigin(req);
      const template = await loadHtmlTemplate(req.originalUrl);
      const ds = LTC_CARE_PLAN_25691227;
      const canonicalUrl = `${origin}/ltc-care-plan`;
      const jsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Dataset',
            name: 'LTC Care Plan เขต 9',
            description: `แดชบอร์ด LTC Care Plan เขต 9 ข้อมูล ณ ${ds.asOf} วิเคราะห์เทียบไฟล์เดิม ครอบคลุม ${ds.totals.funds} กองทุน และ ${ds.totals.units} หน่วยจัดบริการ`,
            url: canonicalUrl,
            inLanguage: 'th',
            isAccessibleForFree: true,
            dateModified: ds.fetchedAt,
          },
        ],
      };
      const meta = {
        title: 'LTC Care Plan เขต 9 (ณ 27 ธันวาคม 2569) — NHSO9 Knowledge',
        description: `วิเคราะห์ข้อมูล LTC Care Plan เขต 9 ณ ${ds.asOf} (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ) เทียบข้อมูลเดิมและจับคู่ชื่อหน่วยบริการ`,
        canonicalUrl,
        ogType: 'article' as const,
        sitemapUrl: `${origin}/sitemap.xml`,
        jsonLd,
        initialStateScript: '',
        rootHtml: renderCarePlanSsrHtml(ds, origin),
      };
      const html = isExplicitStaticQuery(req)
        ? renderPureStaticHtml(meta)
        : injectHeadAndRoot(template, meta);
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600');
      res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
      res.setHeader('Link', `<${canonicalUrl}>; rel="canonical", <${origin}/sitemap.xml>; rel="sitemap"`);
      sendCompressed(req, res, 200, 'text/html; charset=utf-8', html);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/indexnow', async (req, res) => {
    try {
      const origin = getOrigin(req);
      const parsedOrigin = new URL(origin);
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
      let urlList: string[] = [];

      if (slug && /^[a-z0-9][a-z0-9-]{0,47}$/.test(slug)) {
        urlList = [`${origin}/k/${slug}`, `${origin}/${slug}`];
      } else {
        const articles = await fetchPublicArticles(100);
        urlList = [
          `${origin}/`,
          `${origin}/all`,
          ...articles.map((a) => `${origin}/k/${a.slug}`),
        ];
      }

      const payload = {
        host: parsedOrigin.hostname,
        key: INDEXNOW_KEY,
        keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
        urlList,
      };

      const resp = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
      });

      res.json({
        ok: resp.ok || resp.status === 202,
        status: resp.status,
        host: parsedOrigin.hostname,
        submittedUrls: urlList,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        status: 500,
        error: err instanceof Error ? err.message : 'IndexNow submission failed',
      });
    }
  });

  let vite: Awaited<ReturnType<typeof import('vite').createServer>> | undefined;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
  }

  async function loadHtmlTemplate(url: string): Promise<string> {
    if (!isProd && vite) {
      const rawHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
      return vite.transformIndexHtml(url, rawHtml);
    }
    return fs.readFileSync(path.resolve(__dirname, 'dist', 'index.html'), 'utf8');
  }

  // Shared SSR article response builder for both /k/:slug and /:slug
  async function sendArticleResponse(
    req: express.Request,
    res: express.Response,
    article: PublicArticle,
    origin: string,
    template: string,
  ): Promise<void> {
    const canonicalUrl = `${origin}/k/${article.slug}`;
    const { html: rootHtml, tableRowCount } = renderSsrArticleHtml(article, origin);
    const jsonLd = buildArticleJsonLd(article, origin, tableRowCount);

    const cleanTitle = article.title.replace(/\s+/g, ' ').trim();
    const seoTitle =
      `${cleanTitle} — NHSO9 Knowledge`.length <= 60
        ? `${cleanTitle} — NHSO9 Knowledge`
        : cleanTitle.length <= 60
          ? cleanTitle
          : cleanTitle.slice(0, 59).trimEnd() + '…';
    const rawDesc = article.summary.replace(/\s+/g, ' ').trim();
    const seoDesc =
      rawDesc.length > 155
        ? (() => {
            const cut = rawDesc.slice(0, 154);
            const sp = cut.lastIndexOf(' ');
            return (sp > 100 ? cut.slice(0, sp) : cut).trimEnd() + '…';
          })()
        : rawDesc.length < 50
          ? `${rawDesc} — ${cleanTitle} | NHSO9 Knowledge`.slice(0, 155)
          : rawDesc;

    const articleMeta = {
      title: seoTitle,
      description: seoDesc,
      keywords: article.hashtags.join(', '),
      canonicalUrl,
      ogType: 'article' as const,
      sitemapUrl: `${origin}/sitemap.xml`,
      alternates: [
        { type: 'text/markdown', href: `${origin}/k/${article.slug}.md` },
        { type: 'text/plain', href: `${origin}/k/${article.slug}.txt` },
      ],
      articleMeta: {
        publishedTime: article.createdAt || undefined,
        modifiedTime: article.updatedAt || undefined,
        section: article.category || undefined,
        tags: article.hashtags,
      },
      jsonLd,
      initialStateScript: buildArticleInitialStateScript(article),
      rootHtml,
    };

    const html = isExplicitStaticQuery(req)
      ? renderPureStaticHtml(articleMeta)
      : injectHeadAndRoot(template, articleMeta);

    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400');
    res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
    res.setHeader('Link', `<${canonicalUrl}>; rel="canonical", <${origin}/sitemap.xml>; rel="sitemap"`);
    sendCompressed(req, res, 200, 'text/html; charset=utf-8', html);
  }

  // Canonical short URL SSR + SPA handler: /k/:slug
  app.get('/k/:slug', async (req, res, next) => {
    try {
      const slug = req.params.slug.toLowerCase();
      const origin = getOrigin(req);
      const template = await loadHtmlTemplate(req.originalUrl);
      const article = await fetchPublicArticle(slug);

      if (!article) {
        const notFoundMeta = {
          title: 'ไม่พบบทความ — NHSO9 Knowledge',
          description: 'ไม่พบบทความสาธารณะที่ URL นี้ หรือบทความถูกตั้งค่าเป็นฉบับร่าง',
          canonicalUrl: `${origin}/k/${slug}`,
          sitemapUrl: `${origin}/sitemap.xml`,
          rootHtml: `<main style="max-width:640px;margin:60px auto;padding:0 20px;font-family:system-ui,sans-serif;"><h1>ไม่พบบทความสาธารณะ</h1><p>หน้า <code>/k/${escapeHtml(slug)}</code> อาจยังไม่ได้เผยแพร่หรือถูกตั้งค่าเป็นส่วนตัว</p><p><a href="${escapeHtml(origin)}/">กลับหน้าหลัก NHSO9 Knowledge</a></p></main>`,
        };
        const html = isExplicitStaticQuery(req)
          ? renderPureStaticHtml(notFoundMeta)
          : injectHeadAndRoot(template, notFoundMeta);
        sendCompressed(req, res, 404, 'text/html; charset=utf-8', html);
        return;
      }

      await sendArticleResponse(req, res, article, origin, template);
    } catch (err) {
      next(err);
    }
  });

  // Non-public staff route: serve bare SPA shell with noindex/no-store (content gated by client auth + Firestore rules)
  app.get(['/staff', '/staff/', '/staff.html'], async (req, res, next) => {
    try {
      const origin = getOrigin(req);
      const template = await loadHtmlTemplate(req.originalUrl);
      const privateHtml = injectHeadAndRoot(template, {
        title: 'เข้าสู่ระบบ — NHSO9 Knowledge',
        description: 'หน้านี้ปิดการเข้าถึงแบบสาธารณะ กรุณาเข้าสู่ระบบด้วยบัญชี Google',
        canonicalUrl: `${origin}/staff`,
        ogType: 'website',
        rootHtml: '',
      }).replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
        '<meta name="robots" content="noindex, nofollow, noarchive" />',
      );
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      sendCompressed(req, res, 200, 'text/html; charset=utf-8', privateHtml);
    } catch (err) {
      next(err);
    }
  });

  // Catch-all SPA + SSR directory / single-segment short-slug support
  app.get('*', async (req, res, next) => {
    try {
      const reqPath = req.path;
      if (reqPath.includes('.') && !reqPath.endsWith('.html')) {
        next();
        return;
      }

      const origin = getOrigin(req);
      const template = await loadHtmlTemplate(req.originalUrl);

      // Single-segment short-link support (e.g. /ndp-list -> renders /k/ndp-list SSR article)
      const trimmed = reqPath.replace(/^\/+|\/+$/g, '');
      if (trimmed && !trimmed.includes('/') && !RESERVED_TOP_ROUTES.has(trimmed.toLowerCase())) {
        const slug = trimmed.toLowerCase();
        const article = await fetchPublicArticle(slug);
        if (article) {
          await sendArticleResponse(req, res, article, origin, template);
          return;
        }
      }

      const articles = await fetchPublicArticles(100);
      const lightweightArticles = articles.map(stripArticleContent);
      const dirCanonical = `${origin}${reqPath === '/' ? '' : reqPath}`;
      const dirJsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'NHSO9 Knowledge',
        url: `${origin}/`,
        inLanguage: 'th',
        description:
          'Public knowledge base with ultra-short URLs and clean server-rendered HTML designed for Microsoft Copilot Chat and AI search grounding.',
      };
      const dirMeta = {
        title: 'NHSO9 Knowledge — Public Knowledge Hub for Copilot Chat',
        description:
          'Public knowledge base with ultra-short URLs and clean server-rendered HTML designed for Microsoft Copilot Chat web grounding without OneDrive or SharePoint limits.',
        canonicalUrl: dirCanonical,
        ogType: 'website' as const,
        sitemapUrl: `${origin}/sitemap.xml`,
        jsonLd: dirJsonLd,
        initialStateScript: `<script>window.__INITIAL_ARTICLES__=${JSON.stringify(lightweightArticles).replace(/</g, '\\u003c')};</script>`,
        rootHtml: renderSsrDirectoryHtml(articles, origin),
      };
      const html = isExplicitStaticQuery(req)
        ? renderPureStaticHtml(dirMeta)
        : injectHeadAndRoot(template, dirMeta);
      res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300, stale-while-revalidate=3600');
      res.setHeader('X-Robots-Tag', ROBOTS_DIRECTIVE);
      res.setHeader('Link', `<${dirCanonical}>; rel="canonical", <${origin}/sitemap.xml>; rel="sitemap"`);
      sendCompressed(req, res, 200, 'text/html; charset=utf-8', html);
    } catch (err) {
      next(err);
    }
  });

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NHSO9 Knowledge server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
