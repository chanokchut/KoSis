import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { fetchCarePlanDataset } from '../src/lib/carePlanData.ts';
import { LTC_CARE_PLAN_CURRENT, LTC_CARE_PLAN_CURRENT_META } from '../src/data/ltcCarePlanCurrent.ts';
import { LTC_CARE_PLAN_CURRENT_DETAILS } from '../src/data/ltcCarePlanCurrentDetails.ts';
import { LTC_SURVEY_CURRENT } from '../src/data/ltcSurveyCurrent.ts';
import {
  CARE_PLAN_PROVINCE_PAGES,
  renderCarePlanFundsMarkdown,
  renderCarePlanProvinceFundsCsv,
  renderCarePlanProvinceHtml,
  renderCarePlanProvinceUnitsCsv,
  renderCarePlanStaticHtml,
  renderCarePlanUnitsMarkdown,
} from './build-care-plan-static.ts';
import { renderWatchlistStaticHtml } from './build-watchlist-static.ts';
import type { CarePlanDataset } from '../src/types/carePlan.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.resolve(ROOT_DIR, 'gh-pages-dist');
const INDEXNOW_KEY = 'shortkb2026indexnowkey9a8b7c6d5e4f';
const BING_SITE_AUTH = (process.env.BING_SITE_AUTH || '').replace(/[^a-zA-Z0-9_-]/g, '').trim();
const RESERVED_SLUGS = new Set([
  'k',
  'index',
  'sitemap',
  'robots',
  'llms',
  'bingsiteauth',
  'care-plan',
  'ltc-care-plan',
  'ltc-care-plan-api',
  'ltc-care-plan-funds',
  'ltc-care-plan-units',
  'ltc-care-plan-details',
  'ltc-care-plan-survey-api',
  'care-plan-watchlist',
  'watchlist',
  'staff',
  'care-plan-chaiyaphum',
  'care-plan-korat',
  'care-plan-buriram',
  'care-plan-surin',
  'care-plan-api',
  'care-plan-funds',
  'care-plan-units',
  INDEXNOW_KEY,
]);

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

function getBaseUrl(): string {
  const cliArg = process.argv.find((a) => a.startsWith('--base-url='));
  const raw = cliArg ? cliArg.slice('--base-url='.length) : process.env.PAGES_BASE_URL || '';
  return raw.trim().replace(/\/+$/, '');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateGraphemes(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const target = Math.max(1, maxLen - 1);
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter('th', { granularity: 'grapheme' });
    let out = '';
    for (const part of seg.segment(text)) {
      if (out.length + part.segment.length > target) break;
      out += part.segment;
    }
    return out.trimEnd() + '…';
  }
  return text.slice(0, target).trimEnd() + '…';
}

function buildSeoTitle(rawTitle: string, brand = 'NHSO9 Knowledge', maxLen = 60): string {
  const clean = rawTitle.replace(/\s+/g, ' ').trim();
  const full = `${clean} — ${brand}`;
  if (full.length <= maxLen) return full;
  if (clean.length <= maxLen) return clean;
  return truncateGraphemes(clean, maxLen);
}

function buildSeoDescription(rawSummary: string, rawTitle: string, maxLen = 155): string {
  let clean = rawSummary.replace(/\s+/g, ' ').trim();
  if (clean.length > maxLen) {
    // Prefer cutting at a space boundary near the end so Thai/English words stay whole
    const soft = truncateGraphemes(clean, maxLen);
    const lastSpace = soft.lastIndexOf(' ');
    if (lastSpace > Math.floor(maxLen * 0.65)) {
      return soft.slice(0, lastSpace).trimEnd() + '…';
    }
    return soft;
  }
  if (clean.length < 50) {
    const titleClean = rawTitle.replace(/\s+/g, ' ').trim();
    const includesTitle = clean && titleClean && clean.toLowerCase().includes(titleClean.toLowerCase());
    const expanded = !clean
      ? `${titleClean} — คลังความรู้ NHSO9 Knowledge`
      : includesTitle
        ? `${clean} — เอกสารและตัวอย่างบนคลังความรู้ NHSO9 Knowledge`
        : `${clean} — ${titleClean} | NHSO9 Knowledge`;
    return expanded.length <= maxLen ? expanded : truncateGraphemes(expanded, maxLen);
  }
  return clean;
}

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

function parseArticleDocument(doc: { fields?: Record<string, Record<string, unknown>> }): PublicArticle | null {
  if (!doc || !doc.fields) return null;
  const f = doc.fields;
  if (parseFirestoreValue(f.isPublic) !== true) return null;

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

async function fetchPublicArticles(): Promise<PublicArticle[]> {
  const cfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  const fbConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseConfigFile;
  const base = `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${fbConfig.firestoreDatabaseId}/documents`;

  const res = await fetch(`${base}:runQuery`, {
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
        limit: 500,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Firestore query failed with HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, Record<string, unknown>> } }>;
  const articles: PublicArticle[] = [];
  for (const row of rows) {
    if (row.document) {
      const parsed = parseArticleDocument(row.document);
      if (parsed && parsed.slug && /^[a-z0-9][a-z0-9-]{0,47}$/.test(parsed.slug)) {
        articles.push(parsed);
      }
    }
  }
  return articles.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

function enhanceTables(rawHtml: string, title: string): { html: string; rowCount: number } {
  const safeCaption = escapeHtml(title);
  const tbodyMatches = rawHtml.match(/<tbody>([\s\S]*?)<\/tbody>/gi) || [];
  let rowCount = 0;
  for (const tbody of tbodyMatches) {
    rowCount += (tbody.match(/<tr>/gi) || []).length;
  }
  const html = rawHtml
    .replace(/<table>/gi, `<div class="table-wrap"><table aria-label="${safeCaption}"><caption class="sr-only">${safeCaption}</caption>`)
    .replace(/<\/table>/gi, '</table></div>')
    .replace(/<th>/gi, '<th scope="col">');
  return { html, rowCount };
}

function getArticleCanonicalUrl(slug: string, baseUrl: string): string {
  const pathPrefix = RESERVED_SLUGS.has(slug) ? `/k/${slug}/` : `/${slug}/`;
  return baseUrl ? `${baseUrl}${pathPrefix}` : pathPrefix;
}

function articleToMarkdown(article: PublicArticle, baseUrl: string): string {
  const url = getArticleCanonicalUrl(article.slug, baseUrl);
  const tagsLine = article.hashtags.length > 0 ? `- Hashtags: ${article.hashtags.map((t) => `#${t}`).join(' ')}` : '';
  const lines = [
    `# ${article.title}`,
    '',
    `- URL: ${url}`,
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

function buildJsonLd(article: PublicArticle, baseUrl: string, tableRowCount: number): Record<string, unknown> {
  const canonicalUrl = baseUrl ? getArticleCanonicalUrl(article.slug, baseUrl) : `./`;
  const rootUrl = baseUrl ? `${baseUrl}/` : '../';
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
      publisher: { '@type': 'Organization', name: 'NHSO9 Knowledge', url: rootUrl },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      url: canonicalUrl,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NHSO9 Knowledge', item: rootUrl },
        { '@type': 'ListItem', position: 2, name: article.title, item: canonicalUrl },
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
    });
  }
  if (article.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: article.faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

const SHARED_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "IBM Plex Sans Thai", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif; color: #1c1917; background: #faf9f6; line-height: 1.65; }
  .wrap { width: 100%; max-width: 1440px; margin: 0 auto; padding: 32px 24px 56px; }
  nav.crumb { font-size: 13px; color: #57534e; margin-bottom: 16px; }
  nav.crumb a { color: #1d4ed8; text-decoration: none; }
  nav.crumb a:hover { text-decoration: underline; }
  .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 28px 32px; }
  .meta { font-size: 13px; color: #57534e; margin: 0 0 8px; }
  h1 { font-size: clamp(22px, 3vw, 32px); line-height: 1.25; margin: 0 0 12px; color: #0c0a09; }
  .tags { font-size: 13px; color: #1e40af; margin: 0 0 16px; }
  .summary { background: #f5f5f4; border: 1px solid #e7e5e4; border-radius: 8px; padding: 14px 18px; margin: 16px 0 24px; }
  .table-wrap { overflow-x: auto; max-height: 75vh; border: 1px solid #e7e5e4; border-radius: 8px; margin: 16px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; background: #fff; }
  th, td { border-bottom: 1px solid #e7e5e4; border-right: 1px solid #f5f5f4; padding: 8px 12px; text-align: left; vertical-align: top; }
  th { position: sticky; top: 0; background: #f5f5f4; font-weight: 600; color: #1c1917; white-space: nowrap; }
  tbody tr:hover td { background: #fafaf9; }
  .list { list-style: none; padding: 0; margin: 20px 0 0; display: grid; gap: 12px; }
  .list li { background: #fff; border: 1px solid #e7e5e4; border-radius: 10px; padding: 18px 20px; }
  .list a { color: #1d4ed8; font-weight: 600; font-size: 17px; text-decoration: none; }
  .list a:hover { text-decoration: underline; }
  footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid #e7e5e4; font-size: 13px; color: #57534e; }
  footer a { color: #1d4ed8; text-decoration: none; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
  @media (max-width: 640px) { .wrap { padding: 16px 12px 36px; } .card { padding: 18px 16px; } }
`;

function renderArticlePage(article: PublicArticle, baseUrl: string): string {
  const rawBody = marked.parse(article.content, { async: false }) as string;
  const { html: bodyHtml, rowCount } = enhanceTables(rawBody, article.title);
  const canonicalUrl = baseUrl ? getArticleCanonicalUrl(article.slug, baseUrl) : '';
  const displayPath = RESERVED_SLUGS.has(article.slug) ? `/k/${article.slug}/` : `/${article.slug}/`;
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const updatedDate = article.updatedAt ? article.updatedAt.slice(0, 10) : '';
  const tagsText = article.hashtags.length > 0 ? article.hashtags.map((t) => `#${escapeHtml(t)}`).join(' · ') : '';
  const seoTitle = buildSeoTitle(article.title);
  const seoDesc = buildSeoDescription(article.summary, article.title);
  const jsonLd = buildJsonLd(article, baseUrl, rowCount);
  const faqHtml =
    article.faqs.length > 0
      ? `<section><h2>คำถามที่พบบ่อย (FAQ)</h2><dl>${article.faqs
          .map((i) => `<dt><strong>${escapeHtml(i.q)}</strong></dt><dd>${escapeHtml(i.a)}</dd>`)
          .join('')}</dl></section>`
      : '';

  return `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(seoTitle)}</title>
    <link rel="icon" type="image/svg+xml" href="${escapeHtml(faviconHref)}" />
    <meta name="description" content="${escapeHtml(seoDesc)}" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
    ${BING_SITE_AUTH ? `<meta name="msvalidate.01" content="${escapeHtml(BING_SITE_AUTH)}" />` : ''}
    ${article.hashtags.length > 0 ? `<meta name="keywords" content="${escapeHtml(article.hashtags.join(', '))}" />` : ''}
    ${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : ''}
    ${baseUrl ? `<link rel="sitemap" type="application/xml" href="${escapeHtml(`${baseUrl}/sitemap.xml`)}" />` : ''}
    <meta property="og:site_name" content="NHSO9 Knowledge" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeHtml(seoTitle)}" />
    <meta property="og:description" content="${escapeHtml(seoDesc)}" />
    ${canonicalUrl ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />` : ''}
    ${article.updatedAt ? `<meta property="article:modified_time" content="${escapeHtml(article.updatedAt)}" />` : ''}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(seoTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(seoDesc)}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <style>${SHARED_CSS}</style>
  </head>
  <body>
    <main class="wrap">
      <nav class="crumb" aria-label="Breadcrumb"><a href="${escapeHtml(homeHref)}">NHSO9 Knowledge</a> / <span>${escapeHtml(article.category)}</span></nav>
      <article class="card" itemscope itemtype="https://schema.org/Article">
        <meta itemprop="inLanguage" content="th" />
        <header>
          <p class="meta"><span itemprop="articleSection">${escapeHtml(article.category)}</span>${
            updatedDate
              ? ` · ปรับปรุงข้อมูลล่าสุด: <time itemprop="dateModified" datetime="${escapeHtml(article.updatedAt)}">${escapeHtml(updatedDate)}</time>`
              : ''
          } · <code>${escapeHtml(displayPath)}</code></p>
          <h1 itemprop="headline">${escapeHtml(article.title)}</h1>
          ${tagsText ? `<p class="tags">${tagsText}</p>` : ''}
          <div class="summary" itemprop="description"><strong>สรุปย่อ:</strong> ${escapeHtml(article.summary)}</div>
          ${rowCount > 0 ? `<p class="meta">จำนวนรายการข้อมูลในตาราง: <strong>${rowCount}</strong> รายการ</p>` : ''}
          ${article.sourceNote ? `<p class="meta">แหล่งอ้างอิงเดิม: ${escapeHtml(article.sourceNote)}</p>` : ''}
        </header>
        <section itemprop="articleBody">${bodyHtml}</section>
        ${faqHtml}
        <footer>
          <a href="${escapeHtml(homeHref)}">กลับหน้าหลักคลังความรู้ NHSO9 Knowledge</a>
        </footer>
      </article>
    </main>
  </body>
</html>
`;
}

function renderIndexPage(
  articles: PublicArticle[],
  baseUrl: string,
  carePlan: CarePlanDataset | null,
): string {
  const canonicalUrl = baseUrl ? `${baseUrl}/` : '';
  const carePlanCard = carePlan
    ? `<li><a href="${escapeHtml(baseUrl ? `${baseUrl}/care-plan/` : './care-plan/')}">${escapeHtml(carePlan.title)}</a><p class="meta">แดชบอร์ด · <code>/care-plan/</code> · ข้อมูล ณ ${escapeHtml(carePlan.asOf)} · ${carePlan.totals.funds} กองทุน · ${carePlan.totals.units} หน่วยจัดบริการ</p><p>ติดตามสถานะการจัดทำ Care Plan แยกรายจังหวัด รายกองทุน และหน่วยจัดบริการ พร้อมแผนที่พื้นที่ 4 จังหวัด 88 อำเภอ</p><p class="meta" style="margin:6px 0 0">แยกรายจังหวัด: ${CARE_PLAN_PROVINCE_PAGES.map((p) => `<a href="${escapeHtml(baseUrl ? `${baseUrl}/${p.slug}/` : `./${p.slug}/`)}" style="font-size:13px">จ.${escapeHtml(p.province)}</a>`).join(' · ')} · <a href="${escapeHtml(baseUrl ? `${baseUrl}/care-plan-watchlist/` : './care-plan-watchlist/')}" style="font-size:13px">บัญชีเร่งรัด (Watchlist)</a></p></li>`
    : '';
  const ltcCarePlanCard = `<li><a href="${escapeHtml(baseUrl ? `${baseUrl}/ltc-care-plan/` : './ltc-care-plan/')}">LTC Care Plan เขต 9 (ข้อมูล ณ ${escapeHtml(LTC_CARE_PLAN_CURRENT.asOf)})</a><p class="meta">แดชบอร์ดวิเคราะห์ · <code>/ltc-care-plan/</code> · ข้อมูล ณ ${escapeHtml(LTC_CARE_PLAN_CURRENT.asOf)} · ${LTC_CARE_PLAN_CURRENT.totals.funds} กองทุน · ${LTC_CARE_PLAN_CURRENT.totals.units} หน่วยจัดบริการ</p><p>วิเคราะห์ข้อมูลดิบไฟล์ ${escapeHtml(LTC_CARE_PLAN_CURRENT_META.rawFileName)} เทียบข้อมูลเดิมและจับคู่ชื่อหน่วยบริการ (อนุมัติปี 2569–2570 จำนวน ${LTC_CARE_PLAN_CURRENT.totals.activeFunds} กองทุน / ${LTC_CARE_PLAN_CURRENT.totals.activeRatePct.toFixed(2)}%)</p></li>`;
  const items = [
    carePlanCard,
    ltcCarePlanCard,
    ...articles.map((a) => {
      const pathPrefix = RESERVED_SLUGS.has(a.slug) ? `/k/${a.slug}/` : `/${a.slug}/`;
      const href = baseUrl ? `${baseUrl}${pathPrefix}` : `.${pathPrefix}`;
      const updated = a.updatedAt ? ` · อัปเดต ${escapeHtml(a.updatedAt.slice(0, 10))}` : '';
      const tags = a.hashtags.length > 0 ? ` · ${a.hashtags.map((t) => `#${escapeHtml(t)}`).join(' ')}` : '';
      return `<li><a href="${escapeHtml(href)}">${escapeHtml(a.title)}</a><p class="meta">${escapeHtml(a.category)} · <code>${escapeHtml(pathPrefix)}</code>${updated}${tags}</p><p>${escapeHtml(a.summary)}</p></li>`;
    }),
  ]
    .filter(Boolean)
    .join('\n      ');

  const indexJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${canonicalUrl || './'}#website`,
        name: 'NHSO9 Knowledge',
        url: canonicalUrl || undefined,
        inLanguage: 'th',
        description: 'คลังความรู้สาธารณะแบบ Static HTML พร้อม Short URL สำหรับ Microsoft Copilot Chat และ AI Search',
      },
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl || './'}#collection`,
        name: 'NHSO9 Knowledge — Public Knowledge Hub',
        url: canonicalUrl || undefined,
        inLanguage: 'th',
        isPartOf: { '@id': `${canonicalUrl || './'}#website` },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: [
            ...(carePlan
              ? [
                  {
                    '@type': 'ListItem',
                    position: 1,
                    name: carePlan.title,
                    url: baseUrl ? `${baseUrl}/care-plan/` : './care-plan/',
                  },
                ]
              : []),
            ...articles.map((a, idx) => ({
              '@type': 'ListItem',
              position: idx + (carePlan ? 2 : 1),
              name: a.title,
              url: getArticleCanonicalUrl(a.slug, baseUrl),
            })),
          ],
        },
      },
    ],
  };

  return `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>NHSO9 Knowledge — Public Knowledge Hub for Microsoft Copilot</title>
    <link rel="icon" type="image/svg+xml" href="${escapeHtml(baseUrl ? `${baseUrl}/favicon.svg` : './favicon.svg')}" />
    <meta name="description" content="คลังความรู้สาธารณะแบบ Static HTML พร้อม Short URL สำหรับ Microsoft Copilot Chat และ AI Search" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
    ${BING_SITE_AUTH ? `<meta name="msvalidate.01" content="${escapeHtml(BING_SITE_AUTH)}" />` : ''}
    ${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : ''}
    ${baseUrl ? `<link rel="sitemap" type="application/xml" href="${escapeHtml(`${baseUrl}/sitemap.xml`)}" />` : ''}
    <script type="application/ld+json">${JSON.stringify(indexJsonLd).replace(/</g, '\\u003c')}</script>
    <style>${SHARED_CSS}</style>
  </head>
  <body>
    <main class="wrap">
      <div class="card">
        <h1>NHSO9 Knowledge — Public Knowledge Hub</h1>
        <p class="meta">คลังความรู้สาธารณะแบบ Static HTML ที่ออกแบบให้ Microsoft Copilot และ Bing Search อ่านข้อมูลได้โดยตรง (${articles.length} หน้า)</p>
        <ul class="list">
          ${items}
        </ul>
        <footer>
          <a href="./sitemap.xml">sitemap.xml</a> · <a href="./robots.txt">robots.txt</a> · <a href="./llms.txt">llms.txt</a>
        </footer>
      </div>
    </main>
  </body>
</html>
`;
}

async function main() {
  const baseUrl = getBaseUrl();
  const articles = await fetchPublicArticles();
  let carePlan: CarePlanDataset | null = null;
  try {
    carePlan = await fetchCarePlanDataset();
  } catch (err) {
    console.warn('Warning: could not fetch Care Plan Google Sheet:', err instanceof Error ? err.message : err);
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT_DIR, 'k'), { recursive: true });

  fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '');
  fs.writeFileSync(path.join(OUT_DIR, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
  const faviconSrc = path.join(ROOT_DIR, 'public', 'favicon.svg');
  if (fs.existsSync(faviconSrc)) {
    fs.copyFileSync(faviconSrc, path.join(OUT_DIR, 'favicon.svg'));
  }
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), renderIndexPage(articles, baseUrl, carePlan), 'utf8');

  if (carePlan) {
    const carePlanDir = path.join(OUT_DIR, 'care-plan');
    fs.mkdirSync(carePlanDir, { recursive: true });
    const carePlanHtml = renderCarePlanStaticHtml(carePlan, baseUrl, BING_SITE_AUTH);
    fs.writeFileSync(path.join(carePlanDir, 'index.html'), carePlanHtml, 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'care-plan.html'), carePlanHtml, 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'care-plan-api.json'), JSON.stringify(carePlan), 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'care-plan-funds.txt'), renderCarePlanFundsMarkdown(carePlan, baseUrl), 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'care-plan-units.txt'), renderCarePlanUnitsMarkdown(carePlan, baseUrl), 'utf8');
    for (const p of CARE_PLAN_PROVINCE_PAGES) {
      const provDir = path.join(OUT_DIR, p.slug);
      fs.mkdirSync(provDir, { recursive: true });
      const provHtml = renderCarePlanProvinceHtml(carePlan, p.province, p.slug, baseUrl, BING_SITE_AUTH);
      fs.writeFileSync(path.join(provDir, 'index.html'), provHtml, 'utf8');
      fs.writeFileSync(path.join(OUT_DIR, `${p.slug}.html`), provHtml, 'utf8');
      fs.writeFileSync(
        path.join(OUT_DIR, `${p.slug}-funds.csv`),
        renderCarePlanProvinceFundsCsv(carePlan, p.province),
        'utf8',
      );
      fs.writeFileSync(
        path.join(OUT_DIR, `${p.slug}-units.csv`),
        renderCarePlanProvinceUnitsCsv(carePlan, p.province),
        'utf8',
      );
    }
  }

  // Always build static LTC Care Plan เขต 9 from the current snapshot pointer
  const ltcDs = LTC_CARE_PLAN_CURRENT;
  const ltcMeta = LTC_CARE_PLAN_CURRENT_META;
  const sign = (n: number, suf = '') => (n > 0 ? `+${n}${suf}` : `${n}${suf}`);
  const statusShortTh = (cat: string, statusText?: string) => {
    switch (cat) {
      case 'approved_2570':
        return 'อนุมัติ CP ปี 2570';
      case 'approved_2569':
        return 'อนุมัติ CP ปี 2569';
      case 'ending_2569': {
        const s = statusText || '';
        if (s.includes('ปี 2569') && !s.includes('ปี 2568')) return 'CP ปี 2569 (สิ้นสุด ธ.ค. 69)';
        if (s.includes('ปี 2568') && s.includes('ธ.ค.')) return 'CP ปี 2568 (สิ้นสุด ธ.ค. 69)';
        return 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
      }
      case 'inactive_continuous':
        return 'ขาดดำเนินการต่อเนื่อง';
      case 'inactive_2568_2570':
        return 'ขาดดำเนินการ 2568–2570';
      default:
        return 'อื่น ๆ';
    }
  };
  const changedFundsRowsHtml = ltcMeta.changedFunds
    .map(
      (cf) => `<tr>
        <td class="mono fw nowrap"><button type="button" class="link-btn mono fw" data-open-fund="${escapeHtml(cf.fundCode)}">${escapeHtml(cf.fundCode)}</button></td>
        <td>${escapeHtml(cf.fundName)}</td>
        <td class="nowrap">${escapeHtml(cf.province)} · ${escapeHtml(cf.district)}</td>
        <td class="nowrap">${escapeHtml(statusShortTh(cf.previousCategory, cf.previousStatus))} → <strong class="st-emerald">${escapeHtml(statusShortTh(cf.newCategory, cf.newStatus))}</strong></td>
      </tr>`,
    )
    .join('\n');
  const unmappedUnitsHtml = ltcMeta.unitMapping.unmappedUnitCodes.length
    ? `<div style="margin-top:14px">
        <div class="fw" style="font-size:12px;margin-bottom:8px;color:#92400e">รหัสหน่วยจัดบริการใหม่ที่ยังไม่พบชื่อในฐานข้อมูล (${ltcMeta.unitMapping.unmappedUnitCodes.length} รหัส)</div>
        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;overflow:hidden">
          ${ltcMeta.unitMapping.unmappedUnitCodes
            .map(
              (u) =>
                `<div style="padding:8px 14px;font-size:12px;color:#451a03;border-bottom:1px solid #fef3c7"><strong class="mono">${escapeHtml(u.unitCode)}</strong> · กองทุน <span class="mono">${escapeHtml(u.fundCode)}</span> · ${escapeHtml(u.province)} · ${escapeHtml(u.district)} (${escapeHtml(u.subdistrict)}) · <span style="color:#92400e">${u.cases.toLocaleString()} ราย (ปี ${u.years.map((y) => y + 543).join(', ')})</span></div>`,
            )
            .join('')}
        </div>
      </div>`
    : '';
  const ltcToggleLabel =
    ltcMeta.unitMapping.newPairsUnmapped > 0
      ? `ดูรายละเอียด (${ltcMeta.changedFunds.length} กองทุนเปลี่ยน / ${ltcMeta.unitMapping.newPairsUnmapped} รหัสใหม่) ▾`
      : `ดูรายละเอียด (${ltcMeta.changedFunds.length} กองทุนเปลี่ยน) ▾`;
  const ltcChangedBodyHtml =
    ltcMeta.changedFunds.length === 0
      ? `<div style="background:#fff;border:1px solid #e7e5e4;border-radius:10px;padding:10px 14px;font-size:12px;color:#57534e">ไม่มีกองทุนที่เปลี่ยนสถานะจากข้อมูลวันที่ ${escapeHtml(ltcMeta.baselineAsOf)}</div>`
      : `<div class="table-wrap" style="background:#fff;border:1px solid #e7e5e4;border-radius:10px">
          <table aria-label="กองทุนที่สถานะเปลี่ยนแปลง">
            <thead><tr><th scope="col">รหัส</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด / อำเภอ</th><th scope="col">สถานะเดิม → ล่าสุด</th></tr></thead>
            <tbody>${changedFundsRowsHtml}</tbody>
          </table>
        </div>`;
  const ltcSummaryStrip = `<section class="card sum-card" aria-label="สรุปผลวิเคราะห์เทียบข้อมูลเดิม" style="padding:0;overflow:hidden">
    <details class="sum-details">
      <summary class="sum-head">
        <div class="sum-text">
          <div class="fw" style="font-size:14px;color:#0c0a09;margin-bottom:2px">สรุปผลวิเคราะห์เทียบข้อมูลเดิม (${escapeHtml(ltcMeta.baselineAsOf)} → ${escapeHtml(ltcMeta.asOf)})</div>
          <div class="muted" style="line-height:1.55">
            อนุมัติปี 2569–2570 <strong class="st-emerald">${sign(ltcMeta.delta.activeFunds)} กองทุน (${sign(ltcMeta.delta.activeRatePct, '%p')})</strong> ·
            ปี 2570 <strong class="st-sky">${sign(ltcMeta.delta.approved2570)}</strong> ·
            ใกล้สิ้นสุด 2569 <strong class="st-amber">${sign(ltcMeta.delta.ending2569)}</strong> ·
            ขาดดำเนินการ <strong class="st-rose">${sign(ltcMeta.delta.inactiveTotal)}</strong> ·
            หน่วยจัดบริการเพิ่ม <strong class="mono">${sign(ltcMeta.delta.units)}</strong> แห่ง (${ltcMeta.baselineTotals.units.toLocaleString()} → ${ltcDs.totals.units.toLocaleString()})
            <br />
            CP อนุมัติที่ยังไม่สิ้นสุดข้อตกลง (ณ ${escapeHtml(ltcDs.asOf)}): <strong class="mono">${ltcMeta.activeCpTotal.toLocaleString()}</strong> ราย
            (ปี 2569: <span class="mono">${ltcMeta.activeCp2569.toLocaleString()}</span> · ปี 2570: <span class="mono">${ltcMeta.activeCp2570.toLocaleString()}</span>${ltcMeta.waitExcluded2026_2027 > 0 ? ` · ไม่รวมสถานะ WAIT ${ltcMeta.waitExcluded2026_2027.toLocaleString()} ราย` : ''})
          </div>
        </div>
        <span class="sum-toggle"><span class="when-closed">${escapeHtml(ltcToggleLabel)}</span><span class="when-open">ซ่อนรายละเอียดวิเคราะห์ ▴</span></span>
      </summary>
      <div class="sum-panel">
        <div class="fw" style="font-size:12px;margin-bottom:8px;color:#292524">กองทุนที่สถานะเปลี่ยนแปลงจากวันที่ ${escapeHtml(ltcMeta.baselineAsOf)} (${ltcMeta.changedFunds.length} กองทุน)</div>
        ${ltcChangedBodyHtml}
        ${unmappedUnitsHtml}
      </div>
    </details>
  </section>`;
  const ltcDir = path.join(OUT_DIR, 'ltc-care-plan');
  fs.mkdirSync(ltcDir, { recursive: true });
  const ltcDetailsUrl = baseUrl ? `${baseUrl}/ltc-care-plan-details.json` : '../ltc-care-plan-details.json';
  const ltcHtml = renderCarePlanStaticHtml(ltcDs, baseUrl, BING_SITE_AUTH, {
    slug: 'ltc-care-plan',
    pageTitle: `LTC Care Plan เขต 9 (ณ ${ltcDs.asOf}) — NHSO9 Knowledge`,
    showProvinceNav: false,
    subtitleText: `${ltcDs.totals.funds.toLocaleString()} กองทุน · ${ltcDs.totals.units.toLocaleString()} หน่วยจัดบริการ`,
    extraSummaryHtml: ltcSummaryStrip,
    detailsUrl: ltcDetailsUrl,
    survey: LTC_SURVEY_CURRENT,
  });
  fs.writeFileSync(path.join(ltcDir, 'index.html'), ltcHtml, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'ltc-care-plan.html'), ltcHtml, 'utf8');
  fs.writeFileSync(
    path.join(OUT_DIR, 'ltc-care-plan-api.json'),
    JSON.stringify({ ...ltcDs, analysis: ltcMeta, surveySummary: { asOf: LTC_SURVEY_CURRENT.asOf, cutoffIso: LTC_SURVEY_CURRENT.cutoffIso, totals: LTC_SURVEY_CURRENT.totals, provinces: LTC_SURVEY_CURRENT.provinces } }),
    'utf8',
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'ltc-care-plan-survey-api.json'),
    JSON.stringify(LTC_SURVEY_CURRENT),
    'utf8',
  );
  const compactDetails = {
    c: LTC_CARE_PLAN_CURRENT_DETAILS.cutoffIso,
    u: Object.fromEntries(
      Object.entries(LTC_CARE_PLAN_CURRENT_DETAILS.unitNames).map(([code, info]) => [
        code,
        [info.name, info.affiliation],
      ]),
    ),
    f: Object.fromEntries(
      Object.entries(LTC_CARE_PLAN_CURRENT_DETAILS.byFund).map(([fc, recs]) => [
        fc,
        recs.map((r) =>
          r.dateAnomaly
            ? [r.year, r.unitCode, r.startDate, r.endDate, r.status, r.cases, 1]
            : [r.year, r.unitCode, r.startDate, r.endDate, r.status, r.cases],
        ),
      ]),
    ),
  };
  fs.writeFileSync(
    path.join(OUT_DIR, 'ltc-care-plan-details.json'),
    JSON.stringify(compactDetails),
    'utf8',
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'ltc-care-plan-funds.txt'),
    renderCarePlanFundsMarkdown(ltcDs, baseUrl, 'ltc-care-plan'),
    'utf8',
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'ltc-care-plan-units.txt'),
    renderCarePlanUnitsMarkdown(ltcDs, baseUrl, 'ltc-care-plan'),
    'utf8',
  );

  // Always build static LTC Priority Watchlist page (direct Firestore REST persistence without login)
  const fbConfigForStatic = JSON.parse(
    fs.readFileSync(path.resolve(ROOT_DIR, 'firebase-applet-config.json'), 'utf8'),
  ) as FirebaseConfigFile;
  const watchlistDir = path.join(OUT_DIR, 'care-plan-watchlist');
  fs.mkdirSync(watchlistDir, { recursive: true });
  const watchlistHtml = renderWatchlistStaticHtml({
    projectId: fbConfigForStatic.projectId,
    firestoreDatabaseId: fbConfigForStatic.firestoreDatabaseId,
    baseUrl,
    bingSiteAuth: BING_SITE_AUTH,
  });
  fs.writeFileSync(path.join(watchlistDir, 'index.html'), watchlistHtml, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'care-plan-watchlist.html'), watchlistHtml, 'utf8');

  // Staff directory is intentionally NOT published to static GitHub Pages (login-only in the main web app).

  if (BING_SITE_AUTH) {
    fs.writeFileSync(
      path.join(OUT_DIR, 'BingSiteAuth.xml'),
      `<?xml version="1.0"?>\n<users>\n\t<user>${escapeHtml(BING_SITE_AUTH)}</user>\n</users>\n`,
      'utf8',
    );
  }

  for (const article of articles) {
    const html = renderArticlePage(article, baseUrl);
    const md = articleToMarkdown(article, baseUrl);

    // Primary 2-level path (e.g. /KoSis/ndp-list/ and /KoSis/ndp-list.html) for Microsoft 365 Copilot Agent Builder
    if (!RESERVED_SLUGS.has(article.slug)) {
      const shortDir = path.join(OUT_DIR, article.slug);
      fs.mkdirSync(shortDir, { recursive: true });
      fs.writeFileSync(path.join(shortDir, 'index.html'), html, 'utf8');
      fs.writeFileSync(path.join(OUT_DIR, `${article.slug}.html`), html, 'utf8');
      fs.writeFileSync(path.join(OUT_DIR, `${article.slug}.md`), md, 'utf8');
      fs.writeFileSync(path.join(OUT_DIR, `${article.slug}.txt`), md, 'utf8');
    }

    // Preserve legacy /k/<slug>/ path (canonical points to 2-level URL)
    const slugDir = path.join(OUT_DIR, 'k', article.slug);
    fs.mkdirSync(slugDir, { recursive: true });
    fs.writeFileSync(path.join(slugDir, 'index.html'), html, 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'k', `${article.slug}.html`), html, 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'k', `${article.slug}.md`), md, 'utf8');
    fs.writeFileSync(path.join(OUT_DIR, 'k', `${article.slug}.txt`), md, 'utf8');
  }

  const robots = [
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
    baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml` : '',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'robots.txt'), robots, 'utf8');

  const latestMod = articles[0]?.updatedAt ? articles[0].updatedAt.slice(0, 10) : '';
  const todayIso = new Date().toISOString().slice(0, 10);
  const urlEntries = [
    ...(baseUrl
      ? [
          `<url><loc>${escapeHtml(`${baseUrl}/`)}</loc>${
            latestMod ? `<lastmod>${escapeHtml(latestMod)}</lastmod>` : ''
          }<changefreq>daily</changefreq><priority>1.0</priority></url>`,
        ]
      : []),
    ...(carePlan
      ? [
          `<url><loc>${escapeHtml(baseUrl ? `${baseUrl}/care-plan/` : '/care-plan/')}</loc><lastmod>${escapeHtml(todayIso)}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
          `<url><loc>${escapeHtml(baseUrl ? `${baseUrl}/care-plan-watchlist/` : '/care-plan-watchlist/')}</loc><lastmod>${escapeHtml(todayIso)}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`,
          ...CARE_PLAN_PROVINCE_PAGES.map(
            (p) =>
              `<url><loc>${escapeHtml(baseUrl ? `${baseUrl}/${p.slug}/` : `/${p.slug}/`)}</loc><lastmod>${escapeHtml(todayIso)}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`,
          ),
        ]
      : []),
    `<url><loc>${escapeHtml(baseUrl ? `${baseUrl}/ltc-care-plan/` : '/ltc-care-plan/')}</loc><lastmod>${escapeHtml(ltcMeta.cutoffIso)}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`,
    ...articles.map((a) => {
      const loc = getArticleCanonicalUrl(a.slug, baseUrl);
      const mod = a.updatedAt ? `<lastmod>${escapeHtml(a.updatedAt.slice(0, 10))}</lastmod>` : '';
      return `<url><loc>${escapeHtml(loc)}</loc>${mod}<changefreq>weekly</changefreq><priority>0.9</priority></url>`;
    }),
  ];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${urlEntries.join('\n  ')}\n</urlset>\n`;
  fs.writeFileSync(path.join(OUT_DIR, 'sitemap.xml'), sitemap, 'utf8');

  const llms = [
    '# NHSO9 Knowledge — Static Public Knowledge Hub',
    '',
    `> Static, authentication-free HTML pages generated for Microsoft Copilot and Bing Search.`,
    '',
    baseUrl ? `Base URL: ${baseUrl}` : '',
    baseUrl ? `Sitemap: ${baseUrl}/sitemap.xml` : '',
    '',
    '## Pages',
    '',
    ...(carePlan
      ? [
          `- [${carePlan.title}](${baseUrl ? `${baseUrl}/care-plan/` : '/care-plan/'}) (JSON API: ${baseUrl ? `${baseUrl}/care-plan-api.json` : '/care-plan-api.json'}) — แดชบอร์ดติดตามกองทุน LTC ${carePlan.totals.funds} กองทุน และหน่วยจัดบริการ ${carePlan.totals.units} หน่วยจัดบริการ (ข้อมูล ณ ${carePlan.asOf})`,
          `- [บัญชีเร่งรัด LTC รายกองทุน (LTC Priority Watchlist)](${baseUrl ? `${baseUrl}/care-plan-watchlist/` : '/care-plan-watchlist/'}) — หน้าบันทึกและติดตามกองทุนเร่งรัดระดับเขต`,
          ...CARE_PLAN_PROVINCE_PAGES.map((p) => {
            const ps = carePlan.provinces.find((x) => x.province === p.province);
            return `- [Care Plan กองทุน LTC จ.${p.province}](${baseUrl ? `${baseUrl}/${p.slug}/` : `/${p.slug}/`}) — ${ps ? `${ps.totalFunds} กองทุน, ${ps.totalUnits} หน่วยจัดบริการ` : ''}`;
          }),
        ]
      : []),
    `- [LTC Care Plan เขต 9 (ข้อมูล ณ ${ltcDs.asOf})](${baseUrl ? `${baseUrl}/ltc-care-plan/` : '/ltc-care-plan/'}) (JSON API: ${baseUrl ? `${baseUrl}/ltc-care-plan-api.json` : '/ltc-care-plan-api.json'} · ข้อมูลผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ JSON: ${baseUrl ? `${baseUrl}/ltc-care-plan-survey-api.json` : '/ltc-care-plan-survey-api.json'}) — วิเคราะห์เทียบข้อมูลเดิมและจับคู่ชื่อหน่วยบริการ (${ltcDs.totals.funds} กองทุน, ${ltcDs.totals.units} หน่วยจัดบริการ, ผู้มีภาวะพึ่งพิง ${LTC_SURVEY_CURRENT.totals.totalDependents.toLocaleString()} ราย ณ ${LTC_SURVEY_CURRENT.asOf})`,
    ...articles.map((a) => {
      const loc = getArticleCanonicalUrl(a.slug, baseUrl);
      return `- [${a.title}](${loc}) — [${a.category}] ${a.summary}`;
    }),
    '',
  ]
    .filter((l) => l !== undefined)
    .join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'llms.txt'), llms, 'utf8');

  console.log(
    `Built ${articles.length} static public pages${carePlan ? ` + Care Plan dashboard (${carePlan.totals.funds} funds, ${carePlan.totals.units} units)` : ''} into gh-pages-dist/ (baseUrl=${baseUrl || '(relative)'})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
