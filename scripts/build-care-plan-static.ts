import type { CarePlanDataset, CarePlanStatusCategory } from '../src/types/carePlan.ts';
import type { LtcSurveyDataset } from '../src/types/ltcSurvey.ts';
import { formatThaiDateBE, formatThaiSlashDateBE } from '../src/lib/carePlanData.ts';
import {
  REGION9_DISTRICTS,
  REGION9_MAP_VIEWBOX,
  REGION9_PROVINCES,
} from '../src/data/region9Map.ts';

export const CARE_PLAN_PROVINCE_PAGES = [
  { province: 'ชัยภูมิ', slug: 'care-plan-chaiyaphum' },
  { province: 'นครราชสีมา', slug: 'care-plan-korat' },
  { province: 'บุรีรัมย์', slug: 'care-plan-buriram' },
  { province: 'สุรินทร์', slug: 'care-plan-surin' },
] as const;

interface MapAreaStat {
  province: string;
  district?: string;
  totalFunds: number;
  totalUnits: number;
  activeFunds: number;
  ending2569: number;
  inactiveContinuous: number;
  inactive2568_2570: number;
  inactiveTotal: number;
  activeRatePct: number;
  surveyApproved: number;
  surveyCp: number;
  surveyDependents: number;
  surveyGap: number;
  coveragePct: number;
}

function normDist(name: string): string {
  return String(name || '').replace('อำเภอ', '').replace('กิ่งอำเภอ', '').replace(/\s+/g, '').trim();
}

function mapFillActive(rate: number, total: number): string {
  if (total <= 0) return '#e7e5e4';
  if (rate >= 90) return '#047857';
  if (rate >= 75) return '#10b981';
  if (rate >= 60) return '#6ee7b7';
  if (rate >= 40) return '#fcd34d';
  return '#f87171';
}

function mapFillInactive(cnt: number, total: number): string {
  if (total <= 0) return '#e7e5e4';
  if (cnt === 0) return '#a7f3d0';
  if (cnt <= 2) return '#fde68a';
  if (cnt <= 5) return '#fbbf24';
  if (cnt <= 9) return '#f97316';
  return '#dc2626';
}

function mapFillCoverage(pct: number, dep: number): string {
  if (dep <= 0) return '#e7e5e4';
  if (pct >= 90) return '#0369a1';
  if (pct >= 80) return '#0ea5e9';
  if (pct >= 70) return '#7dd3fc';
  if (pct >= 50) return '#fcd34d';
  return '#f87171';
}

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortLabel(cat: CarePlanStatusCategory, statusText?: string): string {
  switch (cat) {
    case 'approved_2570':
      return 'อนุมัติ CP ปี 2570';
    case 'approved_2569':
      return 'อนุมัติ CP ปี 2569';
    case 'ending_2569': {
      const s = statusText || '';
      if (s.includes('ปี 2569') && !s.includes('ปี 2568')) return 'อนุมัติ CP ปี 2569 (สิ้นสุด ธ.ค. 69)';
      if (s.includes('ปี 2568') && s.includes('ธ.ค.')) return 'อนุมัติ CP ปี 2568 (สิ้นสุด ธ.ค. 69)';
      return 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
    }
    case 'inactive_continuous':
      return 'ขาดดำเนินการต่อเนื่อง';
    case 'inactive_2568_2570':
      return 'ขาดดำเนินการ 2568–2570';
    default:
      return 'อื่น ๆ';
  }
}

function statusClass(cat: CarePlanStatusCategory): string {
  switch (cat) {
    case 'approved_2570':
      return 'st-sky';
    case 'approved_2569':
      return 'st-emerald';
    case 'ending_2569':
      return 'st-amber';
    case 'inactive_continuous':
      return 'st-orange';
    case 'inactive_2568_2570':
      return 'st-rose';
    default:
      return 'st-stone';
  }
}

export function renderCarePlanFundsMarkdown(
  ds: CarePlanDataset,
  baseUrl: string,
  slug = 'care-plan',
): string {
  const url = baseUrl ? `${baseUrl}/${slug}/` : `/${slug}/`;
  const hasTracking = ds.funds.some((f) => f.activeCpTotal !== undefined || Boolean(f.earliestEndDate));
  const lines = [
    `# ${ds.title} — รายชื่อกองทุน LTC`,
    '',
    `- URL: ${url}`,
    `- ข้อมูล ณ: ${ds.asOf}`,
    `- จำนวนกองทุนทั้งหมด: ${ds.totals.funds}`,
    `- อนุมัติปี 2569–2570: ${ds.totals.activeFunds} (${ds.totals.activeRatePct.toFixed(2)}%)`,
    `- จะสิ้นสุดข้อตกลง ธ.ค. 2569: ${ds.totals.ending2569} (${ds.totals.endingRatePct.toFixed(2)}%)`,
    `- ขาดการดำเนินการ (ต่อเนื่อง/68–70): ${ds.totals.inactiveTotal} (${ds.totals.inactiveRatePct.toFixed(2)}%)`,
    ...(hasTracking && ds.totals.activeCpTotal !== undefined
      ? [
          `- จำนวน CP อนุมัติที่ยังไม่ถึงวันสิ้นสุดข้อตกลง (2569–2570): ${ds.totals.activeCpTotal.toLocaleString()} (ปี 2569: ${(ds.totals.activeCp2569 ?? 0).toLocaleString()}, ปี 2570: ${(ds.totals.activeCp2570 ?? 0).toLocaleString()})`,
        ]
      : []),
    '',
    '## สรุปรายจังหวัด',
    '| จังหวัด | กองทุน | อนุมัติ 2569–2570 | สิ้นสุด 2569 | ขาดต่อเนื่อง | ขาด 2568–2570 | หน่วยจัดบริการ | ร้อยละอนุมัติ |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...ds.provinces.map(
      (p) =>
        `| ${p.province} | ${p.totalFunds} | ${p.approved2569 + p.approved2570} | ${p.ending2569} | ${p.inactiveContinuous} | ${p.inactive2568_2570} | ${p.totalUnits} | ${p.activeRatePct.toFixed(2)}% |`,
    ),
    '',
    '## รายชื่อกองทุน LTC ทั้งหมด',
    hasTracking
      ? '| รหัสกองทุน | ชื่อกองทุน | จังหวัด | อำเภอ | ตำบล | สรุปการดำเนินการ | CP 2569 (อนุมัติ) | CP 2570 (อนุมัติ) | รวม CP | สิ้นสุดข้อตกลงเร็วที่สุด |'
      : '| รหัสกองทุน | ชื่อกองทุน | จังหวัด | อำเภอ | ตำบล | สรุปการดำเนินการ | CP ปี2569 | CP ปี2570 |',
    hasTracking
      ? '| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |'
      : '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...ds.funds.map((f) =>
      hasTracking
        ? `| ${f.fundCode} | ${f.fundName} | ${f.province} | ${f.district} | ${f.subdistrict} | ${f.status} | ${f.activeCp2569 ?? 0} | ${f.activeCp2570 ?? 0} | ${f.activeCpTotal ?? 0} | ${f.earliestEndDate ? `${formatThaiDateBE(f.earliestEndDate)} (${f.earliestEndDate})` : '-'} |`
        : `| ${f.fundCode} | ${f.fundName} | ${f.province} | ${f.district} | ${f.subdistrict} | ${f.status} | ${f.cp2569 || '-'} | ${f.cp2570 || '-'} |`,
    ),
    '',
  ];
  return lines.join('\n');
}

export function renderCarePlanUnitsMarkdown(
  ds: CarePlanDataset,
  baseUrl: string,
  slug = 'care-plan',
): string {
  const url = baseUrl ? `${baseUrl}/${slug}/` : `/${slug}/`;
  const lines = [
    `# ${ds.title} — รายชื่อหน่วยจัดบริการ`,
    '',
    `- URL: ${url}`,
    `- ข้อมูล ณ: ${ds.asOf}`,
    `- จำนวนหน่วยจัดบริการทั้งหมด: ${ds.totals.units}`,
    '',
    '| รหัสหน่วยจัดบริการ | ชื่อหน่วยบริการ | สังกัด | รหัสกองทุน | ชื่อกองทุน | จังหวัด | อำเภอ | ตำบล | สถานะกองทุน |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...ds.units.map(
      (u) =>
        `| ${u.unitCode} | ${u.unitName} | ${u.affiliation} | ${u.fundCode} | ${u.fundName} | ${u.province} | ${u.district} | ${u.subdistrict} | ${u.status} |`,
    ),
    '',
  ];
  return lines.join('\n');
}

function csvCell(value: string): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function renderCarePlanProvinceFundsCsv(ds: CarePlanDataset, province: string): string {
  const funds = ds.funds.filter((f) => f.province === province);
  const rows = [
    ['จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสกองทุน', 'ชื่อกองทุน', 'สรุปการดำเนินการ', 'CP ปี2570', 'CP ปี2569', 'CP ปี2568']
      .map(csvCell)
      .join(','),
    ...funds.map((f) =>
      [f.province, f.district, f.subdistrict, f.fundCode, f.fundName, f.status, f.cp2570, f.cp2569, f.cp2568]
        .map(csvCell)
        .join(','),
    ),
  ];
  return '\uFEFF' + rows.join('\r\n');
}

export function renderCarePlanProvinceUnitsCsv(ds: CarePlanDataset, province: string): string {
  const units = ds.units.filter((u) => u.province === province);
  const rows = [
    ['จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสกองทุน', 'ชื่อกองทุน', 'รหัสหน่วยจัดบริการ', 'ชื่อหน่วยบริการ', 'สังกัด', 'สรุปการดำเนินการ']
      .map(csvCell)
      .join(','),
    ...units.map((u) =>
      [u.province, u.district, u.subdistrict, u.fundCode, u.fundName, `="${u.unitCode}"`, u.unitName, u.affiliation, u.status]
        .map(csvCell)
        .join(','),
    ),
  ];
  return '\uFEFF' + rows.join('\r\n');
}

export function renderCarePlanProvinceHtml(
  ds: CarePlanDataset,
  province: string,
  slug: string,
  baseUrl: string,
  bingSiteAuth: string,
): string {
  const canonicalUrl = baseUrl ? `${baseUrl}/${slug}/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const overviewHref = baseUrl ? `${baseUrl}/care-plan/` : '../care-plan/';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const fundsCsvHref = baseUrl ? `${baseUrl}/${slug}-funds.csv` : `../${slug}-funds.csv`;
  const unitsCsvHref = baseUrl ? `${baseUrl}/${slug}-units.csv` : `../${slug}-units.csv`;
  const pSummary = ds.provinces.find((p) => p.province === province);
  const funds = ds.funds.filter((f) => f.province === province);
  const units = ds.units.filter((u) => u.province === province);
  const title = `Care Plan กองทุน LTC จ.${province} — NHSO9 Knowledge`;
  const desc = `ข้อมูล Care Plan กองทุน LTC จ.${province} ณ ${ds.asOf} รวม ${funds.length} กองทุน และ ${units.length} หน่วยจัดบริการ อนุมัติแล้ว ${pSummary ? `${pSummary.approved2569 + pSummary.approved2570} กองทุน (${pSummary.activeRatePct.toFixed(1)}%)` : ''}`.slice(0, 155);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        '@id': `${canonicalUrl || `${slug}/`}#dataset`,
        name: `Care Plan กองทุน LTC จังหวัด${province}`,
        description: desc,
        url: canonicalUrl || undefined,
        inLanguage: 'th',
        isAccessibleForFree: true,
        dateModified: ds.fetchedAt,
        keywords: ['Care Plan', 'LTC', province, 'กองทุนผู้สูงอายุที่มีภาวะพึ่งพิง', 'สปสช. เขต 9'],
        creator: { '@type': 'Organization', name: 'สปสช. เขต 9 นครราชสีมา' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'NHSO9 Knowledge', item: homeHref },
          { '@type': 'ListItem', position: 2, name: 'Care Plan กองทุน LTC เขต 9', item: overviewHref },
          { '@type': 'ListItem', position: 3, name: `จ.${province}`, item: canonicalUrl || undefined },
        ],
      },
    ],
  };

  const navLinks = CARE_PLAN_PROVINCE_PAGES.map((p) => {
    const href = baseUrl ? `${baseUrl}/${p.slug}/` : `../${p.slug}/`;
    const active = p.province === province;
    return `<a href="${esc(href)}"${active ? ' class="active"' : ''}>จ.${esc(p.province)}</a>`;
  }).join('');

  const fundRows = funds
    .map(
      (f) =>
        `<tr><td class="mono fw">${esc(f.fundCode)}</td><td>${esc(f.fundName)}</td><td>${esc(f.district)}</td><td>${esc(f.subdistrict)}</td><td>${esc(shortLabel(f.statusCategory))}</td><td>${esc(f.cp2569 || '-')}</td><td>${esc(f.cp2570 || '-')}</td></tr>`,
    )
    .join('\n');

  const unitRows = units
    .map(
      (u) =>
        `<tr><td class="mono fw"><a href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=${encodeURIComponent(u.unitCode)}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:none">${esc(u.unitCode)}</a></td><td>${esc(u.unitName)}</td><td>${esc(u.affiliation)}</td><td class="mono">${esc(u.fundCode)}</td><td>${esc(u.fundName || '-')}</td><td>${esc(u.district)} · ${esc(u.subdistrict)}</td><td>${esc(shortLabel(u.statusCategory))}</td></tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="th">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<link rel="icon" type="image/svg+xml" href="${esc(faviconHref)}" />
<meta name="description" content="${esc(desc)}" />
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
${bingSiteAuth ? `<meta name="msvalidate.01" content="${esc(bingSiteAuth)}" />` : ''}
${canonicalUrl ? `<link rel="canonical" href="${esc(canonicalUrl)}" />` : ''}
${baseUrl ? `<link rel="sitemap" type="application/xml" href="${esc(`${baseUrl}/sitemap.xml`)}" />` : ''}
<meta property="og:site_name" content="NHSO9 Knowledge" />
<meta property="og:locale" content="th_TH" />
<meta property="og:type" content="article" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
${canonicalUrl ? `<meta property="og:url" content="${esc(canonicalUrl)}" />` : ''}
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<style>
*{box-sizing:border-box}body{margin:0;font-family:"IBM Plex Sans Thai",system-ui,-apple-system,sans-serif;background:#faf9f6;color:#1c1917;line-height:1.5}.mono{font-family:ui-monospace,monospace}.fw{font-weight:600}.muted{color:#57534e;font-size:13px}.topbar{background:#fff;border-bottom:1px solid #e7e5e4}.topbar-in{max-width:1440px;margin:0 auto;padding:0 20px;height:56px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.brand{font-weight:700;color:#0c0a09;text-decoration:none}.nav{display:flex;gap:14px;font-size:13px;flex-wrap:wrap}.nav a{color:#57534e;text-decoration:none}.nav a:hover,.nav a.active{color:#1d4ed8;font-weight:600}.wrap{max-width:1440px;margin:0 auto;padding:24px 20px 48px}.card{background:#fff;border:1px solid #e7e5e4;border-radius:10px;padding:18px 20px;margin-bottom:18px}.head-row{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}.sec-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}.actions{display:flex;gap:8px;flex-wrap:wrap}.btn{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;font-size:13px;font-weight:600;border-radius:8px;border:1px solid #d6d3d1;background:#fff;color:#1c1917;text-decoration:none;white-space:nowrap}.btn:hover{background:#f5f5f4}.btn-primary{background:#1d4ed8;border-color:#1d4ed8;color:#fff}.btn-primary:hover{background:#1e40af}.btn-sm{padding:5px 10px;font-size:12px}h1{font-size:clamp(20px,2.6vw,26px);margin:4px 0 8px}h2{font-size:16px;margin:0}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border-bottom:1px solid #e7e5e4;padding:7px 10px;text-align:left;vertical-align:top}th{background:#fafaf9;font-size:12px;white-space:nowrap}footer{font-size:12px;color:#57534e;margin-top:16px}footer a{color:#1d4ed8;text-decoration:none}
</style>
</head>
<body>
<header class="topbar"><div class="topbar-in"><a class="brand" href="${esc(homeHref)}">NHSO9 Knowledge</a><nav class="nav" aria-label="เมนูจังหวัด"><a href="${esc(overviewHref)}">ภาพรวมเขต 9</a>${navLinks}</nav></div></header>
<main class="wrap">
<section class="card">
<div class="head-row">
<div>
<p class="muted" style="margin:0">สปสช. เขต 9 นครราชสีมา · ข้อมูล ณ ${esc(ds.asOf)}</p>
<h1>Care Plan กองทุน LTC จังหวัด${esc(province)}</h1>
<p class="muted" style="margin:0">กองทุนทั้งหมด <strong>${funds.length.toLocaleString()}</strong> กองทุน · หน่วยจัดบริการ <strong>${units.length.toLocaleString()}</strong> หน่วยจัดบริการ${pSummary ? ` · อนุมัติปี 2569–2570 จำนวน <strong>${(pSummary.approved2569 + pSummary.approved2570).toLocaleString()}</strong> กองทุน (${pSummary.activeRatePct.toFixed(2)}%) · ขาดดำเนินการ <strong>${(pSummary.inactiveContinuous + pSummary.inactive2568_2570).toLocaleString()}</strong> กองทุน` : ''}</p>
</div>
<div class="actions">
<a class="btn btn-primary" href="${esc(fundsCsvHref)}" download="${esc(`${slug}-funds.csv`)}">ดาวน์โหลด CSV กองทุน</a>
<a class="btn" href="${esc(unitsCsvHref)}" download="${esc(`${slug}-units.csv`)}">ดาวน์โหลด CSV หน่วยจัดบริการ</a>
</div>
</div>
</section>
<section class="card">
<div class="sec-head">
<h2>รายชื่อกองทุน LTC จังหวัด${esc(province)} (${funds.length.toLocaleString()} กองทุน)</h2>
<a class="btn btn-sm" href="${esc(fundsCsvHref)}" download="${esc(`${slug}-funds.csv`)}">ดาวน์โหลด CSV</a>
</div>
<div class="table-wrap"><table aria-label="รายชื่อกองทุน LTC จังหวัด${esc(province)}"><thead><tr><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">อำเภอ</th><th scope="col">ตำบล</th><th scope="col">สรุปการดำเนินการ</th><th scope="col">CP ปี 2569</th><th scope="col">CP ปี 2570</th></tr></thead><tbody>${fundRows}</tbody></table></div>
</section>
<section class="card">
<div class="sec-head">
<h2>รายชื่อหน่วยจัดบริการ จังหวัด${esc(province)} (${units.length.toLocaleString()} หน่วยจัดบริการ)</h2>
<a class="btn btn-sm" href="${esc(unitsCsvHref)}" download="${esc(`${slug}-units.csv`)}">ดาวน์โหลด CSV</a>
</div>
<div class="table-wrap"><table aria-label="รายชื่อหน่วยจัดบริการ จังหวัด${esc(province)}"><thead><tr><th scope="col">รหัสหน่วยจัดบริการ</th><th scope="col">ชื่อหน่วยบริการ</th><th scope="col">สังกัด</th><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">อำเภอ / ตำบล</th><th scope="col">สถานะกองทุน</th></tr></thead><tbody>${unitRows}</tbody></table></div>
</section>
<footer><a href="${esc(overviewHref)}">กลับหน้าแผนที่และแดชบอร์ด Care Plan เขต 9</a> · <a href="${esc(homeHref)}">หน้าหลัก NHSO9 Knowledge</a></footer>
</main>
</body>
</html>`;
}

export interface RenderCarePlanStaticOptions {
  slug?: string;
  pageTitle?: string;
  showProvinceNav?: boolean;
  extraSummaryHtml?: string;
  subtitleText?: string;
  detailsUrl?: string;
  survey?: LtcSurveyDataset | null;
}

export function renderCarePlanStaticHtml(
  ds: CarePlanDataset,
  baseUrl: string,
  bingSiteAuth: string,
  options: RenderCarePlanStaticOptions = {},
): string {
  const slug = options.slug || 'care-plan';
  const isLtcPage = slug === 'ltc-care-plan';
  const pageTitle = options.pageTitle || 'แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge';
  const showProvinceNav = options.showProvinceNav ?? !isLtcPage;
  const canonicalUrl = baseUrl ? `${baseUrl}/${slug}/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const carePlanHref = baseUrl ? `${baseUrl}/care-plan/` : '../care-plan/';
  const ltcCarePlanHref = baseUrl ? `${baseUrl}/ltc-care-plan/` : '../ltc-care-plan/';
  const watchlistBaseHref = baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/';
  const detailsUrl = options.detailsUrl || '';
  const hasFundModal = Boolean(detailsUrl);
  const maxFunds = Math.max(...ds.provinces.map((p) => p.totalFunds), 1);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        '@id': `${canonicalUrl || `${slug}/`}#dataset`,
        name: ds.title,
        description: `สรุปและค้นหาสถานะการจัดทำ Care Plan กองทุน LTC เขต 9 นครราชสีมา ข้อมูล ณ ${ds.asOf} (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ)`,
        url: canonicalUrl || undefined,
        inLanguage: 'th',
        isAccessibleForFree: true,
        dateModified: ds.fetchedAt,
        keywords: ['Care Plan', 'LTC', 'สปสช. เขต 9', 'กองทุนผู้สูงอายุที่มีภาวะพึ่งพิง', 'นครราชสีมา', 'ชัยภูมิ', 'บุรีรัมย์', 'สุรินทร์'],
        creator: { '@type': 'Organization', name: 'สปสช. เขต 9 นครราชสีมา' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'NHSO9 Knowledge', item: homeHref },
          { '@type': 'ListItem', position: 2, name: ds.title, item: canonicalUrl || undefined },
        ],
      },
    ],
  };

  const provinceBarsHtml = ds.provinces
    .map((p) => {
      const widthScale = Math.max((p.totalFunds / maxFunds) * 100, 6);
      const seg = (val: number, cls: string, label: string) =>
        val > 0
          ? `<div class="seg ${cls}" style="width:${((val / p.totalFunds) * 100).toFixed(2)}%" title="${esc(p.province)} — ${esc(label)}: ${val}"></div>`
          : '';
      return `<button type="button" class="prov-btn" data-prov="${esc(p.province)}">
        <div class="prov-head"><span><strong>${esc(p.province)}</strong> <span class="mono muted" style="margin-left:6px">กองทุนทั้งหมด ${p.totalFunds.toLocaleString()}</span></span><span class="mono muted">อนุมัติแล้ว ${(p.approved2569 + p.approved2570).toLocaleString()} กองทุน (${p.activeRatePct.toFixed(1)}%) · ${p.totalUnits.toLocaleString()} หน่วยจัดบริการ</span></div>
        <div class="bar-track"><div class="bar-stack" style="width:${widthScale.toFixed(2)}%">${seg(p.approved2570, 'bg-sky', 'อนุมัติ CP ปี 2570')}${seg(p.approved2569, 'bg-emerald', 'อนุมัติ CP ปี 2569')}${seg(p.ending2569, 'bg-amber', 'จะสิ้นสุดข้อตกลง ธ.ค. 2569')}${seg(p.inactiveContinuous, 'bg-orange', 'ขาดต่อเนื่อง')}${seg(p.inactive2568_2570, 'bg-rose', 'ขาด 2568–2570')}</div></div>
      </button>`;
    })
    .join('\n');

  const statusRowsHtml = ds.statuses
    .map(
      (s) => `<tr class="st-row" data-cat="${esc(s.category)}">
        <td><strong class="${statusClass(s.category)}">${esc(shortLabel(s.category, s.status))}</strong><span class="sub">${esc(s.status)}</span></td>
        <td class="num mono">${s.count.toLocaleString()}</td>
        <td class="num mono muted">${s.pct.toFixed(2)}%</td>
      </tr>`,
    )
    .join('\n');

  const provinceOptions = ds.provinces
    .map((p) => `<option value="${esc(p.province)}">${esc(p.province)}</option>`)
    .join('');
  const statusOptionMap = new Map<CarePlanStatusCategory, number>();
  for (const s of ds.statuses) {
    statusOptionMap.set(s.category, (statusOptionMap.get(s.category) || 0) + s.count);
  }
  const statusOptions = Array.from(statusOptionMap.entries())
    .map(([category, count]) => `<option value="${esc(category)}">${esc(shortLabel(category))} (${count})</option>`)
    .join('');
  const endingFrom2569 = ds.statuses
    .filter((s) => s.category === 'ending_2569' && s.status.includes('ปี 2569') && !s.status.includes('ปี 2568'))
    .reduce((sum, s) => sum + s.count, 0);
  const endingFrom2568 = ds.statuses
    .filter((s) => s.category === 'ending_2569' && s.status.includes('ปี 2568') && s.status.includes('ธ.ค.'))
    .reduce((sum, s) => sum + s.count, 0);
  const affOptions = ds.affiliations
    .map((a) => `<option value="${esc(a.name)}">${esc(a.name)} (${a.count})</option>`)
    .join('');

  const hasTracking = ds.funds.some((f) => f.activeCpTotal !== undefined || Boolean(f.earliestEndDate));
  const TH_MONTH_IDX: Record<string, string> = {
    'มกราคม': '01', 'กุมภาพันธ์': '02', 'มีนาคม': '03', 'เมษายน': '04',
    'พฤษภาคม': '05', 'มิถุนายน': '06', 'กรกฎาคม': '07', 'สิงหาคม': '08',
    'กันยายน': '09', 'ตุลาคม': '10', 'พฤศจิกายน': '11', 'ธันวาคม': '12',
  };
  const parseThaiAsOfIso = (asOf?: string): string => {
    const m = (asOf || '').trim().match(/^(\d{1,2})\s+([^\s]+)\s+(\d{4})$/);
    if (m && TH_MONTH_IDX[m[2]]) {
      const adYear = Number(m[3]) - 543;
      return `${adYear}-${TH_MONTH_IDX[m[2]]}-${m[1].padStart(2, '0')}`;
    }
    if (options.survey?.dateStamp && /^\d{8}$/.test(options.survey.dateStamp)) {
      const s = options.survey.dateStamp;
      return `${Number(s.slice(0, 4)) - 543}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    }
    return '2026-12-29';
  };
  const refIso = parseThaiAsOfIso(ds.asOf);
  const diffDays = (endIso: string, baseIso: string): number =>
    Math.floor((Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${baseIso}T00:00:00Z`)) / 86400000);
  const endDateCls = (iso?: string) => {
    if (!iso) return 'muted';
    const d = diffDays(iso, refIso);
    if (d < 30) return 'st-rose fw';
    if (d < 90) return 'st-amber fw';
    return 'st-emerald fw';
  };
  const expiryGroupOf = (iso?: string): string => {
    if (!iso) return '';
    const d = diffDays(iso, refIso);
    if (d < 30) return 'lt30';
    if (d < 90) return 'lt90';
    return 'gt90';
  };
  const fundExpiryMap = new Map<string, string>();
  const fundEndDateMap = new Map<string, string>();
  const expiryCounts = { lt30: 0, lt90: 0, gt90: 0 };
  for (const f of ds.funds) {
    fundEndDateMap.set(f.fundCode, f.earliestEndDate || '');
    const eg = expiryGroupOf(f.earliestEndDate);
    fundExpiryMap.set(f.fundCode, eg);
    if (eg === 'lt30') expiryCounts.lt30++;
    else if (eg === 'lt90') expiryCounts.lt90++;
    else if (eg === 'gt90') expiryCounts.gt90++;
  }
  const sortedFunds = hasTracking
    ? [...ds.funds].sort((a, b) => {
        const ae = a.earliestEndDate || '';
        const be = b.earliestEndDate || '';
        if (ae && be && ae !== be) return ae.localeCompare(be);
        if (ae && !be) return -1;
        if (!ae && be) return 1;
        const pv = a.province.localeCompare(b.province, 'th');
        if (pv !== 0) return pv;
        const dt = a.district.localeCompare(b.district, 'th');
        if (dt !== 0) return dt;
        return a.fundCode.localeCompare(b.fundCode);
      })
    : ds.funds;
  const cpDataJson = isLtcPage
    ? (() => {
        const provs: string[] = [];
        const dists: string[] = [];
        const subs: string[] = [];
        const affs: string[] = [];
        const cats: string[] = [];
        const sts: string[] = [];
        const idx = (arr: string[], map: Map<string, number>, val: string): number => {
          const k = val || '';
          const found = map.get(k);
          if (found !== undefined) return found;
          const n = arr.length;
          arr.push(k);
          map.set(k, n);
          return n;
        };
        const pM = new Map<string, number>();
        const dM = new Map<string, number>();
        const sM = new Map<string, number>();
        const aM = new Map<string, number>();
        const cM = new Map<string, number>();
        const stM = new Map<string, number>();
        const fundIdxMap = new Map<string, number>();
        const fArr = sortedFunds.map((f, i) => {
          fundIdxMap.set(f.fundCode, i);
          return [
            f.fundCode,
            f.fundName,
            idx(provs, pM, f.province),
            idx(dists, dM, f.district),
            idx(subs, sM, f.subdistrict),
            idx(cats, cM, f.statusCategory),
            idx(sts, stM, f.status),
            hasTracking ? (f.activeCp2569 ?? 0) : (f.cp2569 || ''),
            hasTracking ? (f.activeCp2570 ?? 0) : (f.cp2570 || ''),
            hasTracking ? (f.activeCpTotal ?? 0) : 0,
            hasTracking ? (f.earliestEndDate || '') : '',
          ];
        });
        const uArr = ds.units.map((u) => [
          u.unitCode,
          u.unitName,
          idx(affs, aM, u.affiliation),
          fundIdxMap.get(u.fundCode) ?? -1,
          idx(provs, pM, u.province),
          idx(dists, dM, u.district),
          idx(subs, sM, u.subdistrict),
          idx(cats, cM, u.statusCategory),
          idx(sts, stM, u.status),
          u.fundCode,
          u.fundName || '',
        ]);
        // Omit trailing duplicate area/status slots when unit references a matching fund
        const uCompact = uArr.map((u) => {
          const fi = u[3] as number;
          if (fi >= 0) {
            const rf = fArr[fi];
            if (rf[2] === u[4] && rf[3] === u[5] && rf[4] === u[6] && rf[5] === u[7] && rf[6] === u[8] && rf[0] === u[9]) {
              return [u[0], u[1], u[2], fi];
            }
          }
          return u;
        });
        return JSON.stringify({
          ht: hasTracking ? 1 : 0,
          hm: hasFundModal ? 1 : 0,
          p: provs,
          d: dists,
          s: subs,
          a: affs,
          c: cats,
          st: sts,
          f: fArr,
          u: uCompact,
        }).replace(/</g, '\\u003c');
      })()
    : 'null';

  const fundRowsHtml = isLtcPage
    ? ''
    : sortedFunds
        .map((f) => {
          const eg = fundExpiryMap.get(f.fundCode) || '';
          const tailCols = hasTracking
            ? `<td class="num mono">${(f.activeCp2569 ?? 0) > 0 ? (f.activeCp2569 ?? 0).toLocaleString() : '-'}</td>
        <td class="num mono st-sky">${(f.activeCp2570 ?? 0) > 0 ? (f.activeCp2570 ?? 0).toLocaleString() : '-'}</td>
        <td class="num mono fw">${(f.activeCpTotal ?? 0) > 0 ? (f.activeCpTotal ?? 0).toLocaleString() : '-'}</td>
        <td class="small mono nowrap ${endDateCls(f.earliestEndDate)}" data-csv="${esc(formatThaiSlashDateBE(f.earliestEndDate) || f.earliestEndDate || '')}" title="${f.earliestEndDate ? `เหลือ ${diffDays(f.earliestEndDate, refIso).toLocaleString()} วัน (${esc(f.earliestEndDate)})` : 'ไม่มีข้อตกลงปี 2569–2570 ที่ยังไม่สิ้นสุด'}">${esc(formatThaiDateBE(f.earliestEndDate))}</td>`
            : `<td class="small">${esc(f.cp2569 || '-')}</td>
        <td class="small">${esc(f.cp2570 || '-')}</td>`;
          return `<tr data-prov="${esc(f.province)}" data-dist="${esc(f.district)}" data-cat="${esc(f.statusCategory)}" data-expg="${esc(eg)}" data-fc="${esc(f.fundCode)}" data-fn="${esc(f.fundName)}" data-sub="${esc(f.subdistrict)}" data-st="${esc(f.status)}" data-a69="${f.activeCp2569 ?? 0}" data-a70="${f.activeCp2570 ?? 0}" data-at="${f.activeCpTotal ?? 0}" data-ee="${esc(f.earliestEndDate || '')}"${hasFundModal ? ' class="fund-click-row"' : ''}>
        <td class="mono fw">${hasFundModal ? `<button type="button" class="link-btn mono fw" data-open-fund="${esc(f.fundCode)}">${esc(f.fundCode)}</button>` : esc(f.fundCode)}</td>
        <td>${esc(f.fundName)}</td>
        <td class="nowrap" data-csv="${esc(f.province)} · ${esc(f.district)} · ${esc(f.subdistrict)}">${esc(f.province)} · ${esc(f.district)}</td>
        <td class="${statusClass(f.statusCategory)} fw">${esc(shortLabel(f.statusCategory, f.status))}</td>
        ${tailCols}
        ${hasFundModal ? `<td class="num no-print"><button type="button" class="btn-detail" data-open-fund="${esc(f.fundCode)}">รายละเอียด</button></td>` : ''}
      </tr>`;
        })
        .join('\n');

  const unitRowsHtml = isLtcPage
    ? ''
    : ds.units
        .map(
          (u) => `<tr data-prov="${esc(u.province)}" data-dist="${esc(u.district)}" data-sub="${esc(u.subdistrict)}" data-cat="${esc(u.statusCategory)}" data-aff="${esc(u.affiliation)}" data-expg="${esc(fundExpiryMap.get(u.fundCode) || '')}" data-ee="${esc(fundEndDateMap.get(u.fundCode) || '')}">
        <td class="mono fw"><a class="unit-link" href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=${encodeURIComponent(u.unitCode)}" target="_blank" rel="noopener noreferrer" title="ดูข้อมูลหน่วยบริการ ${esc(u.unitCode)} ที่ระบบทะเบียนหน่วยบริการ สปสช.">${esc(u.unitCode)}</a></td>
        <td>${esc(u.unitName)}</td>
        <td class="small nowrap">${esc(u.affiliation)}</td>
        <td class="mono">${hasFundModal ? `<button type="button" class="link-btn mono" data-open-fund="${esc(u.fundCode)}">${esc(u.fundCode)}</button>` : esc(u.fundCode)}</td>
        <td>${esc(u.fundName || '-')}</td>
        <td class="nowrap" data-csv="${esc(u.province)} · ${esc(u.district)} · ${esc(u.subdistrict)}">${esc(u.province)} · ${esc(u.district)}</td>
        <td class="${statusClass(u.statusCategory)} fw">${esc(shortLabel(u.statusCategory, u.status))}</td>
      </tr>`,
        )
        .join('\n');

  const pStatMap = new Map<string, MapAreaStat>();
  const dStatMap = new Map<string, MapAreaStat>();
  const makeStat = (province: string, district?: string): MapAreaStat => ({
    province,
    district,
    totalFunds: 0,
    totalUnits: 0,
    activeFunds: 0,
    ending2569: 0,
    inactiveContinuous: 0,
    inactive2568_2570: 0,
    inactiveTotal: 0,
    activeRatePct: 0,
    surveyApproved: 0,
    surveyCp: 0,
    surveyDependents: 0,
    surveyGap: 0,
    coveragePct: 0,
  });
  for (const f of ds.funds) {
    let ps = pStatMap.get(f.province);
    if (!ps) {
      ps = makeStat(f.province);
      pStatMap.set(f.province, ps);
    }
    ps.totalFunds++;
    if (f.statusCategory === 'approved_2569' || f.statusCategory === 'approved_2570') ps.activeFunds++;
    else if (f.statusCategory === 'ending_2569') ps.ending2569++;
    else if (f.statusCategory === 'inactive_continuous') { ps.inactiveContinuous++; ps.inactiveTotal++; }
    else if (f.statusCategory === 'inactive_2568_2570') { ps.inactive2568_2570++; ps.inactiveTotal++; }

    const dk = `${f.province}::${normDist(f.district)}`;
    let dst = dStatMap.get(dk);
    if (!dst) {
      dst = makeStat(f.province, f.district);
      dStatMap.set(dk, dst);
    }
    dst.totalFunds++;
    if (f.statusCategory === 'approved_2569' || f.statusCategory === 'approved_2570') dst.activeFunds++;
    else if (f.statusCategory === 'ending_2569') dst.ending2569++;
    else if (f.statusCategory === 'inactive_continuous') { dst.inactiveContinuous++; dst.inactiveTotal++; }
    else if (f.statusCategory === 'inactive_2568_2570') { dst.inactive2568_2570++; dst.inactiveTotal++; }
  }
  for (const u of ds.units) {
    const ps = pStatMap.get(u.province);
    if (ps) ps.totalUnits++;
    const dst = dStatMap.get(`${u.province}::${normDist(u.district)}`);
    if (dst) dst.totalUnits++;
  }
  const survey = options.survey || null;
  if (survey) {
    for (const r of survey.rows) {
      const ps = pStatMap.get(r.province);
      if (ps) {
        ps.surveyApproved += r.approvedProject;
        ps.surveyCp += r.carePlanCount;
        ps.surveyDependents += r.totalDependents;
      }
      const dst = dStatMap.get(`${r.province}::${normDist(r.district)}`);
      if (dst) {
        dst.surveyApproved += r.approvedProject;
        dst.surveyCp += r.carePlanCount;
        dst.surveyDependents += r.totalDependents;
      }
    }
  }
  for (const s of pStatMap.values()) {
    s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;
    s.surveyGap = s.surveyDependents - s.surveyCp;
    s.coveragePct = s.surveyDependents > 0 ? Math.round((s.surveyCp / s.surveyDependents) * 1000) / 10 : 0;
  }
  for (const s of dStatMap.values()) {
    s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;
    s.surveyGap = s.surveyDependents - s.surveyCp;
    s.coveragePct = s.surveyDependents > 0 ? Math.round((s.surveyCp / s.surveyDependents) * 1000) / 10 : 0;
  }

  const districtPathsHtml = REGION9_DISTRICTS.map((dist) => {
    const dk = `${dist.province}::${normDist(dist.district)}`;
    const st = dStatMap.get(dk);
    const total = st?.totalFunds ?? 0;
    const rate = st?.activeRatePct ?? 0;
    const inact = st?.inactiveTotal ?? 0;
    const covPct = st?.coveragePct ?? 0;
    const covDep = st?.surveyDependents ?? 0;
    const covCp = st?.surveyCp ?? 0;
    const covText = survey && covDep > 0 ? `, ครอบคลุม ${covPct.toFixed(1)}% (${covCp.toLocaleString()}/${covDep.toLocaleString()})` : '';
    return `<path class="map-dist" d="${dist.d}" fill="${mapFillActive(rate, total)}" data-key="${esc(dk)}" data-prov="${esc(dist.province)}" data-dist="${esc(st?.district || dist.district)}" data-fa="${mapFillActive(rate, total)}" data-fi="${mapFillInactive(inact, total)}" data-fc="${mapFillCoverage(covPct, covDep)}"><title>อ.${esc(dist.district)} จ.${esc(dist.province)} — กองทุน ${total}, อนุมัติ ${rate.toFixed(1)}%, ขาด ${inact}${covText}</title></path>`;
  }).join('');

  const provinceOutlinesHtml = REGION9_PROVINCES.map(
    (prov) => `<path class="map-prov-outline" d="${prov.d}" data-prov="${esc(prov.name)}" fill="none" stroke="#1c1917" stroke-width="1.3" stroke-opacity="0.85" pointer-events="none"></path>`,
  ).join('');

  const provincePathsHtml = REGION9_PROVINCES.map((prov) => {
    const st = pStatMap.get(prov.name);
    const total = st?.totalFunds ?? 0;
    const rate = st?.activeRatePct ?? 0;
    const inact = st?.inactiveTotal ?? 0;
    const covPct = st?.coveragePct ?? 0;
    const covDep = st?.surveyDependents ?? 0;
    const covCp = st?.surveyCp ?? 0;
    const covText = survey && covDep > 0 ? `, ครอบคลุม ${covPct.toFixed(1)}% (${covCp.toLocaleString()}/${covDep.toLocaleString()})` : '';
    return `<path class="map-prov" d="${prov.d}" fill="${mapFillActive(rate, total)}" data-key="${esc(prov.name)}" data-prov="${esc(prov.name)}" data-fa="${mapFillActive(rate, total)}" data-fi="${mapFillInactive(inact, total)}" data-fc="${mapFillCoverage(covPct, covDep)}"><title>จ.${esc(prov.name)} — กองทุน ${total}, อนุมัติ ${rate.toFixed(1)}%, ขาด ${inact}${covText}</title></path>`;
  }).join('');

  const provinceLabelsHtml = REGION9_PROVINCES.map((prov) => {
    const st = pStatMap.get(prov.name);
    const covLabel = st && st.surveyDependents > 0 ? `${st.coveragePct.toFixed(1)}% (${st.surveyCp.toLocaleString()}/${st.surveyDependents.toLocaleString()})` : '';
    return `<g transform="translate(${prov.labelX},${prov.labelY})"><text text-anchor="middle" font-size="14" font-weight="600" fill="#0c0a09" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${esc(prov.name)}</text><text class="map-prov-sub mono" y="17" text-anchor="middle" font-size="12" fill="#1c1917" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke" data-prov="${esc(prov.name)}" data-active="${st ? `${st.activeRatePct.toFixed(1)}% (${st.totalFunds})` : ''}" data-inact="${st ? `ขาด ${st.inactiveTotal} / ${st.totalFunds}` : ''}" data-cov="${esc(covLabel)}" data-exp30="" style="display:none">${st ? `${st.activeRatePct.toFixed(1)}% (${st.totalFunds})` : ''}</text></g>`;
  }).join('');

  const mapStatsJson = JSON.stringify({
    hasSurvey: Boolean(survey),
    provinces: Object.fromEntries(pStatMap.entries()),
    districts: Object.fromEntries(dStatMap.entries()),
  }).replace(/</g, '\\u003c');

  const surveyProvCardsHtml = survey
    ? survey.provinces
        .map((p) => {
          const donePct = Math.min(100, Math.max(0, p.coveragePct));
          const gapPct = Math.max(0, 100 - donePct);
          const doneSeg =
            donePct > 0
              ? `<div class="bg-emerald sv-seg" style="width:${donePct.toFixed(2)}%" title="ได้รับบริการตาม Care Plan: ${donePct.toFixed(2)}% (${p.carePlanCount.toLocaleString()} ราย)"></div>`
              : '';
          const gapSeg =
            gapPct > 0
              ? `<div class="bg-rose sv-seg" style="width:${gapPct.toFixed(2)}%" title="ยังไม่ได้จัดทำ Care Plan: ${gapPct.toFixed(2)}% (${p.gapCount.toLocaleString()} ราย)"></div>`
              : '';
          return `<button type="button" class="sv-prov-btn" data-sv-prov="${esc(p.province)}">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
              <strong style="font-size:14px;color:#0c0a09">${esc(p.province)}</strong>
              <strong class="mono st-emerald" style="font-size:13px">${p.coveragePct.toFixed(2)}%</strong>
            </div>
            <div class="sv-bar" aria-label="สัดส่วนความครอบคลุม ${esc(p.province)}">${doneSeg}${gapSeg}</div>
            <div class="muted" style="margin-top:8px;line-height:1.45">
              <div>ได้รับบริการ <strong class="mono" style="color:#0c0a09">${p.carePlanCount.toLocaleString()}</strong> / <span class="mono">${p.totalDependents.toLocaleString()}</span> ราย</div>
              <div>ยังไม่ได้จัดทำ <strong class="mono st-rose">${p.gapCount.toLocaleString()}</strong> ราย</div>
            </div>
          </button>`;
        })
        .join('')
    : '';
  const surveyPayloadJson = survey
    ? JSON.stringify({
        asOf: survey.asOf,
        dateStamp: survey.dateStamp,
        provinces: survey.provinces.map((p) => p.province),
        rows: survey.rows.map((r) => [
          r.province,
          r.district,
          r.fundCode,
          r.unitCode,
          r.unitNameMatched ? 1 : 0,
          r.unitNameMatched ? r.unitName : '',
          r.approvedProject,
          r.carePlanCount,
          r.totalDependents,
        ]),
        funds: survey.fundSummaries.map((f) => [
          f.province,
          f.district,
          f.subdistrict,
          f.fundCode,
          f.unitCount,
          f.approvedProject,
          f.carePlanCount,
          f.totalDependents,
        ]),
      }).replace(/</g, '\\u003c')
    : 'null';
  const surveyMissingHtml =
    survey && survey.missingLtcFunds.length > 0
      ? `<details class="card sum-details" style="padding:0;overflow:hidden">
          <summary style="padding:12px 18px;font-size:12px;font-weight:600;color:#44403c;display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span>กองทุน LTC ที่ยังไม่ปรากฏในไฟล์สำรวจผู้มีภาวะพึ่งพิง (${survey.missingLtcFunds.length} กองทุน)</span>
            <span style="color:#1d4ed8">ดูรายชื่อ</span>
          </summary>
          <div style="border-top:1px solid #e7e5e4;padding:12px 18px;background:#fafaf9;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px">
            ${survey.missingLtcFunds
              .map(
                (mf) => `<div style="background:#fff;border:1px solid #e7e5e4;border-radius:8px;padding:8px 12px;font-size:11px">
                  <div><button type="button" class="link-btn mono fw" data-open-fund="${esc(mf.fundCode)}">${esc(mf.fundCode)}</button> <span class="muted">${esc(mf.province)} · ${esc(mf.district)}</span></div>
                  <div style="color:#44403c;margin-top:2px">${esc(mf.fundName)}</div>
                </div>`,
              )
              .join('')}
          </div>
        </details>`
      : '';
  const surveyUnmatchedCount = survey
    ? new Set(survey.rows.filter((r) => !r.unitNameMatched).map((r) => r.unitCode)).size
    : 0;
  const surveySectionHtml = survey
    ? `<section id="dependent-survey" aria-label="ข้อมูลผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ" style="display:grid;gap:14px;padding-top:8px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;border-bottom:1px solid #e7e5e4;padding-bottom:12px">
          <div style="min-width:0">
            <p class="kicker">ฐานข้อมูลผู้มีภาวะพึ่งพิง (หน่วยจัดบริการสำรวจ) · ข้อมูล ณ ${esc(survey.asOf)}</p>
            <h2 style="font-size:20px;margin:2px 0 4px">ผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ (เขต 9)</h2>
            <p class="muted" style="margin:0">${survey.totals.funds.toLocaleString()} กองทุน · ${survey.totals.units.toLocaleString()} หน่วยสำรวจ · ${survey.totals.rows.toLocaleString()} รายการคู่กองทุน–หน่วย${survey.totals.missingLtcFundsCount > 0 ? ` · ไม่พบในไฟล์สำรวจ ${survey.totals.missingLtcFundsCount} กองทุน` : ''}</p>
          </div>
          <div class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
            ${surveyUnmatchedCount > 0 ? `<button type="button" class="btn" id="svBtnUnmatchedCsv" style="font-size:12px;background:#fffbeb;border-color:#fcd34d;color:#92400e" title="ส่งออกเฉพาะหน่วยบริการที่ยังไม่พบชื่อในฐานข้อมูลหน่วยบริการ">ส่งออกหน่วยยังไม่พบชื่อ (${surveyUnmatchedCount.toLocaleString()})</button>` : ''}
            <button type="button" class="btn" id="svBtnCsv" style="font-size:12px">ส่งออก CSV (รายกองทุน)</button>
          </div>
        </div>
        <div class="kpi-grid kpi-grid-3">
          <div class="card sv-kpi-blue">
            <div class="fw" style="color:#1e40af">ผู้มีภาวะพึ่งพิงทั้งหมด</div>
            <div class="kpi-num mono" style="color:#172554">${survey.totals.totalDependents.toLocaleString()}</div>
            <div style="color:#1e40af;opacity:.85;font-size:12px">จาก ${survey.totals.units.toLocaleString()} หน่วยสำรวจ</div>
          </div>
          <div class="card sv-kpi-emerald">
            <div class="fw" style="color:#065f46">ได้รับบริการตาม Care Plan</div>
            <div class="kpi-num mono" style="color:#064e3b">${survey.totals.carePlanCount.toLocaleString()}</div>
            <div style="color:#065f46;opacity:.9;font-size:12px">ครอบคลุม <strong class="mono">${survey.totals.coverageCpPct.toFixed(2)}%</strong></div>
          </div>
          <div class="card sv-kpi-rose">
            <div class="fw" style="color:#9f1239">ยังไม่ได้จัดทำ Care Plan</div>
            <div class="kpi-num mono" style="color:#881337">${survey.totals.gapCount.toLocaleString()}</div>
            <div style="color:#9f1239;opacity:.9;font-size:12px"><strong class="mono">${(100 - survey.totals.coverageCpPct).toFixed(2)}%</strong> ของทั้งหมด</div>
          </div>
        </div>
        <div class="card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px">
            <div>
              <h2>ความครอบคลุม Care Plan เทียบจำนวนผู้มีภาวะพึ่งพิงรายจังหวัด</h2>
              <p class="muted" style="margin:0">คลิกจังหวัดเพื่อกรองตารางด้านล่าง</p>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:11px;color:#57534e">
              <span style="display:inline-flex;align-items:center;gap:5px"><span class="bg-emerald" style="width:10px;height:10px;border-radius:2px;display:inline-block"></span>ได้รับบริการตาม Care Plan</span>
              <span style="display:inline-flex;align-items:center;gap:5px"><span class="bg-rose" style="width:10px;height:10px;border-radius:2px;display:inline-block"></span>ยังไม่ได้จัดทำ Care Plan</span>
              <button type="button" class="btn" id="svBtnAllProv" style="display:none;padding:4px 10px;font-size:12px">แสดงทุกจังหวัด</button>
            </div>
          </div>
          <div style="margin-bottom:12px;padding:12px 14px;border-radius:10px;background:#fafaf9;border:1px solid #e7e5e4">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
              <strong style="font-size:14px;color:#0c0a09">ภาพรวมเขต 9</strong>
              <strong class="mono st-emerald" style="font-size:14px">${survey.totals.coverageCpPct.toFixed(2)}%</strong>
            </div>
            <div class="sv-bar" style="height:12px" role="progressbar" aria-valuenow="${survey.totals.coverageCpPct.toFixed(2)}" aria-valuemin="0" aria-valuemax="100" aria-label="ความครอบคลุมภาพรวมเขต 9">${
              (() => {
                const donePct = Math.min(100, Math.max(0, survey.totals.coverageCpPct));
                const gapPct = Math.max(0, 100 - donePct);
                const doneSeg =
                  donePct > 0
                    ? `<div class="bg-emerald sv-seg" style="width:${donePct.toFixed(2)}%" title="ได้รับบริการตาม Care Plan: ${donePct.toFixed(2)}% (${survey.totals.carePlanCount.toLocaleString()} ราย)"></div>`
                    : '';
                const gapSeg =
                  gapPct > 0
                    ? `<div class="bg-rose sv-seg" style="width:${gapPct.toFixed(2)}%" title="ยังไม่ได้จัดทำ Care Plan: ${gapPct.toFixed(2)}% (${survey.totals.gapCount.toLocaleString()} ราย)"></div>`
                    : '';
                return doneSeg + gapSeg;
              })()
            }</div>
            <div class="muted" style="margin-top:8px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 16px;font-size:12px">
              <span>ได้รับบริการตาม Care Plan <strong class="mono" style="color:#0c0a09">${survey.totals.carePlanCount.toLocaleString()}</strong> / <span class="mono">${survey.totals.totalDependents.toLocaleString()}</span> ราย</span>
              <span>ยังไม่ได้จัดทำ Care Plan <strong class="mono st-rose">${survey.totals.gapCount.toLocaleString()}</strong> ราย</span>
            </div>
          </div>
          <div class="sv-prov-grid">${surveyProvCardsHtml}</div>
        </div>
        <div class="card" style="padding:0;overflow:hidden">
          <div class="no-print" style="padding:16px 20px 12px;border-bottom:1px solid #e7e5e4;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
            <div class="tabs" role="tablist" aria-label="เลือกมุมมองข้อมูลผู้มีภาวะพึ่งพิง">
              <button type="button" class="tab active" id="svTabFunds" role="tab" aria-selected="true">รวมรายกองทุน (${survey.totals.funds.toLocaleString()})</button>
              <button type="button" class="tab" id="svTabUnits" role="tab" aria-selected="false">รายหน่วยสำรวจ (${survey.totals.rows.toLocaleString()})</button>
            </div>
            <span class="muted" id="svMatchCount">พบ <strong class="mono">${survey.totals.funds.toLocaleString()}</strong> รายการ</span>
          </div>
          <div class="filters no-print" style="grid-template-columns:2fr 1fr 1fr 1fr 1fr auto">
            <input type="search" id="svQ" placeholder="ค้นหารหัส/ชื่อกองทุน, รหัส/ชื่อหน่วย, อำเภอ..." aria-label="ค้นหาผู้มีภาวะพึ่งพิง" />
            <select id="svProv" aria-label="กรองจังหวัด">${survey.provinces.map((p) => `<option value="${esc(p.province)}">${esc(p.province)}</option>`).join('')}</select>
            <select id="svDist" aria-label="กรองอำเภอ"><option value="">ทุกอำเภอ</option></select>
            <select id="svGap" aria-label="กรองความครอบคลุม">
              <option value="">ทุกความครอบคลุม</option>
              <option value="has_gap">ยังมีผู้ที่ไม่ได้รับ CP</option>
              <option value="full">ครอบคลุมครบ 100%</option>
            </select>
            <select id="svSort" aria-label="เรียงลำดับ">
              <option value="gap_desc">ขาดมากสุดก่อน</option>
              <option value="cov_asc">ครอบคลุมต่ำสุดก่อน</option>
              <option value="dep_desc">ผู้พึ่งพิงมากสุดก่อน</option>
              <option value="cp_desc">ได้รับ CP มากสุดก่อน</option>
              <option value="area">ตามจังหวัด/อำเภอ</option>
            </select>
            <button type="button" class="btn" id="svReset" style="font-size:12px">ล้าง</button>
          </div>
          <div class="table-wrap">
            <table id="svTable" aria-label="ตารางผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ">
              <thead id="svThead"></thead>
              <tbody id="svTbody"></tbody>
            </table>
          </div>
          <div class="pager no-print" id="svPager"></div>
        </div>
        ${surveyMissingHtml}
      </section>`
    : '';

  const renderedHtml = `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(pageTitle)}</title>
    <link rel="icon" type="image/svg+xml" href="${esc(faviconHref)}" />
    <meta name="description" content="ติดตามสถานะการดำเนินการ Care Plan กองทุน LTC เขต 9 นครราชสีมา ข้อมูล ณ ${esc(ds.asOf)} (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ)" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
    ${bingSiteAuth ? `<meta name="msvalidate.01" content="${esc(bingSiteAuth)}" />` : ''}
    ${canonicalUrl ? `<link rel="canonical" href="${esc(canonicalUrl)}" />` : ''}
    ${baseUrl ? `<link rel="sitemap" type="application/xml" href="${esc(`${baseUrl}/sitemap.xml`)}" />` : ''}
    <meta property="og:site_name" content="NHSO9 Knowledge" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${esc(pageTitle)}" />
    <meta property="og:description" content="ข้อมูล ณ ${esc(ds.asOf)} · ${ds.totals.funds} กองทุน LTC · ${ds.totals.units} หน่วยจัดบริการ ใน 4 จังหวัด เขต 9 นครราชสีมา" />
    ${canonicalUrl ? `<meta property="og:url" content="${esc(canonicalUrl)}" />` : ''}
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
    <script>if(/[?&]embed=1(?:&|$)/.test(location.search))document.documentElement.classList.add('is-embed');</script>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; font-family: "IBM Plex Sans Thai", system-ui, -apple-system, sans-serif; background: #faf9f6; color: #1c1917; line-height: 1.55; }
      .mono { font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; }
      .muted { color: #57534e; font-size: 12px; }
      .fw { font-weight: 600; }
      .small { font-size: 12px; color: #57534e; }
      .nowrap { white-space: nowrap; }
      .num { text-align: right; white-space: nowrap; }
      .topbar { background: #fff; border-bottom: 1px solid #e7e5e4; }
      .topbar-in { max-width: 1440px; margin: 0 auto; padding: 0 24px; height: 60px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
      .brand { font-size: 18px; font-weight: 700; color: #0c0a09; text-decoration: none; white-space: nowrap; }
      .topnav { display: flex; gap: 20px; font-size: 14px; }
      .topnav a { color: #57534e; text-decoration: none; white-space: nowrap; }
      .topnav a:hover, .topnav a.active { color: #1d4ed8; font-weight: 600; }
      .wrap { max-width: 1440px; margin: 0 auto; padding: 28px 24px 56px; display: grid; gap: 20px; }
      .hero { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid #e7e5e4; padding-bottom: 20px; }
      h1 { font-size: clamp(calc(22px * var(--fs-scale, 1)), calc(3vw * var(--fs-scale, 1)), calc(30px * var(--fs-scale, 1))); margin: 6px 0 8px; line-height: 1.25; }
      h2 { font-size: 16px; margin: 0 0 4px; }
      .kicker { font-size: 12px; color: #57534e; margin: 0; }
      .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; font-size: 13px; font-weight: 600; border-radius: 8px; border: 1px solid #d6d3d1; background: #fff; color: #1c1917; cursor: pointer; text-decoration: none; white-space: nowrap; }
      .btn:hover { background: #f5f5f4; }
      .btn-primary { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
      .btn-primary:hover { background: #1e40af; }
      .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
      .kpi-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 20px; }
      .kpi-num { font-size: 30px; font-weight: 700; margin: 6px 0 4px; }
      .two-col { display: grid; grid-template-columns: 7fr 5fr; gap: 20px; align-items: stretch; }
      .prov-list { display: grid; gap: 10px; margin-top: 14px; }
      .prov-btn { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; border-radius: 8px; padding: 8px; cursor: pointer; font-family: inherit; }
      .prov-btn:hover { background: #fafaf9; }
      .prov-btn.active { background: #eff6ff; border-color: #bfdbfe; }
      .prov-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; font-size: 14px; margin-bottom: 6px; }
      .bar-track { height: 18px; background: #f5f5f4; border-radius: 5px; overflow: hidden; }
      .bar-stack { height: 100%; display: flex; }
      .seg { height: 100%; }
      .bg-sky { background: #0284c7; }
      .bg-emerald { background: #059669; }
      .bg-amber { background: #f59e0b; }
      .bg-orange { background: #ea580c; }
      .bg-rose { background: #e11d48; }
      .st-sky { color: #075985; }
      .st-emerald { color: #065f46; }
      .st-amber { color: #92400e; }
      .st-orange { color: #9a3412; }
      .st-rose { color: #9f1239; }
      .st-stone { color: #44403c; }
      .sv-kpi-blue { background: #eff6ff; border-color: #bfdbfe; border-top: 4px solid #2563eb; }
      .sv-kpi-emerald { background: #ecfdf5; border-color: #a7f3d0; border-top: 4px solid #059669; }
      .sv-kpi-rose { background: #fff1f2; border-color: #fecdd3; border-top: 4px solid #e11d48; }
      .legend { display: flex; flex-wrap: wrap; gap: 12px 16px; margin-top: 16px; padding-top: 12px; border-top: 1px solid #f5f5f4; font-size: 12px; color: #57534e; }
      .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th, td { border-bottom: 1px solid #e7e5e4; padding: 8px 12px; text-align: left; vertical-align: top; }
      thead th { background: #fafaf9; font-weight: 600; color: #44403c; font-size: 12px; white-space: nowrap; }
      .sub { display: block; font-size: 11px; color: #57534e; margin-top: 2px; }
      .st-row { cursor: pointer; }
      .st-row:hover td { background: #fafaf9; }
      .st-row.active td { background: #eff6ff; }
      .explorer { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden; }
      .tabbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #e7e5e4; }
      .tabs { display: inline-flex; gap: 4px; background: #f5f5f4; padding: 4px; border-radius: 8px; flex-wrap: wrap; border: 1px solid #e7e5e4; }
      .tab { border: 0; background: transparent; padding: 7px 12px; font-size: 13px; font-weight: 500; color: #57534e; border-radius: 6px; cursor: pointer; font-family: inherit; white-space: nowrap; transition: background-color 150ms ease, color 150ms ease; }
      .tab.active { background: #fff; color: #0c0a09; font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
      .tab.active-blue { background: #1d4ed8; color: #fff; font-weight: 600; }
      .tab.active-emerald { background: #047857; color: #fff; font-weight: 600; }
      .tab.active-rose { background: #be123c; color: #fff; font-weight: 600; }
      .tab.active-sky { background: #0369a1; color: #fff; font-weight: 600; }
      .tab.active-amber { background: #d97706; color: #fff; font-weight: 600; }
      .sort-th { border: 0; background: transparent; padding: 0; font: inherit; color: inherit; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
      .sort-th:hover { color: #0c0a09; }
      .sort-ind { font-size: 10px; color: #a8a29e; }
      .sort-ind.on { color: #1d4ed8; }
      .grp-sep { width: 1px; height: 24px; background: #e7e5e4; display: inline-block; }
      .filters { display: grid; grid-template-columns: 2fr 1fr 1fr 1.2fr 1fr auto; gap: 10px; padding: 14px 20px; background: #fafaf9; border-bottom: 1px solid #e7e5e4; }
      .filters input, .filters select { width: 100%; padding: 8px 10px; font-size: 13px; border: 1px solid #d6d3d1; border-radius: 7px; background: #fff; font-family: inherit; color: #1c1917; }
      .expg-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 11px 20px; background: #fff; border-bottom: 1px solid #e7e5e4; }
      .expg-btn { padding: 6px 12px; font-size: 12px; font-weight: 600; border-radius: 7px; border: 1px solid #d6d3d1; background: #fff; color: #44403c; cursor: pointer; font-family: inherit; white-space: nowrap; }
      .expg-btn.active-all { background: #1c1917; border-color: #1c1917; color: #fff; }
      .expg-btn.dec { background: #fff1f2; border-color: #fecdd3; color: #9f1239; }
      .expg-btn.dec.active { background: #e11d48; border-color: #e11d48; color: #fff; }
      .expg-btn.q1 { background: #fffbeb; border-color: #fde68a; color: #92400e; }
      .expg-btn.q1.active { background: #f59e0b; border-color: #f59e0b; color: #fff; }
      .expg-btn.apr { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
      .expg-btn.apr.active { background: #059669; border-color: #059669; color: #fff; }
      .table-wrap { overflow-x: auto; }
      .pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 20px; border-top: 1px solid #e7e5e4; font-size: 12px; color: #57534e; }
      .js-on .hidden-by-js { display: none; }
      .map-grid { display: grid; grid-template-columns: 8fr 4fr; gap: 20px; align-items: stretch; margin-top: 16px; }
      .map-canvas { background: #faf9f6; border: 1px solid #e7e5e4; border-radius: 10px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; }
      .map-svg { width: 100%; height: auto; max-height: 520px; display: block; user-select: none; }
      .map-dist { stroke: #ffffff; stroke-width: 0.7; cursor: pointer; transition: opacity 150ms ease; }
      .map-dist:hover { stroke: #0c0a09; stroke-width: 1.6; }
      .map-dist.selected { stroke: #1d4ed8; stroke-width: 2.2; }
      .map-dist.dimmed { opacity: 0.3; }
      .map-prov { stroke: #ffffff; stroke-width: 1.4; cursor: pointer; transition: opacity 150ms ease; }
      .map-prov:hover { stroke: #0c0a09; stroke-width: 2.2; }
      .map-prov.selected { stroke: #1d4ed8; stroke-width: 2.8; }
      .map-side { display: flex; flex-direction: column; gap: 14px; }
      .map-box { border: 1px solid #e7e5e4; border-radius: 10px; padding: 16px; background: #fafaf9; }
      .map-dl { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; margin: 12px 0 0; padding-top: 12px; border-top: 1px solid #e7e5e4; font-size: 13px; }
      .map-dl dt { font-size: 11px; color: #57534e; }
      .map-dl dd { margin: 2px 0 0; font-weight: 700; }
      .hot-list { list-style: none; padding: 0; margin: 10px 0 0; }
      .hot-list li { border-bottom: 1px solid #f5f5f4; }
      .hot-list li:last-child { border-bottom: 0; }
      .hot-btn { width: 100%; border: 0; background: transparent; padding: 6px 6px; margin: 0 -6px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; gap: 8px; cursor: pointer; font-family: inherit; font-size: 13px; text-align: left; }
      .hot-btn:hover { background: #f5f5f4; }
      .hot-btn.selected { background: #eff6ff; color: #1e3a8a; }
      .hero-sub { white-space: nowrap; }
      .fund-click-row { cursor: pointer; }
      .fund-click-row:hover td { background: #eff6ff; }
      .link-btn { border: 0; background: transparent; color: #1d4ed8; padding: 0; cursor: pointer; font-size: inherit; text-decoration: none; }
      .link-btn:hover { color: #1e3a8a; text-decoration: underline; }
      .unit-link { color: #1d4ed8; text-decoration: none; font-weight: 600; }
      .unit-link:hover { color: #1e3a8a; text-decoration: underline; }
      .btn-detail { border: 1px solid #d6d3d1; background: #f5f5f4; color: #1c1917; font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 6px; cursor: pointer; font-family: inherit; white-space: nowrap; }
      .fs-ctrl { display: inline-flex; align-items: center; border: 1px solid #d6d3d1; border-radius: 8px; background: #fff; overflow: hidden; height: 36px; }
      .fs-btn { border: 0; background: transparent; color: #44403c; font-family: inherit; font-weight: 600; font-size: 13px !important; padding: 0 10px; height: 100%; cursor: pointer; line-height: 1; white-space: nowrap; }
      .fs-btn:hover:not(:disabled) { background: #f5f5f4; }
      .fs-btn:disabled { opacity: .4; cursor: not-allowed; }
      .fs-pct { border-left: 1px solid #e7e5e4; border-right: 1px solid #e7e5e4; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px !important; color: #57534e; font-variant-numeric: tabular-nums; }
      .btn-detail:hover { background: #e7e5e4; }
      .modal-backdrop { position: fixed; inset: 0; background: rgba(28,25,23,0.52); display: none; align-items: center; justify-content: center; padding: 14px; z-index: 100; }
      .modal-backdrop.open { display: flex; }
      .modal-card { background: #fff; border: 1px solid #e7e5e4; border-radius: 14px; width: 100%; max-width: 1024px; max-height: 90vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.22); }
      .modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 16px 20px; border-bottom: 1px solid #e7e5e4; background: #fafaf9; }
      .modal-body { overflow-y: auto; padding: 18px 20px; display: grid; gap: 16px; }
      .modal-foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 20px; border-top: 1px solid #e7e5e4; background: #fafaf9; }
      .modal-kpi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .modal-kpi-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .mkpi { background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 10px; padding: 11px 13px; }
      .mkpi.em { background: #ecfdf5; border-color: #a7f3d0; }
      .mkpi-val { font-size: 22px; font-weight: 700; margin: 2px 0; }
      .yr-tabs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .yr-btn { padding: 5px 11px; font-size: 12px; font-weight: 600; border-radius: 7px; border: 1px solid #d6d3d1; background: #fff; color: #44403c; cursor: pointer; font-family: inherit; white-space: nowrap; }
      .yr-btn.active { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
      .yr-btn.active-all { background: #1c1917; border-color: #1c1917; color: #fff; }
      .pill { display: inline-block; padding: 2px 7px; font-size: 11px; font-weight: 600; border-radius: 5px; border: 1px solid #e7e5e4; white-space: nowrap; }
      .pill-em { background: #ecfdf5; color: #065f46; border-color: #a7f3d0; }
      .pill-sky { background: #f0f9ff; color: #075985; border-color: #bae6fd; }
      .pill-amb { background: #fffbeb; color: #92400e; border-color: #fde68a; }
      .pill-rose { background: #fff1f2; color: #9f1239; border-color: #fecdd3; }
      .alert-box { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; border-radius: 8px; padding: 8px 12px; font-size: 12px; }
      .sum-details summary { list-style: none; cursor: pointer; }
      .sum-details summary::-webkit-details-marker { display: none; }
      .sum-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px 16px; padding: 14px 18px; }
      .sum-text { flex: 1 1 560px; min-width: 0; }
      .sum-toggle { display: inline-flex; align-items: center; padding: 6px 12px; font-size: 12px; font-weight: 600; color: #1d4ed8; background: #eff6ff; border-radius: 8px; white-space: nowrap; flex-shrink: 0; }
      .sum-toggle:hover { background: #dbeafe; }
      .sum-details .when-open { display: none; }
      .sum-details[open] .when-closed { display: none; }
      .sum-details[open] .when-open { display: inline; }
      .sum-panel { border-top: 1px solid #e7e5e4; padding: 16px 18px; background: #fafaf9; }
      .sv-prov-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
      .sv-prov-btn { text-align: left; background: #e7e5e4; border: 1px solid #d6d3d1; border-radius: 10px; padding: 12px 14px; cursor: pointer; font-family: inherit; }
      .sv-prov-btn:hover { background: #dedbd8; }
      .sv-prov-btn.active { background: #eff6ff; border-color: #93c5fd; }
      .sv-prov-btn .sv-bar { background: rgba(255,255,255,0.92); }
      .sv-prov-btn.active .sv-bar { background: #dbeafe; }
      .sv-bar { width: 100%; height: 10px; background: #e7e5e4; border-radius: 999px; overflow: hidden; margin-top: 8px; display: flex; }
      .sv-seg { height: 100%; transition: filter .12s ease; }
      .sv-seg:hover { filter: brightness(0.95); }
      html.is-embed .topbar, html.is-embed footer, html.is-embed .embed-hide { display: none !important; }
      html.is-embed .wrap { padding-top: 14px; padding-bottom: 20px; }
      footer { max-width: 1440px; margin: 0 auto; padding: 0 24px 36px; font-size: 12px; color: #57534e; }
      footer a { color: #1d4ed8; text-decoration: none; }
      @media (max-width: 960px) {
        .hero-sub { white-space: normal; }
        .kpi-grid, .modal-kpi, .sv-prov-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .kpi-grid-3, .modal-kpi-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .two-col, .map-grid { grid-template-columns: 1fr; }
        .filters { grid-template-columns: 1fr 1fr !important; }
      }
      @media (max-width: 560px) {
        .kpi-grid, .kpi-grid-3, .filters, .modal-kpi, .modal-kpi-3, .sv-prov-grid { grid-template-columns: 1fr !important; }
        .wrap, .topbar-in, footer { padding-left: 12px; padding-right: 12px; }
        .card { padding: 14px; }
        .tabbar, .expg-bar, .filters, .pager { padding-left: 12px; padding-right: 12px; }
        .hero > div { min-width: 0; max-width: 100%; }
        .tab { white-space: normal; text-align: center; }
        .btn { white-space: normal; }
        .grp-sep { display: none; }
      }
      @media print {
        @page { size: A4 landscape; margin: 10mm; }
        :root { --fs-scale: 1 !important; }
        body { background: #fff !important; }
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .topbar, footer, .no-print, .fs-ctrl, .filters, .expg-bar, .pager, .tabs, .grp-sep, .modal-backdrop, .btn, #btnClearMap, #btnAllProv, #svBtnAllProv { display: none !important; }
        .wrap { max-width: none !important; padding: 0 !important; gap: 12px !important; }
        .card, .explorer, .map-box, .sv-prov-btn { break-inside: avoid; box-shadow: none !important; }
        .table-wrap { overflow: visible !important; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; }
        .hidden-by-js { display: table-row !important; }
      }
    </style>
  </head>
  <body>
    ${
      isLtcPage
        ? ''
        : `<header class="topbar">
      <div class="topbar-in">
        <a class="brand" href="${esc(homeHref)}">NHSO9 Knowledge</a>
        <nav class="topnav" aria-label="เมนูหลัก">
          <a href="${esc(homeHref)}">คลังความรู้</a>
          <a href="${esc(carePlanHref)}" class="active">Care Plan เขต 9</a>
          <a href="${esc(ltcCarePlanHref)}">LTC Care Plan เขต 9</a>
          <a href="${esc(baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/')}">บัญชีเร่งรัด (Watchlist)</a>
        </nav>
      </div>
    </header>`
    }

    <main class="wrap">
      <section class="hero">
        <div style="min-width:0">
          <p class="kicker">สปสช. เขต 9 นครราชสีมา · ข้อมูล ณ ${esc(ds.asOf)}</p>
          <h1>${esc(ds.title)}</h1>
          <p class="muted" style="font-size:14px;margin:0;white-space:normal">
            <span class="hero-sub">${esc(options.subtitleText || `ติดตามสถานะการจัดทำ Care Plan รายจังหวัด รายกองทุน (${ds.totals.funds.toLocaleString()} กองทุน) และหน่วยจัดบริการ (${ds.totals.units.toLocaleString()} หน่วยจัดบริการ)`)}</span>
          </p>
        </div>
        <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${
            isLtcPage
              ? `<div class="fs-ctrl" role="group" aria-label="ปรับขนาดตัวอักษร">
            <button type="button" class="fs-btn" id="fsDec" title="ลดขนาดตัวอักษร" aria-label="ลดขนาดตัวอักษร">ก−</button>
            <button type="button" class="fs-btn fs-pct" id="fsReset" title="รีเซ็ตขนาดตัวอักษรเป็น 100%" aria-label="รีเซ็ตขนาดตัวอักษร">100%</button>
            <button type="button" class="fs-btn" id="fsInc" title="เพิ่มขนาดตัวอักษร" aria-label="เพิ่มขนาดตัวอักษร">ก+</button>
          </div>
          <button type="button" class="btn" id="btnPrint" title="พิมพ์หรือบันทึกเป็น PDF">พิมพ์ / PDF</button>`
              : `<a class="btn embed-hide" style="background:#dc2626;border-color:#dc2626;color:#fff" href="${esc(baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/')}">บัญชีเร่งรัด (Watchlist)</a>`
          }
          <button type="button" class="btn btn-primary" id="btnExportCsv">ส่งออก CSV</button>
        </div>
      </section>

      <section class="kpi-grid" aria-label="ตัวชี้วัดหลัก">
        <div class="card">
          <div class="muted">กองทุน LTC ทั้งหมด</div>
          <div class="kpi-num mono">${ds.totals.funds.toLocaleString()}</div>
          <div class="muted">ครอบคลุม ${ds.provinces.length} จังหวัด · ${ds.totals.units.toLocaleString()} หน่วยจัดบริการ</div>
        </div>
        <div class="card">
          <div class="muted st-emerald fw">อนุมัติ Care Plan ปี 2569–2570</div>
          <div class="kpi-num mono">${ds.totals.activeFunds.toLocaleString()}</div>
          <div class="muted">${ds.totals.activeRatePct.toFixed(2)}% (2569: ${ds.totals.approved2569} · 2570: ${ds.totals.approved2570})</div>
        </div>
        <div class="card">
          <div class="muted st-amber fw">จะสิ้นสุดข้อตกลง ธ.ค. 2569</div>
          <div class="kpi-num mono">${ds.totals.ending2569.toLocaleString()}</div>
          <div class="muted">${ds.totals.endingRatePct.toFixed(2)}%${endingFrom2569 > 0 || endingFrom2568 > 0 ? ` (CP 2569: ${endingFrom2569} · CP 2568: ${endingFrom2568})` : ' · ควรติดตามต่ออายุ'}</div>
        </div>
        <div class="card">
          <div class="muted st-rose fw">ขาดการดำเนินการ (ต่อเนื่อง/68–70)</div>
          <div class="kpi-num mono">${ds.totals.inactiveTotal.toLocaleString()}</div>
          <div class="muted">${ds.totals.inactiveRatePct.toFixed(2)}% (ต่อเนื่อง: ${ds.totals.inactiveContinuous} · 68–70: ${ds.totals.inactive2568_2570})</div>
        </div>
      </section>

      ${options.extraSummaryHtml || ''}

      ${
        showProvinceNav
          ? `<nav class="card" aria-label="ดูข้อมูล Care Plan แยกรายจังหวัด" style="padding:12px 18px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;font-size:13px">
        <strong style="color:#44403c">ตารางข้อมูลแยกรายจังหวัด:</strong>
        ${CARE_PLAN_PROVINCE_PAGES.map((p) => {
          const ps = ds.provinces.find((x) => x.province === p.province);
          const href = baseUrl ? `${baseUrl}/${p.slug}/` : `../${p.slug}/`;
          return `<a href="${esc(href)}" style="color:#1d4ed8;text-decoration:none;font-weight:500">จ.${esc(p.province)}${ps ? ` (${ps.totalFunds} กองทุน)` : ''}</a>`;
        }).join('\n        ')}
      </nav>`
          : ''
      }

      <section class="card" aria-label="แผนที่สถานะ Care Plan รายพื้นที่">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px">
          <div>
            <h2>แผนที่สถานะ Care Plan รายพื้นที่ (เขต 9 นครราชสีมา)</h2>
            <p class="muted" style="margin:2px 0 0">ขอบเขตจริง 4 จังหวัด 88 อำเภอ · ชี้เมาส์เพื่อดูรายละเอียด หรือคลิกพื้นที่เพื่อกรองตารางด้านล่าง</p>
          </div>
          <div class="no-print" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <div class="tabs" role="group" aria-label="เลือกระดับแผนที่">
              <button type="button" class="tab active-blue" data-map-level="district">ระดับอำเภอ (88)</button>
              <button type="button" class="tab" data-map-level="province">ระดับจังหวัด (4)</button>
            </div>
            <span class="grp-sep" aria-hidden="true"></span>
            <div class="tabs" role="group" aria-label="เลือกตัวชี้วัดสีแผนที่">
              <button type="button" class="tab active-emerald" data-map-metric="active">% อนุมัติปี 69–70</button>
              <button type="button" class="tab" data-map-metric="inactive">จำนวนขาดดำเนินการ</button>
              ${hasTracking ? '<button type="button" class="tab" data-map-metric="expiring_30">สิ้นสุดใน 30 วัน</button>' : ''}
              ${survey ? '<button type="button" class="tab" data-map-metric="coverage">% ความครอบคลุม</button>' : ''}
            </div>
            <button type="button" class="btn" id="btnClearMap" style="display:none;padding:5px 10px;font-size:12px">ล้างพื้นที่</button>
          </div>
        </div>
        <div class="map-grid">
          <div class="map-canvas">
            <svg viewBox="${REGION9_MAP_VIEWBOX}" role="img" aria-label="แผนที่ขอบเขต 4 จังหวัด และ 88 อำเภอ เขต 9" class="map-svg" id="r9Map">
              <g id="mapLayerDistricts">${districtPathsHtml}${provinceOutlinesHtml}</g>
              <g id="mapLayerProvinces" style="display:none">${provincePathsHtml}</g>
              <g pointer-events="none">${provinceLabelsHtml}</g>
            </svg>
            <div class="legend" id="mapLegend" style="margin-top:12px;padding-top:10px;border-top:1px solid #e7e5e4;justify-content:space-between"></div>
          </div>
          <div class="map-side">
            <div class="map-box" id="mapInspector">
              <div class="fw" style="font-size:14px">ภาพรวมเขต 9 นครราชสีมา</div>
              <p class="muted" style="margin:6px 0 0">ชี้เมาส์หรือคลิกบนอำเภอ/จังหวัดในแผนที่เพื่อดูรายละเอียดรายพื้นที่ และกรองตารางด้านล่างอัตโนมัติ</p>
            </div>
            <div class="map-box" style="background:#fff;flex:1">
              <div class="fw" style="font-size:14px" id="hotTitle">10 อำเภอควรติดตามให้เกิดการดูแลต่อเนื่อง</div>
              <div class="muted" id="hotSub">เรียงตามร้อยละการอนุมัติต่ำที่สุด</div>
              <ul class="hot-list" id="hotList"></ul>
            </div>
          </div>
        </div>
      </section>

      <section class="two-col">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
            <div>
              <h2>สัดส่วนการดำเนินการแยกตามจังหวัด</h2>
              <p class="muted" style="margin:0">คลิกที่จังหวัดเพื่อกรองตารางด้านล่าง</p>
            </div>
            <button type="button" class="btn" id="btnAllProv" style="display:none;padding:4px 10px;font-size:12px">แสดงทุกจังหวัด</button>
          </div>
          <div class="prov-list">${provinceBarsHtml}</div>
          <div class="legend">
            <span><span class="swatch bg-sky"></span>อนุมัติปี 2570</span>
            <span><span class="swatch bg-emerald"></span>อนุมัติปี 2569</span>
            <span><span class="swatch bg-amber"></span>จะสิ้นสุด ธ.ค. 2569</span>
            <span><span class="swatch bg-orange"></span>ขาดต่อเนื่อง</span>
            <span><span class="swatch bg-rose"></span>ขาด 2568–2570</span>
          </div>
        </div>

        <div class="card">
          <h2>สรุปตามสถานะการดำเนินการ</h2>
          <p class="muted" style="margin:0 0 10px">คลิกแถวเพื่อกรองตามสถานะ</p>
          <div class="table-wrap">
            <table aria-label="สรุปสถานะ Care Plan">
              <thead><tr><th scope="col">สถานะ</th><th scope="col" class="num">กองทุน</th><th scope="col" class="num">ร้อยละ</th></tr></thead>
              <tbody>${statusRowsHtml}</tbody>
              <tfoot><tr><td><strong>รวมทั้งหมด</strong></td><td class="num mono"><strong>${ds.totals.funds.toLocaleString()}</strong></td><td class="num mono">100.00%</td></tr></tfoot>
            </table>
          </div>
        </div>
      </section>

      <section class="explorer">
        <div class="tabbar no-print">
          <div class="tabs" role="tablist">
            <button type="button" class="tab active" data-tab="funds">รายกองทุน LTC (${ds.totals.funds.toLocaleString()})</button>
            <button type="button" class="tab" data-tab="units">หน่วยจัดบริการ (${ds.totals.units.toLocaleString()})</button>
          </div>
          <span class="muted mono" id="matchCount">แสดงทั้งหมด ${ds.totals.funds.toLocaleString()} กองทุน</span>
        </div>

        <div class="filters no-print" id="filterBar">
          <input type="search" id="qInput" placeholder="ค้นหารหัสกองทุน (J0971), รหัสหน่วย (03968), ชื่อ, ตำบล..." aria-label="ค้นหา" />
          <select id="provSelect" aria-label="จังหวัด"><option value="">ทุกจังหวัด</option>${provinceOptions}</select>
          <select id="distSelect" aria-label="อำเภอ"><option value="">ทุกอำเภอ</option></select>
          <select id="catSelect" aria-label="สถานะ"><option value="">ทุกสถานะ</option>${statusOptions}</select>
          <select id="affSelect" aria-label="สังกัด" style="display:none"><option value="">ทุกสังกัด</option>${affOptions}</select>
          <button type="button" class="btn" id="btnReset">ล้าง</button>
        </div>
        ${
          hasTracking
            ? `<div class="expg-bar no-print" role="group" aria-label="กรองตามกลุ่มวันสิ้นสุดข้อตกลงเร็วที่สุด">
          <span class="muted fw" style="margin-right:4px">วันสิ้นสุดข้อตกลงเร็วที่สุด:</span>
          <button type="button" class="expg-btn active-all" data-expg="">ทั้งหมด</button>
          <button type="button" class="expg-btn dec" data-expg="lt30">น้อยกว่า 30 วัน (${expiryCounts.lt30})</button>
          <button type="button" class="expg-btn q1" data-expg="lt90" title="30–89 วัน">น้อยกว่า 90 วัน (${expiryCounts.lt90})</button>
          <button type="button" class="expg-btn apr" data-expg="gt90" title="90 วันขึ้นไป">มากกว่า 90 วัน (${expiryCounts.gt90})</button>
        </div>`
            : ''
        }

        <div id="panelFunds">
          <div class="table-wrap">
            <table id="fundsTable" aria-label="รายชื่อกองทุน LTC เขต 9">
              <thead><tr><th scope="col" aria-sort="none"><button type="button" class="sort-th" data-fsort="fundCode">รหัสกองทุน<span class="sort-ind" data-fsort-ind="fundCode">↕</span></button></th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด / อำเภอ</th><th scope="col">สรุปการดำเนินการ</th>${hasTracking ? '<th scope="col" class="num" aria-sort="none"><button type="button" class="sort-th" data-fsort="cp69">CP 2569 (อนุมัติ)<span class="sort-ind" data-fsort-ind="cp69">↕</span></button></th><th scope="col" class="num" aria-sort="none"><button type="button" class="sort-th" data-fsort="cp70">CP 2570 (อนุมัติ)<span class="sort-ind" data-fsort-ind="cp70">↕</span></button></th><th scope="col" class="num" aria-sort="none"><button type="button" class="sort-th" data-fsort="cpTotal">รวม CP<span class="sort-ind" data-fsort-ind="cpTotal">↕</span></button></th><th scope="col" aria-sort="ascending"><button type="button" class="sort-th" data-fsort="endDate">สิ้นสุดข้อตกลงเร็วที่สุด<span class="sort-ind on" data-fsort-ind="endDate">▲</span></button></th>' : '<th scope="col">CP ปี 2569</th><th scope="col">CP ปี 2570</th>'}${hasFundModal ? '<th scope="col" class="num no-print">ดูข้อมูล</th>' : ''}</tr></thead>
              <tbody>${fundRowsHtml}</tbody>
            </table>
          </div>
          <div class="pager no-print" id="pagerFunds"></div>
        </div>

        <div id="panelUnits">
          <div class="table-wrap">
            <table id="unitsTable" aria-label="รายชื่อหน่วยจัดบริการ LTC เขต 9">
              <thead><tr><th scope="col">รหัสหน่วยจัดบริการ</th><th scope="col">ชื่อหน่วยบริการ</th><th scope="col">สังกัด</th><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด / อำเภอ</th><th scope="col">สถานะกองทุน</th></tr></thead>
              <tbody>${unitRowsHtml}</tbody>
            </table>
          </div>
          <div class="pager no-print" id="pagerUnits"></div>
        </div>
      </section>
      ${surveySectionHtml}
    </main>

    ${
      isLtcPage
        ? ''
        : `<footer>
      <a href="${esc(homeHref)}">กลับหน้าหลัก NHSO9 Knowledge</a> · <a href="${esc(baseUrl ? `${baseUrl}/sitemap.xml` : '../sitemap.xml')}">sitemap.xml</a>
    </footer>`
    }
    ${
      hasFundModal
        ? `<div class="modal-backdrop" id="fundModal" role="dialog" aria-modal="true" aria-labelledby="fmTitle">
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
              <span id="fmCode" class="mono fw" style="background:#1c1917;color:#fff;padding:2px 8px;border-radius:6px;font-size:12px"></span>
              <span id="fmBadge" class="pill"></span>
            </div>
            <h2 id="fmTitle" style="font-size:18px;margin:0"></h2>
            <p id="fmSub" class="muted" style="margin:3px 0 0"></p>
          </div>
          <button type="button" class="btn" id="fmClose" style="padding:5px 10px" aria-label="ปิด">✕</button>
        </div>
        <div class="modal-body" id="fmBody"></div>
        <div class="modal-foot">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${isLtcPage ? '' : `<a id="fmWl" class="btn embed-hide" style="background:#dc2626;border-color:#dc2626;color:#fff;font-size:12px" href="${esc(watchlistBaseHref)}">บันทึกเร่งรัด (Watchlist)</a>`}
            <button type="button" id="fmCsv" class="btn" style="background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8;font-size:12px;display:none">ส่งออก CSV กองทุนนี้</button>
          </div>
          <button type="button" class="btn" id="fmCloseBtn" style="font-size:12px">ปิดหน้าต่าง</button>
        </div>
      </div>
    </div>`
        : ''
    }

    <script>
      (function () {
        document.documentElement.classList.add('js-on');
        (function initFontScale() {
          var decBtn = document.getElementById('fsDec');
          var incBtn = document.getElementById('fsInc');
          var resetBtn = document.getElementById('fsReset');
          if (!decBtn || !incBtn || !resetBtn) return;
          var steps = [0.9, 1, 1.1, 1.2, 1.3, 1.4];
          var key = 'ltc-care-plan-font-scale';
          var scale = 1;
          try {
            var saved = parseFloat(window.localStorage.getItem(key) || '1');
            if (steps.indexOf(saved) !== -1) scale = saved;
          } catch (e) {}
          var apply = function (next) {
            scale = next;
            document.documentElement.style.setProperty('--fs-scale', String(scale));
            var idx = steps.indexOf(scale);
            resetBtn.textContent = Math.round(scale * 100) + '%';
            decBtn.disabled = idx <= 0;
            incBtn.disabled = idx >= steps.length - 1;
            try { window.localStorage.setItem(key, String(scale)); } catch (e) {}
          };
          decBtn.addEventListener('click', function () {
            var idx = steps.indexOf(scale);
            if (idx > 0) apply(steps[idx - 1]);
          });
          incBtn.addEventListener('click', function () {
            var idx = steps.indexOf(scale);
            if (idx >= 0 && idx < steps.length - 1) apply(steps[idx + 1]);
          });
          resetBtn.addEventListener('click', function () { apply(1); });
          apply(scale);
        })();
        var btnPrint = document.getElementById('btnPrint');
        if (btnPrint) btnPrint.addEventListener('click', function () { window.print(); });
        var PAGE = 20;
        var CP_DATA = ${cpDataJson};
        var TH_M = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
        function escHtmlBase(s) {
          return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        }
        function fmtThBe(iso) {
          if (!iso) return '-';
          var p = String(iso).split('-');
          if (p.length !== 3) return iso;
          return parseInt(p[2], 10) + ' ' + (TH_M[parseInt(p[1], 10) - 1] || p[1]) + ' ' + (parseInt(p[0], 10) + 543);
        }
        function fmtSlashBe(iso) {
          if (!iso) return '';
          var p = String(iso).split('-');
          if (p.length !== 3) return iso;
          return p[2] + '/' + p[1] + '/' + (parseInt(p[0], 10) + 543);
        }
        function shortCatLabel(cat, st) {
          if (cat === 'approved_2570') return 'อนุมัติ CP ปี 2570';
          if (cat === 'approved_2569') return 'อนุมัติ CP ปี 2569';
          if (cat === 'ending_2569') {
            var s = String(st || '');
            if (s.indexOf('ปี 2569') !== -1 && s.indexOf('ปี 2568') === -1) return 'อนุมัติ CP ปี 2569 (สิ้นสุด ธ.ค. 69)';
            if (s.indexOf('ปี 2568') !== -1 && s.indexOf('ธ.ค.') !== -1) return 'อนุมัติ CP ปี 2568 (สิ้นสุด ธ.ค. 69)';
            return 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
          }
          if (cat === 'inactive_continuous') return 'ขาดดำเนินการต่อเนื่อง';
          if (cat === 'inactive_2568_2570') return 'ขาดดำเนินการ 2568–2570';
          return 'อื่น ๆ';
        }
        function catCls(cat) {
          if (cat === 'approved_2570') return 'st-sky';
          if (cat === 'approved_2569') return 'st-emerald';
          if (cat === 'ending_2569') return 'st-amber';
          if (cat === 'inactive_continuous') return 'st-orange';
          if (cat === 'inactive_2568_2570') return 'st-rose';
          return 'st-stone';
        }
        var getTodayIso = function () {
          var now = new Date();
          var y = now.getFullYear();
          var m = String(now.getMonth() + 1).padStart(2, '0');
          var d = String(now.getDate()).padStart(2, '0');
          return y + '-' + m + '-' + d;
        };
        var TODAY_ISO = getTodayIso();
        var diffDaysIso = function (endIso, baseIso) {
          return Math.floor((Date.parse(endIso + 'T00:00:00Z') - Date.parse(baseIso + 'T00:00:00Z')) / 86400000);
        };
        var expiryGroupFromIso = function (iso) {
          if (!iso) return '';
          var d = diffDaysIso(iso, TODAY_ISO);
          if (d < 30) return 'lt30';
          if (d < 90) return 'lt90';
          return 'gt90';
        };
        var state = { tab: 'funds', q: '', prov: '', dist: '', cat: '', expg: '', aff: '', page: 1, sortKey: 'endDate', sortDir: 'asc' };
        var fundRows = CP_DATA ? [] : Array.prototype.slice.call(document.querySelectorAll('#fundsTable tbody tr'));
        var unitRows = CP_DATA ? [] : Array.prototype.slice.call(document.querySelectorAll('#unitsTable tbody tr'));
        var fundsTbody = document.querySelector('#fundsTable tbody');
        var unitsTbody = document.querySelector('#unitsTable tbody');
        var jsonFunds = [];
        var jsonUnits = [];
        if (CP_DATA) {
          var HT = CP_DATA.ht === 1;
          var fundByCode = {};
          for (var fi = 0; fi < CP_DATA.f.length; fi++) {
            var rf = CP_DATA.f[fi];
            var fObj = {
              fc: rf[0],
              fn: rf[1],
              prov: CP_DATA.p[rf[2]] || '',
              dist: CP_DATA.d[rf[3]] || '',
              sub: CP_DATA.s[rf[4]] || '',
              cat: CP_DATA.c[rf[5]] || '',
              st: CP_DATA.st[rf[6]] || '',
              a69: HT ? Number(rf[7] || 0) : 0,
              a70: HT ? Number(rf[8] || 0) : 0,
              at: HT ? Number(rf[9] || 0) : 0,
              cp69: HT ? '' : String(rf[7] || ''),
              cp70: HT ? '' : String(rf[8] || ''),
              ee: HT ? String(rf[10] || '') : '',
              expg: ''
            };
            fObj.expg = expiryGroupFromIso(fObj.ee);
            fObj.hay = (fObj.fc + ' ' + fObj.fn + ' ' + fObj.prov + ' ' + fObj.dist + ' ' + fObj.sub + ' ' + shortCatLabel(fObj.cat, fObj.st) + ' ' + fObj.st).toLowerCase();
            jsonFunds.push(fObj);
            fundByCode[fObj.fc] = fObj;
          }
          for (var ui = 0; ui < CP_DATA.u.length; ui++) {
            var ru = CP_DATA.u[ui];
            var fRef = ru[3] >= 0 ? jsonFunds[ru[3]] : null;
            var uProv = ru.length > 4 ? (CP_DATA.p[ru[4]] || '') : (fRef ? fRef.prov : '');
            var uDist = ru.length > 4 ? (CP_DATA.d[ru[5]] || '') : (fRef ? fRef.dist : '');
            var uSub = ru.length > 4 ? (CP_DATA.s[ru[6]] || '') : (fRef ? fRef.sub : '');
            var uCat = ru.length > 4 ? (CP_DATA.c[ru[7]] || '') : (fRef ? fRef.cat : '');
            var uSt = ru.length > 4 ? (CP_DATA.st[ru[8]] || '') : (fRef ? fRef.st : '');
            var uFc = ru.length > 4 ? ru[9] : (fRef ? fRef.fc : '');
            var uFn = ru.length > 4 ? ru[10] : (fRef ? fRef.fn : '');
            var uObj = {
              uc: ru[0],
              un: ru[1],
              aff: CP_DATA.a[ru[2]] || '',
              fc: uFc,
              fn: uFn,
              prov: uProv,
              dist: uDist,
              sub: uSub,
              cat: uCat,
              st: uSt,
              ee: fRef ? fRef.ee : (fundByCode[uFc] ? fundByCode[uFc].ee : ''),
              expg: ''
            };
            uObj.expg = expiryGroupFromIso(uObj.ee);
            uObj.hay = (uObj.uc + ' ' + uObj.un + ' ' + uObj.aff + ' ' + uObj.fc + ' ' + uObj.fn + ' ' + uObj.prov + ' ' + uObj.dist + ' ' + uObj.sub + ' ' + shortCatLabel(uObj.cat, uObj.st)).toLowerCase();
            jsonUnits.push(uObj);
          }
        }
        (function applyDynamicExpiry() {
          var counts = { lt30: 0, lt90: 0, gt90: 0 };
          var expBtnMap = { lt30: 'น้อยกว่า 30 วัน', lt90: 'น้อยกว่า 90 วัน', gt90: 'มากกว่า 90 วัน' };
          if (CP_DATA) {
            for (var i = 0; i < jsonFunds.length; i++) {
              var g = expiryGroupFromIso(jsonFunds[i].ee);
              jsonFunds[i].expg = g;
              if (g) counts[g]++;
            }
            for (var j = 0; j < jsonUnits.length; j++) {
              jsonUnits[j].expg = expiryGroupFromIso(jsonUnits[j].ee);
            }
          } else {
            fundRows.forEach(function (r) {
              var ee = r.dataset.ee || '';
              var g = expiryGroupFromIso(ee);
              r.dataset.expg = g;
              if (g) counts[g]++;
              var eeCell = r.children[7];
              if (eeCell && eeCell.hasAttribute('data-csv')) {
                eeCell.classList.remove('st-rose', 'st-amber', 'st-emerald', 'fw', 'muted');
                if (!ee) {
                  eeCell.classList.add('muted');
                  eeCell.title = 'ไม่มีข้อตกลงปี 2569–2570 ที่ยังไม่สิ้นสุด';
                } else {
                  var d = diffDaysIso(ee, TODAY_ISO);
                  eeCell.classList.add(g === 'lt30' ? 'st-rose' : (g === 'lt90' ? 'st-amber' : 'st-emerald'), 'fw');
                  eeCell.title = d < 0
                    ? 'เลยกำหนดแล้ว ' + Math.abs(d).toLocaleString() + ' วัน (' + ee + ')'
                    : (d === 0 ? 'สิ้นสุดวันนี้ (' + ee + ')' : 'เหลือ ' + d.toLocaleString() + ' วัน (' + ee + ')');
                }
              }
            });
            unitRows.forEach(function (r) {
              r.dataset.expg = expiryGroupFromIso(r.dataset.ee || '');
            });
          }
          Array.prototype.forEach.call(document.querySelectorAll('button.expg-btn[data-expg]'), function (b) {
            var val = b.getAttribute('data-expg');
            if (val && expBtnMap[val]) {
              b.textContent = expBtnMap[val] + ' (' + counts[val] + ')';
            }
          });
        })();
        var fundTexts = CP_DATA ? [] : fundRows.map(function (r) { return (r.textContent + ' ' + (r.dataset.sub || '')).toLowerCase(); });
        var unitTexts = CP_DATA ? [] : unitRows.map(function (r) { return (r.textContent + ' ' + (r.dataset.sub || '')).toLowerCase(); });

        var qInput = document.getElementById('qInput');
        var provSelect = document.getElementById('provSelect');
        var distSelect = document.getElementById('distSelect');
        var catSelect = document.getElementById('catSelect');
        var affSelect = document.getElementById('affSelect');
        var btnReset = document.getElementById('btnReset');
        var btnAllProv = document.getElementById('btnAllProv');
        var matchCount = document.getElementById('matchCount');
        var filterBar = document.getElementById('filterBar');
        var panelFunds = document.getElementById('panelFunds');
        var panelUnits = document.getElementById('panelUnits');
        var pagerFunds = document.getElementById('pagerFunds');
        var pagerUnits = document.getElementById('pagerUnits');

        function populateDistricts() {
          var set = {};
          if (CP_DATA) {
            var src = state.tab === 'units' ? jsonUnits : jsonFunds;
            for (var i = 0; i < src.length; i++) {
              if (!state.prov || src[i].prov === state.prov) {
                if (src[i].dist) set[src[i].dist] = true;
              }
            }
          } else {
            var rows = state.tab === 'units' ? unitRows : fundRows;
            rows.forEach(function (r) {
              if (!state.prov || r.dataset.prov === state.prov) {
                if (r.dataset.dist) set[r.dataset.dist] = true;
              }
            });
          }
          var opts = Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'th'); });
          var cur = state.dist;
          distSelect.innerHTML = '<option value="">ทุกอำเภอ</option>' + opts.map(function (d) {
            var escD = d.replace(/"/g, '&quot;');
            return '<option value="' + escD + '"' + (d === cur ? ' selected' : '') + '>' + d + '</option>';
          }).join('');
        }

        function renderPager(el, total, page, totalPages) {
          if (total <= PAGE) { el.innerHTML = '<span>แสดง ' + total.toLocaleString() + ' รายการ</span>'; return; }
          var s = (page - 1) * PAGE + 1;
          var e = Math.min(page * PAGE, total);
          el.innerHTML = '<span class="mono">แสดง ' + s + '–' + e + ' จาก ' + total.toLocaleString() + ' รายการ</span>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
            '<button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-pg="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>ก่อนหน้า</button>' +
            '<span class="mono">' + page + ' / ' + totalPages + '</span>' +
            '<button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-pg="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + '>ถัดไป</button></div>';
          Array.prototype.forEach.call(el.querySelectorAll('[data-pg]'), function (b) {
            b.addEventListener('click', function () {
              var next = parseInt(b.getAttribute('data-pg'), 10);
              if (next >= 1 && next <= totalPages) { state.page = next; render(); }
            });
          });
        }

        function sortFundsList(list, isJson) {
          var key = state.sortKey || 'endDate';
          var mul = state.sortDir === 'desc' ? -1 : 1;
          var get = function (item, k) { return isJson ? item[k] : (item.dataset[k] || ''); };
          return list.slice().sort(function (a, b) {
            if (key === 'fundCode') {
              return String(get(a, 'fc')).localeCompare(String(get(b, 'fc'))) * mul;
            }
            if (key === 'cp69') {
              var d69 = Number(get(a, 'a69') || 0) - Number(get(b, 'a69') || 0);
              if (d69 !== 0) return d69 * mul;
            } else if (key === 'cp70') {
              var d70 = Number(get(a, 'a70') || 0) - Number(get(b, 'a70') || 0);
              if (d70 !== 0) return d70 * mul;
            } else if (key === 'cpTotal') {
              var dt = Number(get(a, 'at') || 0) - Number(get(b, 'at') || 0);
              if (dt !== 0) return dt * mul;
            } else {
              var ae = String(get(a, 'ee') || '');
              var be = String(get(b, 'ee') || '');
              if (ae && be && ae !== be) return ae.localeCompare(be) * mul;
              if (ae && !be) return -1;
              if (!ae && be) return 1;
            }
            var pv = String(get(a, 'prov')).localeCompare(String(get(b, 'prov')), 'th');
            if (pv !== 0) return pv;
            var di = String(get(a, 'dist')).localeCompare(String(get(b, 'dist')), 'th');
            if (di !== 0) return di;
            return String(get(a, 'fc')).localeCompare(String(get(b, 'fc')));
          });
        }

        function getFiltered(isUnits) {
          var q = state.q.trim().toLowerCase();
          var matched = [];
          if (CP_DATA) {
            var src = isUnits ? jsonUnits : jsonFunds;
            for (var i = 0; i < src.length; i++) {
              var it = src[i];
              if (state.prov && it.prov !== state.prov) continue;
              if (state.dist && it.dist !== state.dist) continue;
              if (state.cat && it.cat !== state.cat) continue;
              if (state.expg && it.expg !== state.expg) continue;
              if (isUnits && state.aff && it.aff !== state.aff) continue;
              if (q && it.hay.indexOf(q) === -1) continue;
              matched.push(it);
            }
            if (!isUnits) matched = sortFundsList(matched, true);
            return matched;
          }
          var rows = isUnits ? unitRows : fundRows;
          var texts = isUnits ? unitTexts : fundTexts;
          for (var j = 0; j < rows.length; j++) {
            var r = rows[j];
            if (state.prov && r.dataset.prov !== state.prov) continue;
            if (state.dist && r.dataset.dist !== state.dist) continue;
            if (state.cat && r.dataset.cat !== state.cat) continue;
            if (state.expg && r.dataset.expg !== state.expg) continue;
            if (isUnits && state.aff && r.dataset.aff !== state.aff) continue;
            if (q && texts[j].indexOf(q) === -1) continue;
            matched.push(r);
          }
          if (!isUnits) matched = sortFundsList(matched, false);
          return matched;
        }

        function updateFundSortHeaders() {
          Array.prototype.forEach.call(document.querySelectorAll('[data-fsort-ind]'), function (ind) {
            var k = ind.getAttribute('data-fsort-ind');
            var th = ind.closest('th');
            if (k === state.sortKey) {
              ind.textContent = state.sortDir === 'asc' ? '▲' : '▼';
              ind.classList.add('on');
              if (th) th.setAttribute('aria-sort', state.sortDir === 'asc' ? 'ascending' : 'descending');
            } else {
              ind.textContent = '↕';
              ind.classList.remove('on');
              if (th) th.setAttribute('aria-sort', 'none');
            }
          });
        }

        function renderJsonRows(isUnits, slice) {
          var ht = CP_DATA.ht === 1;
          var hm = CP_DATA.hm === 1;
          if (!isUnits) {
            if (slice.length === 0) {
              fundsTbody.innerHTML = '<tr><td colspan="' + ((ht ? 8 : 6) + (hm ? 1 : 0)) + '" style="text-align:center;padding:28px" class="muted">ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา</td></tr>';
              return;
            }
            fundsTbody.innerHTML = slice.map(function (f) {
              var tail = '';
              if (ht) {
                var eeTitle = 'ไม่มีข้อตกลงปี 2569–2570 ที่ยังไม่สิ้นสุด';
                var eeCls = 'muted';
                if (f.ee) {
                  var d = diffDaysIso(f.ee, TODAY_ISO);
                  eeCls = (f.expg === 'lt30' ? 'st-rose' : (f.expg === 'lt90' ? 'st-amber' : 'st-emerald')) + ' fw';
                  eeTitle = d < 0
                    ? 'เลยกำหนดแล้ว ' + Math.abs(d).toLocaleString() + ' วัน (' + f.ee + ')'
                    : (d === 0 ? 'สิ้นสุดวันนี้ (' + f.ee + ')' : 'เหลือ ' + d.toLocaleString() + ' วัน (' + f.ee + ')');
                }
                tail = '<td class="num mono">' + (f.a69 > 0 ? f.a69.toLocaleString() : '-') + '</td>' +
                  '<td class="num mono st-sky">' + (f.a70 > 0 ? f.a70.toLocaleString() : '-') + '</td>' +
                  '<td class="num mono fw">' + (f.at > 0 ? f.at.toLocaleString() : '-') + '</td>' +
                  '<td class="small mono nowrap ' + eeCls + '" title="' + escHtmlBase(eeTitle) + '">' + escHtmlBase(fmtThBe(f.ee)) + '</td>';
              } else {
                tail = '<td class="small">' + escHtmlBase(f.cp69 || '-') + '</td><td class="small">' + escHtmlBase(f.cp70 || '-') + '</td>';
              }
              var codeCell = hm ? '<button type="button" class="link-btn mono fw" data-open-fund="' + escHtmlBase(f.fc) + '">' + escHtmlBase(f.fc) + '</button>' : escHtmlBase(f.fc);
              var actCell = hm ? '<td class="num no-print"><button type="button" class="btn-detail" data-open-fund="' + escHtmlBase(f.fc) + '">รายละเอียด</button></td>' : '';
              return '<tr data-fc="' + escHtmlBase(f.fc) + '"' + (hm ? ' class="fund-click-row"' : '') + '>' +
                '<td class="mono fw">' + codeCell + '</td>' +
                '<td>' + escHtmlBase(f.fn) + '</td>' +
                '<td class="nowrap">' + escHtmlBase(f.prov + ' · ' + f.dist) + '</td>' +
                '<td class="' + catCls(f.cat) + ' fw">' + escHtmlBase(shortCatLabel(f.cat, f.st)) + '</td>' +
                tail + actCell + '</tr>';
            }).join('');
          } else {
            if (slice.length === 0) {
              unitsTbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:28px" class="muted">ไม่พบหน่วยจัดบริการที่ตรงกับเงื่อนไขการค้นหา</td></tr>';
              return;
            }
            unitsTbody.innerHTML = slice.map(function (u) {
              var fcCell = hm ? '<button type="button" class="link-btn mono" data-open-fund="' + escHtmlBase(u.fc) + '">' + escHtmlBase(u.fc) + '</button>' : escHtmlBase(u.fc);
              return '<tr>' +
                '<td class="mono fw"><a class="unit-link" href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=' + encodeURIComponent(u.uc) + '" target="_blank" rel="noopener noreferrer" title="ดูข้อมูลหน่วยบริการ ' + escHtmlBase(u.uc) + ' ที่ระบบทะเบียนหน่วยบริการ สปสช.">' + escHtmlBase(u.uc) + '</a></td>' +
                '<td>' + escHtmlBase(u.un) + '</td>' +
                '<td class="small nowrap">' + escHtmlBase(u.aff) + '</td>' +
                '<td class="mono">' + fcCell + '</td>' +
                '<td>' + escHtmlBase(u.fn || '-') + '</td>' +
                '<td class="nowrap">' + escHtmlBase(u.prov + ' · ' + u.dist) + '</td>' +
                '<td class="' + catCls(u.cat) + ' fw">' + escHtmlBase(shortCatLabel(u.cat, u.st)) + '</td></tr>';
            }).join('');
          }
        }

        function render() {
          Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (t) {
            t.classList.toggle('active', t.getAttribute('data-tab') === state.tab);
          });
          Array.prototype.forEach.call(document.querySelectorAll('button.expg-btn[data-expg]'), function (b) {
            var val = b.getAttribute('data-expg');
            if (val === '') b.classList.toggle('active-all', state.expg === '');
            else b.classList.toggle('active', state.expg === val);
          });
          Array.prototype.forEach.call(document.querySelectorAll('.prov-btn'), function (b) {
            b.classList.toggle('active', state.prov && b.getAttribute('data-prov') === state.prov);
          });
          Array.prototype.forEach.call(document.querySelectorAll('.st-row'), function (r) {
            r.classList.toggle('active', state.cat && r.getAttribute('data-cat') === state.cat);
          });
          btnAllProv.style.display = state.prov ? 'inline-flex' : 'none';
          affSelect.style.display = state.tab === 'units' ? '' : 'none';
          filterBar.style.display = 'grid';
          panelFunds.style.display = state.tab === 'funds' ? 'block' : 'none';
          panelUnits.style.display = state.tab === 'units' ? 'block' : 'none';
          updateFundSortHeaders();

          var isUnits = state.tab === 'units';
          var matched = getFiltered(isUnits);
          var totalPages = Math.max(1, Math.ceil(matched.length / PAGE));
          if (state.page > totalPages) state.page = totalPages;
          var start = (state.page - 1) * PAGE;
          var end = start + PAGE;
          var slice = matched.slice(start, end);
          if (CP_DATA) {
            renderJsonRows(isUnits, slice);
          } else {
            var allRows = isUnits ? unitRows : fundRows;
            var visible = new Set(slice);
            for (var i = 0; i < allRows.length; i++) {
              allRows[i].style.display = visible.has(allRows[i]) ? '' : 'none';
            }
            if (!isUnits && fundsTbody) {
              var frag = document.createDocumentFragment();
              for (var k = 0; k < slice.length; k++) frag.appendChild(slice[k]);
              fundsTbody.appendChild(frag);
            }
          }
          matchCount.textContent = 'พบ ' + matched.length.toLocaleString() + ' รายการ';
          renderPager(isUnits ? pagerUnits : pagerFunds, matched.length, state.page, totalPages);
        }

        Array.prototype.forEach.call(document.querySelectorAll('[data-fsort]'), function (btn) {
          btn.addEventListener('click', function () {
            var k = btn.getAttribute('data-fsort');
            if (state.sortKey === k) {
              state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
              state.sortKey = k;
              state.sortDir = (k === 'endDate' || k === 'fundCode') ? 'asc' : 'desc';
            }
            state.page = 1;
            render();
          });
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (t) {
          t.addEventListener('click', function () { state.tab = t.getAttribute('data-tab'); state.page = 1; populateDistricts(); render(); });
        });
        Array.prototype.forEach.call(document.querySelectorAll('.prov-btn'), function (b) {
          b.addEventListener('click', function () {
            var p = b.getAttribute('data-prov');
            state.prov = state.prov === p ? '' : p;
            state.dist = '';
            provSelect.value = state.prov;
            state.page = 1;
            populateDistricts();
            render();
            renderMap();
          });
        });
        Array.prototype.forEach.call(document.querySelectorAll('.st-row'), function (r) {
          r.addEventListener('click', function () {
            var c = r.getAttribute('data-cat');
            state.cat = state.cat === c ? '' : c;
            catSelect.value = state.cat;
            state.page = 1;
            render();
          });
        });
        btnAllProv.addEventListener('click', function () { state.prov = ''; state.dist = ''; provSelect.value = ''; state.page = 1; populateDistricts(); render(); renderMap(); });
        qInput.addEventListener('input', function () { state.q = qInput.value; state.page = 1; render(); });
        provSelect.addEventListener('change', function () { state.prov = provSelect.value; state.dist = ''; state.page = 1; populateDistricts(); render(); renderMap(); });
        distSelect.addEventListener('change', function () { state.dist = distSelect.value; state.page = 1; render(); renderMap(); });
        catSelect.addEventListener('change', function () { state.cat = catSelect.value; state.page = 1; render(); });
        affSelect.addEventListener('change', function () { state.aff = affSelect.value; state.page = 1; render(); });
        Array.prototype.forEach.call(document.querySelectorAll('button.expg-btn[data-expg]'), function (b) {
          b.addEventListener('click', function () {
            var val = b.getAttribute('data-expg');
            state.expg = val && state.expg === val ? '' : val;
            state.page = 1;
            render();
          });
        });
        btnReset.addEventListener('click', function () {
          state.q = ''; state.prov = ''; state.dist = ''; state.cat = ''; state.expg = ''; state.aff = ''; state.page = 1;
          qInput.value = ''; provSelect.value = ''; catSelect.value = ''; affSelect.value = '';
          populateDistricts(); render(); renderMap();
        });
        document.getElementById('btnExportCsv').addEventListener('click', function () {
          var isUnits = state.tab === 'units';
          var matched = getFiltered(isUnits);
          var headers = isUnits
            ? ['รหัสหน่วยจัดบริการ', 'ชื่อหน่วยบริการ', 'สังกัด', 'รหัสกองทุน', 'ชื่อกองทุน', 'พื้นที่', 'สถานะ']
            : ${hasTracking ? `['รหัสกองทุน', 'ชื่อกองทุน', 'พื้นที่', 'สถานะ', 'CP 2569 (ยังไม่สิ้นสุด)', 'CP 2570 (ยังไม่สิ้นสุด)', 'รวม CP ที่อนุมัติ', 'วันที่สิ้นสุดข้อตกลงเร็วที่สุด']` : `['รหัสกองทุน', 'ชื่อกองทุน', 'พื้นที่', 'สถานะ', 'CP ปี2569', 'CP ปี2570']`};
          var csvCell = function (v) { var s = String(v == null ? '' : v).trim(); return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s; };
          var lines = [headers.map(csvCell).join(',')];
          if (CP_DATA) {
            var ht = CP_DATA.ht === 1;
            matched.forEach(function (it) {
              var area = it.prov + ' · ' + it.dist + ' · ' + it.sub;
              if (isUnits) {
                lines.push(['="' + String(it.uc).replace(/"/g, '""') + '"', csvCell(it.un), csvCell(it.aff), csvCell(it.fc), csvCell(it.fn), csvCell(area), csvCell(shortCatLabel(it.cat, it.st))].join(','));
              } else if (ht) {
                lines.push([csvCell(it.fc), csvCell(it.fn), csvCell(area), csvCell(shortCatLabel(it.cat, it.st)), it.a69, it.a70, it.at, csvCell(fmtSlashBe(it.ee))].join(','));
              } else {
                lines.push([csvCell(it.fc), csvCell(it.fn), csvCell(area), csvCell(shortCatLabel(it.cat, it.st)), csvCell(it.cp69), csvCell(it.cp70)].join(','));
              }
            });
          } else {
            matched.forEach(function (r) {
              var cells = [];
              for (var c = 0; c < r.children.length; c++) {
                if (!isUnits && ${hasFundModal ? 'true' : 'false'} && c === r.children.length - 1) continue;
                var td = r.children[c];
                var txt = (td.getAttribute('data-csv') || td.textContent).trim();
                if (isUnits && c === 0) cells.push('="' + txt.replace(/"/g, '""') + '"');
                else cells.push(csvCell(txt));
              }
              lines.push(cells.join(','));
            });
          }
          var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = isUnits ? '${slug}-units.csv' : '${slug}-funds.csv';
          a.click();
          URL.revokeObjectURL(a.href);
        });

        var MAP_DATA = ${mapStatsJson};
        function normD(s) { return String(s || '').replace('อำเภอ', '').replace('กิ่งอำเภอ', '').replace(/\\s+/g, '').trim(); }
        function mapFillExp30(cnt, total) {
          if (total <= 0) return '#e7e5e4';
          if (cnt === 0) return '#d1fae5';
          if (cnt === 1) return '#fde68a';
          if (cnt <= 3) return '#fdba74';
          if (cnt <= 6) return '#f87171';
          return '#dc2626';
        }
        (function hydrateExp30() {
          Object.keys(MAP_DATA.provinces).forEach(function (k) { MAP_DATA.provinces[k].exp30 = 0; });
          Object.keys(MAP_DATA.districts).forEach(function (k) { MAP_DATA.districts[k].exp30 = 0; });
          var src = CP_DATA ? jsonFunds : fundRows;
          for (var i = 0; i < src.length; i++) {
            var it = src[i];
            var expg = CP_DATA ? it.expg : (it.dataset.expg || '');
            if (expg !== 'lt30') continue;
            var pv = CP_DATA ? it.prov : (it.dataset.prov || '');
            var dt = CP_DATA ? it.dist : (it.dataset.dist || '');
            if (MAP_DATA.provinces[pv]) MAP_DATA.provinces[pv].exp30++;
            var dk = pv + '::' + normD(dt);
            if (MAP_DATA.districts[dk]) MAP_DATA.districts[dk].exp30++;
          }
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov-sub'), function (el) {
            var pv = el.getAttribute('data-prov');
            var ps = MAP_DATA.provinces[pv];
            el.setAttribute('data-exp30', ps ? ('สิ้นสุด ≤30 วัน: ' + ps.exp30) : '');
          });
        })();
        var mapLevel = 'district';
        var mapMetric = 'active';
        var mapHoveredKey = null;

        var layerD = document.getElementById('mapLayerDistricts');
        var layerP = document.getElementById('mapLayerProvinces');
        var mapLegend = document.getElementById('mapLegend');
        var mapInspector = document.getElementById('mapInspector');
        var hotList = document.getElementById('hotList');
        var hotTitle = document.getElementById('hotTitle');
        var hotSub = document.getElementById('hotSub');
        var btnClearMap = document.getElementById('btnClearMap');

        function renderMapInspector() {
          var st = null;
          if (mapHoveredKey) {
            st = mapLevel === 'province' ? MAP_DATA.provinces[mapHoveredKey] : MAP_DATA.districts[mapHoveredKey];
          } else if (state.prov && state.dist) {
            st = MAP_DATA.districts[state.prov + '::' + normD(state.dist)];
          } else if (state.prov) {
            st = MAP_DATA.provinces[state.prov];
          }
          if (!st) {
            mapInspector.innerHTML = '<div class="fw" style="font-size:14px">ภาพรวมเขต 9 นครราชสีมา</div><p class="muted" style="margin:6px 0 0">ชี้เมาส์หรือคลิกบนอำเภอ/จังหวัดในแผนที่เพื่อดูรายละเอียดรายพื้นที่ และกรองตารางด้านล่างอัตโนมัติ</p>';
            return;
          }
          var heading = st.district ? 'อ.' + st.district : 'จ.' + st.province;
          var sub = st.district ? 'จังหวัด' + st.province : 'ภาพรวมระดับจังหวัด';
          mapInspector.innerHTML = '<div class="muted">' + sub + '</div><div style="font-size:18px;font-weight:700;margin-top:2px">' + heading + '</div>' +
            '<dl class="map-dl"><div><dt>กองทุนทั้งหมด</dt><dd class="mono">' + st.totalFunds.toLocaleString() + '</dd></div>' +
            '<div><dt>หน่วยจัดบริการ</dt><dd class="mono">' + st.totalUnits.toLocaleString() + '</dd></div>' +
            '<div><dt class="st-emerald">อนุมัติปี 69–70</dt><dd class="mono st-emerald">' + st.activeFunds + ' (' + st.activeRatePct.toFixed(1) + '%)</dd></div>' +
            '<div><dt class="st-amber">สิ้นสุดใน 30 วัน</dt><dd class="mono st-amber">' + (st.exp30 || 0).toLocaleString() + '</dd></div>' +
            '<div style="grid-column:1 / -1;border-top:1px solid #e7e5e4;padding-top:8px"><dt class="st-rose">ขาดการดำเนินการรวม</dt><dd class="mono st-rose">' + st.inactiveTotal + ' <span class="muted" style="font-weight:400">(ต่อเนื่อง ' + st.inactiveContinuous + ' · 68–70: ' + st.inactive2568_2570 + ')</span></dd></div>' +
            (MAP_DATA.hasSurvey && st.surveyDependents > 0
              ? '<div style="grid-column:1 / -1;border-top:1px solid #bae6fd;padding-top:8px"><dt class="st-sky fw">ความครอบคลุม Care Plan</dt><dd class="mono st-sky">' + st.coveragePct.toFixed(1) + '% <span class="muted" style="font-weight:400">(ได้รับ ' + st.surveyCp.toLocaleString() + ' / ' + st.surveyDependents.toLocaleString() + ' · ขาด <strong class="st-rose">' + st.surveyGap.toLocaleString() + '</strong>)</span></dd></div>'
              : '') +
            '</dl>';
        }

        function renderMap() {
          Array.prototype.forEach.call(document.querySelectorAll('[data-map-level]'), function (b) {
            b.classList.toggle('active-blue', b.getAttribute('data-map-level') === mapLevel);
          });
          Array.prototype.forEach.call(document.querySelectorAll('[data-map-metric]'), function (b) {
            var m = b.getAttribute('data-map-metric');
            var isAct = m === mapMetric;
            b.classList.toggle('active-emerald', isAct && mapMetric === 'active');
            b.classList.toggle('active-rose', isAct && mapMetric === 'inactive');
            b.classList.toggle('active-amber', isAct && mapMetric === 'expiring_30');
            b.classList.toggle('active-sky', isAct && mapMetric === 'coverage');
          });
          layerD.style.display = mapLevel === 'district' ? '' : 'none';
          layerP.style.display = mapLevel === 'province' ? '' : 'none';
          btnClearMap.style.display = (state.prov || state.dist) ? 'inline-flex' : 'none';

          Array.prototype.forEach.call(document.querySelectorAll('.map-dist'), function (el) {
            var key = el.getAttribute('data-key');
            var dst = MAP_DATA.districts[key];
            var fill = mapMetric === 'active'
              ? el.getAttribute('data-fa')
              : (mapMetric === 'coverage'
                ? el.getAttribute('data-fc')
                : (mapMetric === 'expiring_30'
                  ? mapFillExp30(dst ? (dst.exp30 || 0) : 0, dst ? dst.totalFunds : 0)
                  : el.getAttribute('data-fi')));
            el.setAttribute('fill', fill);
            var isSel = state.prov === el.getAttribute('data-prov') && normD(state.dist) === normD(el.getAttribute('data-dist'));
            el.classList.toggle('selected', isSel);
            el.classList.toggle('dimmed', Boolean(state.prov) && state.prov !== el.getAttribute('data-prov'));
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov'), function (el) {
            var key = el.getAttribute('data-key');
            var pst = MAP_DATA.provinces[key];
            var fill = mapMetric === 'active'
              ? el.getAttribute('data-fa')
              : (mapMetric === 'coverage'
                ? el.getAttribute('data-fc')
                : (mapMetric === 'expiring_30'
                  ? mapFillExp30(pst ? (pst.exp30 || 0) : 0, pst ? pst.totalFunds : 0)
                  : el.getAttribute('data-fi')));
            el.setAttribute('fill', fill);
            el.classList.toggle('selected', state.prov === el.getAttribute('data-prov') && !state.dist);
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov-outline'), function (el) {
            var match = state.prov && state.prov === el.getAttribute('data-prov');
            el.setAttribute('stroke', match ? '#1d4ed8' : '#1c1917');
            el.setAttribute('stroke-width', match ? '2.2' : '1.3');
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov-sub'), function (el) {
            el.style.display = mapLevel === 'province' ? '' : 'none';
            el.textContent = mapMetric === 'active'
              ? el.getAttribute('data-active')
              : (mapMetric === 'coverage'
                ? el.getAttribute('data-cov')
                : (mapMetric === 'expiring_30' ? el.getAttribute('data-exp30') : el.getAttribute('data-inact')));
          });

          var legend = mapMetric === 'active'
            ? { label: 'ร้อยละกองทุนอนุมัติปี 2569–2570:', items: [['#f87171','< 40%'],['#fcd34d','40–59%'],['#6ee7b7','60–74%'],['#10b981','75–89%'],['#047857','90–100%']] }
            : (mapMetric === 'coverage'
                ? { label: 'ความครอบคลุม Care Plan:', items: [['#f87171','< 50%'],['#fcd34d','50–69%'],['#7dd3fc','70–79%'],['#0ea5e9','80–89%'],['#0369a1','90–100%']] }
                : (mapMetric === 'expiring_30'
                    ? { label: 'กองทุนสิ้นสุดข้อตกลงใน 30 วัน:', items: [['#d1fae5','0 แห่ง'],['#fde68a','1'],['#fdba74','2–3'],['#f87171','4–6'],['#dc2626','7+']] }
                    : { label: 'จำนวนกองทุนขาดดำเนินการ:', items: [['#a7f3d0','0 แห่ง'],['#fde68a','1–2'],['#fbbf24','3–5'],['#f97316','6–9'],['#dc2626','10+']] }));
          mapLegend.innerHTML = '<strong>' + legend.label + '</strong><span style="display:flex;flex-wrap:wrap;gap:10px">' + legend.items.map(function (it) {
            return '<span><span class="swatch" style="background:' + it[0] + ';border:1px solid rgba(0,0,0,0.1)"></span>' + it[1] + '</span>';
          }).join('') + '</span>';

          hotTitle.textContent = state.prov ? '10 อำเภอควรติดตาม (จ.' + state.prov + ')' : '10 อำเภอควรติดตามให้เกิดการดูแลต่อเนื่อง';
          hotSub.textContent = mapMetric === 'inactive'
            ? 'เรียงตามจำนวนกองทุนขาดดำเนินการมากที่สุด'
            : (mapMetric === 'coverage'
              ? 'เรียงตามความครอบคลุม Care Plan ต่ำที่สุด'
              : (mapMetric === 'expiring_30' ? 'เรียงตามกองทุนที่จะสิ้นสุดข้อตกลงใน 30 วันมากที่สุด' : 'เรียงตามร้อยละการอนุมัติต่ำที่สุด'));
          var dList = Object.keys(MAP_DATA.districts).map(function (k) { return { key: k, v: MAP_DATA.districts[k] }; })
            .filter(function (x) { return !state.prov || x.v.province === state.prov; });
          dList.sort(function (a, b) {
            if (mapMetric === 'inactive') return (b.v.inactiveTotal - a.v.inactiveTotal) || (a.v.activeRatePct - b.v.activeRatePct);
            if (mapMetric === 'expiring_30') return ((b.v.exp30 || 0) - (a.v.exp30 || 0)) || (a.v.activeRatePct - b.v.activeRatePct);
            if (mapMetric === 'coverage') return (a.v.coveragePct - b.v.coveragePct) || (b.v.surveyGap - a.v.surveyGap);
            return (a.v.activeRatePct - b.v.activeRatePct) || (b.v.inactiveTotal - a.v.inactiveTotal);
          });
          hotList.innerHTML = dList.slice(0, 10).map(function (x) {
            var sel = state.prov === x.v.province && normD(state.dist) === normD(x.v.district);
            var metricHtml = mapMetric === 'coverage'
              ? '<span class="st-sky fw">' + x.v.coveragePct.toFixed(1) + '%</span> · <span class="st-rose">ขาด ' + x.v.surveyGap.toLocaleString() + '</span>'
              : (mapMetric === 'expiring_30'
                ? '<span class="st-amber fw">' + (x.v.exp30 || 0) + ' กองทุน</span>'
                : '<span class="st-rose fw">ขาด ' + x.v.inactiveTotal + '</span> / ' + x.v.activeRatePct.toFixed(0) + '%');
            return '<li><button type="button" class="hot-btn' + (sel ? ' selected' : '') + '" data-hp="' + x.v.province + '" data-hd="' + x.v.district + '"><span><strong>อ.' + x.v.district + '</strong> <span class="muted">' + x.v.province + '</span></span><span class="mono" style="font-size:12px">' + metricHtml + '</span></button></li>';
          }).join('');
          Array.prototype.forEach.call(hotList.querySelectorAll('.hot-btn'), function (b) {
            b.addEventListener('click', function () {
              var hp = b.getAttribute('data-hp'), hd = b.getAttribute('data-hd');
              if (state.prov === hp && state.dist === hd) { state.dist = ''; } else { state.prov = hp; state.dist = hd; }
              provSelect.value = state.prov; populateDistricts(); distSelect.value = state.dist; state.page = 1; render(); renderMap();
            });
          });
          renderMapInspector();
        }

        Array.prototype.forEach.call(document.querySelectorAll('[data-map-level]'), function (b) {
          b.addEventListener('click', function () { mapLevel = b.getAttribute('data-map-level'); mapHoveredKey = null; renderMap(); });
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-map-metric]'), function (b) {
          b.addEventListener('click', function () { mapMetric = b.getAttribute('data-map-metric'); renderMap(); });
        });
        Array.prototype.forEach.call(document.querySelectorAll('.map-dist'), function (el) {
          el.addEventListener('mouseenter', function () { mapHoveredKey = el.getAttribute('data-key'); renderMapInspector(); });
          el.addEventListener('click', function () {
            var p = el.getAttribute('data-prov'), d = el.getAttribute('data-dist');
            if (state.prov === p && normD(state.dist) === normD(d)) { state.dist = ''; } else { state.prov = p; state.dist = d; }
            provSelect.value = state.prov; populateDistricts(); distSelect.value = state.dist; state.page = 1; render(); renderMap();
          });
        });
        Array.prototype.forEach.call(document.querySelectorAll('.map-prov'), function (el) {
          el.addEventListener('mouseenter', function () { mapHoveredKey = el.getAttribute('data-key'); renderMapInspector(); });
          el.addEventListener('click', function () {
            var p = el.getAttribute('data-prov');
            state.prov = state.prov === p ? '' : p; state.dist = '';
            provSelect.value = state.prov; populateDistricts(); distSelect.value = ''; state.page = 1; render(); renderMap();
          });
        });
        document.getElementById('r9Map').addEventListener('mouseleave', function () { mapHoveredKey = null; renderMapInspector(); });
        btnClearMap.addEventListener('click', function () { state.prov = ''; state.dist = ''; provSelect.value = ''; populateDistricts(); distSelect.value = ''; state.page = 1; render(); renderMap(); });

        populateDistricts();
        render();
        renderMap();
        ${
          hasFundModal
            ? `
        var DETAILS_URL = ${JSON.stringify(detailsUrl)};
        var WL_BASE = ${JSON.stringify(watchlistBaseHref)};
        var AS_OF_TH = ${JSON.stringify(ds.asOf)};
        var REF_ISO = ${JSON.stringify(refIso)};
        var TH_MONTHS = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
        var fundDetailsCache = null;
        var currentModalFund = null;
        var currentModalYear = 'all';
        var fmEl = document.getElementById('fundModal');
        var fmCode = document.getElementById('fmCode');
        var fmBadge = document.getElementById('fmBadge');
        var fmTitle = document.getElementById('fmTitle');
        var fmSub = document.getElementById('fmSub');
        var fmBody = document.getElementById('fmBody');
        var fmWl = document.getElementById('fmWl');
        var fmCsv = document.getElementById('fmCsv');
        var fundMetaMap = {};
        if (CP_DATA) {
          jsonFunds.forEach(function (f) {
            fundMetaMap[f.fc] = {
              fundCode: f.fc,
              fundName: f.fn,
              province: f.prov,
              district: f.dist,
              subdistrict: f.sub,
              cat: f.cat,
              status: f.st,
              a69: f.a69,
              a70: f.a70,
              at: f.at,
              ee: f.ee
            };
          });
        } else {
          fundRows.forEach(function (tr) {
            fundMetaMap[tr.dataset.fc] = {
              fundCode: tr.dataset.fc,
              fundName: tr.dataset.fn,
              province: tr.dataset.prov,
              district: tr.dataset.dist,
              subdistrict: tr.dataset.sub,
              cat: tr.dataset.cat,
              status: tr.dataset.st,
              a69: Number(tr.dataset.a69 || 0),
              a70: Number(tr.dataset.a70 || 0),
              at: Number(tr.dataset.at || 0),
              ee: tr.dataset.ee || ''
            };
          });
        }
        function fmtThDate(iso) {
          if (!iso) return '-';
          var p = iso.split('-');
          if (p.length !== 3) return iso;
          var m = parseInt(p[1], 10);
          return parseInt(p[2], 10) + ' ' + (TH_MONTHS[m - 1] || p[1]) + ' ' + (parseInt(p[0], 10) + 543);
        }
        function fmtSlashDate(iso) {
          if (!iso) return '';
          var p = iso.split('-');
          if (p.length !== 3) return iso;
          return p[2] + '/' + p[1] + '/' + (parseInt(p[0], 10) + 543);
        }
        function escHtml(s) {
          return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        }
        function catBadge(cat, st) {
          if (cat === 'approved_2570') return { l: 'อนุมัติ CP ปี 2570', c: 'pill pill-sky' };
          if (cat === 'approved_2569') return { l: 'อนุมัติ CP ปี 2569', c: 'pill pill-em' };
          if (cat === 'ending_2569') {
            var s = String(st || '');
            if (s.indexOf('ปี 2569') !== -1 && s.indexOf('ปี 2568') === -1) return { l: 'อนุมัติ CP ปี 2569 (สิ้นสุด ธ.ค. 69)', c: 'pill pill-amb' };
            if (s.indexOf('ปี 2568') !== -1 && s.indexOf('ธ.ค.') !== -1) return { l: 'อนุมัติ CP ปี 2568 (สิ้นสุด ธ.ค. 69)', c: 'pill pill-amb' };
            return { l: 'จะสิ้นสุดข้อตกลง ธ.ค. 2569', c: 'pill pill-amb' };
          }
          if (cat === 'inactive_continuous') return { l: 'ขาดดำเนินการต่อเนื่อง', c: 'pill pill-amb' };
          if (cat === 'inactive_2568_2570') return { l: 'ขาดดำเนินการ 2568–2570', c: 'pill pill-rose' };
          return { l: 'อื่น ๆ', c: 'pill' };
        }
        function renderModalBody() {
          if (!currentModalFund || !fundDetailsCache) return;
          var f = currentModalFund;
          var cutoff = fundDetailsCache.c || '2026-12-27';
          var recs = (fundDetailsCache.f && fundDetailsCache.f[f.fundCode]) || [];
          var uMap = fundDetailsCache.u || {};
          var totalCases = 0, waitCases = 0, hasAnom = false;
          var unitSet = {}, yrMap = {};
          recs.forEach(function (r) {
            var y = r[0], uc = r[1], ed = r[3], st = r[4], cnt = r[5], anom = r[6] === 1;
            totalCases += cnt;
            unitSet[uc] = true;
            if (st === 'WAIT') waitCases += cnt;
            if (anom) hasAnom = true;
            if (!yrMap[y]) yrMap[y] = { y: y, ag: 0, ap: 0, wt: 0, act: 0, tot: 0, units: {} };
            yrMap[y].tot += cnt;
            yrMap[y].units[uc] = true;
            if (st === 'AGREEMENT') yrMap[y].ag += cnt;
            else if (st === 'APPROVE') yrMap[y].ap += cnt;
            else if (st === 'WAIT') yrMap[y].wt += cnt;
            if (st !== 'WAIT' && !anom && ed >= cutoff) yrMap[y].act += cnt;
          });
          var yrs = Object.keys(yrMap).map(Number).sort(function (a, b) { return b - a; });
          var yrRange = yrs.length === 0 ? '-' : (yrs.length === 1 ? 'ปี ' + (yrs[0] + 543) : 'ปี ' + (yrs[yrs.length - 1] + 543) + '–' + (yrs[0] + 543) + ' (' + yrs.length + ' ปี)');
          var eeCls = !f.ee ? 'muted' : (function (d) { return d < 30 ? 'st-rose' : (d < 90 ? 'st-amber' : 'st-emerald'); })(diffDaysIso(f.ee, TODAY_ISO));
          fmCsv.style.display = recs.length > 0 ? 'inline-flex' : 'none';
          var html = '<div class="modal-kpi">' +
            '<div class="mkpi"><div class="muted">รวม Care Plan ทุกปี</div><div class="mkpi-val mono">' + totalCases.toLocaleString() + '</div><div class="muted">' + escHtml(yrRange) + '</div></div>' +
            '<div class="mkpi"><div class="muted">หน่วยจัดบริการ</div><div class="mkpi-val mono">' + Object.keys(unitSet).length.toLocaleString() + '</div><div class="muted">' + recs.length.toLocaleString() + ' รายการข้อตกลง</div></div>' +
            '<div class="mkpi em"><div class="muted st-emerald fw">CP อนุมัติ (2569–2570)</div><div class="mkpi-val mono">' + f.at.toLocaleString() + '</div><div class="muted">2569: ' + f.a69.toLocaleString() + ' · 2570: ' + f.a70.toLocaleString() + '</div></div>' +
            '<div class="mkpi"><div class="muted">สิ้นสุดข้อตกลงเร็วที่สุด</div><div class="mkpi-val mono ' + eeCls + '" style="font-size:17px;margin-top:6px">' + escHtml(fmtThDate(f.ee)) + '</div><div class="muted">' + (f.ee ? 'เฉพาะข้อตกลงปี 2569–2570' : 'ไม่มีข้อตกลงที่ยังไม่สิ้นสุด') + '</div></div>' +
            '</div>';
          if (typeof SURVEY_FUND_MAP !== 'undefined' && SURVEY_FUND_MAP[f.fundCode]) {
            var sSum = SURVEY_FUND_MAP[f.fundCode];
            var sRows = SURVEY_ROWS_BY_FUND[f.fundCode] || [];
            var sGap = sSum[7] - sSum[6];
            var sCov = sSum[7] > 0 ? ((sSum[6] / sSum[7]) * 100).toFixed(1) : '0.0';
            html += '<div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:12px 14px;display:grid;gap:8px">' +
              '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12px"><strong style="color:#0c4a6e">ผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ (ณ ' + escHtml(SURVEY_DATA.asOf) + ')</strong><strong class="mono" style="color:#075985">ครอบคลุม ' + sCov + '%</strong></div>' +
              '<div class="modal-kpi modal-kpi-3">' +
                '<div class="mkpi" style="background:#fff;border-color:#e0f2fe"><div class="muted">ทั้งหมด</div><div class="mono fw" style="font-size:15px">' + sSum[7].toLocaleString() + '</div></div>' +
                '<div class="mkpi" style="background:#fff;border-color:#e0f2fe"><div class="muted">ได้รับบริการตาม CP</div><div class="mono fw st-emerald" style="font-size:15px">' + sSum[6].toLocaleString() + '</div></div>' +
                '<div class="mkpi" style="background:#fff;border-color:#e0f2fe"><div class="muted">ยังไม่ได้จัดทำ CP</div><div class="mono fw ' + (sGap > 0 ? 'st-rose' : 'muted') + '" style="font-size:15px">' + sGap.toLocaleString() + '</div></div>' +
              '</div>';
            if (sRows.length > 0) {
              html += '<div class="table-wrap" style="background:#fff;border:1px solid #e0f2fe;border-radius:8px"><table><thead><tr><th>หน่วยสำรวจ</th><th class="num">ทั้งหมด</th><th class="num">ได้รับบริการตาม CP</th><th class="num">ยังไม่ได้จัดทำ CP</th><th class="num">%</th></tr></thead><tbody>' +
                sRows.map(function (sr) {
                  var rg = sr[8] - sr[7];
                  var rc = sr[8] > 0 ? ((sr[7] / sr[8]) * 100).toFixed(1) : '0.0';
                  return '<tr><td><a class="unit-link mono" href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=' + encodeURIComponent(sr[3]) + '" target="_blank" rel="noopener noreferrer" title="ดูข้อมูลหน่วยบริการ ' + escHtml(sr[3]) + ' ที่ระบบทะเบียนหน่วยบริการ สปสช.">' + escHtml(sr[3]) + '</a> ' + escHtml(sr[4] === 1 ? sr[5] : 'ยังไม่พบชื่อในฐานข้อมูลหน่วยบริการ') + '</td><td class="num mono fw">' + sr[8].toLocaleString() + '</td><td class="num mono st-emerald">' + sr[7].toLocaleString() + '</td><td class="num mono ' + (rg > 0 ? 'st-rose fw' : 'muted') + '">' + (rg > 0 ? rg.toLocaleString() : '-') + '</td><td class="num mono">' + rc + '%</td></tr>';
                }).join('') + '</tbody></table></div>';
            }
            html += '</div>';
          }
          if (recs.length === 0) {
            html += '<div style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:28px;text-align:center"><strong>ไม่พบข้อมูลการจัดทำ Care Plan ในไฟล์ข้อมูลดิบ (ปี 2566–2570)</strong><p class="muted" style="margin:6px 0 0">กองทุนนี้อยู่ในฐานข้อมูลเดิม (' + escHtml(f.status) + ')</p></div>';
            fmBody.innerHTML = html;
            return;
          }
          if (waitCases > 0) html += '<div class="alert-box">มี Care Plan สถานะ WAIT (รอพิจารณา) รวม ' + waitCases.toLocaleString() + ' ราย — ไม่ถูกนำมานับรวมในยอด CP ที่อนุมัติแล้ว</div>';
          if (hasAnom) html += '<div class="alert-box">พบรายการที่วันที่สิ้นสุดก่อนวันที่เริ่มต้นในไฟล์ดิบ ระบบแสดงไว้เพื่อตรวจสอบและไม่นำไปคำนวณวันสิ้นสุดข้อตกลง</div>';
          html += '<div class="yr-tabs"><span class="muted fw" style="margin-right:4px">เลือกปีที่มีข้อมูล:</span>' +
            '<button type="button" class="yr-btn' + (currentModalYear === 'all' ? ' active-all' : '') + '" data-myr="all">ทุกปี (' + totalCases.toLocaleString() + ')</button>' +
            yrs.map(function (y) {
              return '<button type="button" class="yr-btn' + (currentModalYear === y ? ' active' : '') + '" data-myr="' + y + '">ปี ' + (y + 543) + ' (' + yrMap[y].tot.toLocaleString() + ')</button>';
            }).join('') + '</div>';
          if (currentModalYear === 'all') {
            html += '<div><div class="fw" style="font-size:12px;margin-bottom:6px">สรุปจำนวน Care Plan แยกรายปี (คลิกแถวเพื่อดูเฉพาะปีนั้น)</div><div class="table-wrap" style="border:1px solid #e7e5e4;border-radius:10px"><table><thead><tr><th>ปี (พ.ศ.)</th><th class="num">หน่วย</th><th class="num">AGREEMENT</th><th class="num">APPROVE</th><th class="num">WAIT</th><th class="num">ยังไม่สิ้นสุด</th><th class="num">รวม CP</th></tr></thead><tbody>' +
              yrs.map(function (y) {
                var o = yrMap[y];
                return '<tr data-myr="' + y + '" style="cursor:pointer"><td class="fw" style="color:#1d4ed8">ปี ' + (y + 543) + '</td><td class="num mono">' + Object.keys(o.units).length + '</td><td class="num mono st-sky">' + (o.ag || '-') + '</td><td class="num mono st-emerald">' + (o.ap || '-') + '</td><td class="num mono st-amber">' + (o.wt || '-') + '</td><td class="num mono st-emerald fw">' + (o.act || '-') + '</td><td class="num mono fw">' + o.tot.toLocaleString() + '</td></tr>';
              }).join('') + '</tbody></table></div></div>';
          }
          var filtered = currentModalYear === 'all' ? recs : recs.filter(function (r) { return r[0] === currentModalYear; });
          var sumShown = filtered.reduce(function (s, r) { return s + r[5]; }, 0);
          html += '<div><div class="fw" style="font-size:12px;margin-bottom:6px">รายละเอียดข้อตกลง Care Plan ' + (currentModalYear === 'all' ? 'ทุกปีที่มีข้อมูล' : 'ปี ' + (currentModalYear + 543)) + ' (' + filtered.length.toLocaleString() + ' รายการ)</div>' +
            '<div class="table-wrap" style="border:1px solid #e7e5e4;border-radius:10px"><table><thead><tr><th>ปี</th><th>หน่วยจัดบริการ</th><th>วันเริ่มต้น</th><th>วันสิ้นสุด</th><th>สถานะข้อตกลง</th><th class="num">จำนวน CP</th><th>สถานะ Care Plan</th></tr></thead><tbody>' +
            filtered.map(function (r) {
              var u = uMap[r[1]];
              var anom = r[6] === 1;
              var ed = r[3] || '';
              var edDays = ed ? diffDaysIso(ed, TODAY_ISO) : 0;
              var edCls = anom ? 'st-amber fw' : (!ed ? 'muted' : (ed < cutoff ? 'muted' : (edDays < 30 ? 'st-rose fw' : (edDays < 90 ? 'st-amber fw' : 'st-emerald fw'))));
              var stPill = r[4] === 'APPROVE' ? '<span class="pill pill-em">APPROVE</span>' : (r[4] === 'AGREEMENT' ? '<span class="pill pill-sky">AGREEMENT</span>' : '<span class="pill pill-amb">' + escHtml(r[4]) + '</span>');
              var trk = anom ? '<span class="pill pill-amb">วันที่ผิดปกติ</span>' : (r[4] === 'WAIT' ? '<span class="pill pill-amb">รอพิจารณา</span>' : (ed >= cutoff ? (edDays < 0 ? '<span class="pill pill-rose">เลยกำหนด ' + Math.abs(edDays) + ' วัน</span>' : (edDays < 30 ? '<span class="pill pill-rose">น้อยกว่า 30 วัน (' + edDays + ' วัน)</span>' : (edDays < 90 ? '<span class="pill pill-amb">น้อยกว่า 90 วัน (' + edDays + ' วัน)</span>' : '<span class="pill pill-em">มากกว่า 90 วัน (' + edDays + ' วัน)</span>'))) : '<span class="muted">สิ้นสุดแล้ว</span>'));
              return '<tr><td class="mono fw nowrap">' + (r[0] + 543) + '</td><td><a class="unit-link mono" href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=' + encodeURIComponent(r[1]) + '" target="_blank" rel="noopener noreferrer" title="ดูข้อมูลหน่วยบริการ ' + escHtml(r[1]) + ' ที่ระบบทะเบียนหน่วยบริการ สปสช.">' + escHtml(r[1]) + '</a> ' + escHtml(u ? u[0] : 'ไม่พบชื่อในไฟล์เดิม (รหัส ' + r[1] + ')') + (u && u[1] ? '<span class="sub">' + escHtml(u[1]) + '</span>' : '') + '</td><td class="mono nowrap">' + escHtml(fmtThDate(r[2])) + '</td><td class="mono nowrap ' + edCls + '">' + escHtml(fmtThDate(ed)) + '</td><td class="nowrap">' + stPill + '</td><td class="num mono fw">' + r[5].toLocaleString() + '</td><td class="nowrap">' + trk + '</td></tr>';
            }).join('') +
            '</tbody><tfoot><tr style="background:#fafaf9"><td colspan="5" class="num fw">รวม' + (currentModalYear === 'all' ? 'ทุกปี' : 'ปี ' + (currentModalYear + 543)) + '</td><td class="num mono fw">' + sumShown.toLocaleString() + '</td><td class="muted">ราย</td></tr></tfoot></table></div></div>';
          fmBody.innerHTML = html;
          Array.prototype.forEach.call(fmBody.querySelectorAll('[data-myr]'), function (el) {
            el.addEventListener('click', function () {
              var v = el.getAttribute('data-myr');
              currentModalYear = v === 'all' ? 'all' : (currentModalYear === Number(v) ? 'all' : Number(v));
              renderModalBody();
            });
          });
        }
        function closeFundModal() {
          fmEl.classList.remove('open');
          document.body.style.overflow = '';
          currentModalFund = null;
        }
        function openFundModal(code) {
          var f = fundMetaMap[code];
          if (!f) return;
          currentModalFund = f;
          currentModalYear = 'all';
          var b = catBadge(f.cat, f.status);
          fmCode.textContent = f.fundCode;
          fmBadge.className = b.c;
          fmBadge.textContent = b.l;
          fmTitle.textContent = f.fundName;
          fmSub.textContent = 'จังหวัด' + f.province + ' · อำเภอ' + f.district + ' · ตำบล' + f.subdistrict + ' · ข้อมูล ณ ' + AS_OF_TH;
          if (fmWl) fmWl.href = WL_BASE + '?fund=' + encodeURIComponent(f.fundCode);
          fmCsv.style.display = 'none';
          fmEl.classList.add('open');
          document.body.style.overflow = 'hidden';
          if (fundDetailsCache) { renderModalBody(); return; }
          fmBody.innerHTML = '<div style="padding:36px;text-align:center" class="muted">กำลังโหลดรายละเอียด Care Plan ทุกปี...</div>';
          fetch(DETAILS_URL)
            .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
            .then(function (json) { fundDetailsCache = json; if (currentModalFund) renderModalBody(); })
            .catch(function (err) {
              fmBody.innerHTML = '<div style="padding:32px;text-align:center;color:#be123c">ไม่สามารถโหลดรายละเอียดรายกองทุนได้ (' + escHtml(err.message || err) + ')</div>';
            });
        }
        document.getElementById('fmClose').addEventListener('click', closeFundModal);
        document.getElementById('fmCloseBtn').addEventListener('click', closeFundModal);
        fmEl.addEventListener('click', function (e) { if (e.target === fmEl) closeFundModal(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && fmEl.classList.contains('open')) closeFundModal(); });
        fmCsv.addEventListener('click', function () {
          if (!currentModalFund || !fundDetailsCache) return;
          var f = currentModalFund, uMap = fundDetailsCache.u || {}, cutoff = fundDetailsCache.c || '2026-12-27';
          var recs = (fundDetailsCache.f && fundDetailsCache.f[f.fundCode]) || [];
          var q = function (v) { var s = String(v || ''); return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\\n') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s; };
          var lines = [['รหัสกองทุน','ชื่อกองทุน','จังหวัด','อำเภอ','ตำบล','ปี (พ.ศ.)','รหัสหน่วย','ชื่อหน่วยบริการ','สังกัด','วันที่เริ่มต้น','วันที่สิ้นสุด','สถานะข้อตกลง','จำนวน Care Plan','สถานะ Care Plan'].map(q).join(',')];
          recs.forEach(function (r) {
            var u = uMap[r[1]];
            var trk = r[6] === 1 ? 'วันที่สิ้นสุดก่อนวันเริ่มต้น' : (r[4] === 'WAIT' ? 'รอพิจารณา (WAIT)' : (r[3] >= cutoff ? 'ยังไม่สิ้นสุดข้อตกลง' : 'สิ้นสุดแล้ว'));
            lines.push([f.fundCode, f.fundName, f.province, f.district, f.subdistrict, r[0] + 543, '="' + r[1] + '"', u ? u[0] : 'ไม่พบชื่อในไฟล์เดิม (รหัส ' + r[1] + ')', u ? u[1] : 'ยังไม่ระบุสังกัด', fmtSlashDate(r[2]), fmtSlashDate(r[3]), r[4], r[5], trk].map(q).join(','));
          });
          var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'ltc-care-plan-' + f.fundCode + '-all-years.csv';
          a.click();
          URL.revokeObjectURL(a.href);
        });
        document.getElementById('fundsTable').addEventListener('click', function (e) {
          var tr = e.target.closest('tr[data-fc]');
          if (tr) openFundModal(tr.dataset.fc);
        });
        document.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-open-fund]');
          if (!btn || btn.closest('#fundsTable')) return;
          openFundModal(btn.getAttribute('data-open-fund'));
        });`
            : ''
        }
        var SURVEY_DATA = ${surveyPayloadJson};
        var SURVEY_FUND_MAP = {};
        var SURVEY_ROWS_BY_FUND = {};
        if (SURVEY_DATA) {
          SURVEY_DATA.funds.forEach(function (f) { SURVEY_FUND_MAP[f[3]] = f; });
          SURVEY_DATA.rows.forEach(function (r) {
            if (!SURVEY_ROWS_BY_FUND[r[2]]) SURVEY_ROWS_BY_FUND[r[2]] = [];
            SURVEY_ROWS_BY_FUND[r[2]].push(r);
          });
          (function initSurvey() {
            var svState = { mode: 'funds', q: '', prov: '', dist: '', gap: '', sort: 'gap_desc', sortDir: 'desc', page: 1 };
            var svQ = document.getElementById('svQ');
            var svProv = document.getElementById('svProv');
            var svDist = document.getElementById('svDist');
            var svGap = document.getElementById('svGap');
            var svSort = document.getElementById('svSort');
            var svReset = document.getElementById('svReset');
            var svTabFunds = document.getElementById('svTabFunds');
            var svTabUnits = document.getElementById('svTabUnits');
            var svBtnCsv = document.getElementById('svBtnCsv');
            var svBtnUnmatchedCsv = document.getElementById('svBtnUnmatchedCsv');
            var svBtnAllProv = document.getElementById('svBtnAllProv');
            var svMatchCount = document.getElementById('svMatchCount');
            var svThead = document.getElementById('svThead');
            var svTbody = document.getElementById('svTbody');
            var svPager = document.getElementById('svPager');
            if (!svTbody || !svThead) return;
            var svProvBtns = Array.prototype.slice.call(document.querySelectorAll('[data-sv-prov]'));
            svProv.innerHTML = '<option value="">ทุกจังหวัด</option>' + SURVEY_DATA.provinces.map(function (p) { return '<option value="' + escSv(p) + '">' + escSv(p) + '</option>'; }).join('');
            function escSv(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
            function getFundName(fc) {
              if (typeof fundMetaMap !== 'undefined' && fundMetaMap[fc]) return fundMetaMap[fc].fundName;
              var tr = document.querySelector('#fundsTable tr[data-fc="' + fc + '"]');
              return tr ? (tr.dataset.fn || fc) : fc;
            }
            function covClass(pct) { return pct >= 95 ? 'st-emerald' : (pct >= 85 ? 'st-orange' : 'st-rose'); }
            function svSortBtn(label, key, modeName) {
              var active = svState.sort === modeName;
              var arrow = active ? (svState.sortDir === 'asc' ? '▲' : '▼') : '↕';
              return '<th class="num" aria-sort="' + (active ? (svState.sortDir === 'asc' ? 'ascending' : 'descending') : 'none') + '"><button type="button" class="sort-th" data-svsort="' + key + '">' + label + '<span class="sort-ind' + (active ? ' on' : '') + '">' + arrow + '</span></button></th>';
            }
            function bindSvSort() {
              Array.prototype.forEach.call(svThead.querySelectorAll('[data-svsort]'), function (btn) {
                btn.addEventListener('click', function () {
                  var k = btn.getAttribute('data-svsort');
                  var modeMap = { dep: 'dep_desc', cp: 'cp_desc', gap: 'gap_desc', cov: 'cov_asc' };
                  var target = modeMap[k];
                  if (svState.sort === target) {
                    svState.sortDir = svState.sortDir === 'asc' ? 'desc' : 'asc';
                  } else {
                    svState.sort = target;
                    svState.sortDir = k === 'cov' ? 'asc' : 'desc';
                    if (svSort) svSort.value = target;
                  }
                  svState.page = 1;
                  renderSv();
                });
              });
            }
            function fillSvDist() {
              var set = {};
              SURVEY_DATA.rows.forEach(function (r) { if (!svState.prov || r[0] === svState.prov) set[r[1]] = true; });
              var opts = Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'th'); });
              svDist.innerHTML = '<option value="">ทุกอำเภอ</option>' + opts.map(function (d) { return '<option value="' + escSv(d) + '"' + (d === svState.dist ? ' selected' : '') + '>' + escSv(d) + '</option>'; }).join('');
            }
            function getFilteredSv() {
              var q = svState.q.trim().toLowerCase();
              var isUnits = svState.mode === 'units';
              var src = isUnits ? SURVEY_DATA.rows : SURVEY_DATA.funds;
              var out = [];
              for (var i = 0; i < src.length; i++) {
                var item = src[i];
                var prov = item[0], dist = item[1], fc = isUnits ? item[2] : item[3];
                var cp = isUnits ? item[7] : item[6];
                var dep = isUnits ? item[8] : item[7];
                var gap = dep - cp;
                if (svState.prov && prov !== svState.prov) continue;
                if (svState.dist && dist !== svState.dist) continue;
                if (svState.gap === 'has_gap' && gap <= 0) continue;
                if (svState.gap === 'full' && gap > 0) continue;
                if (q) {
                  var fn = getFundName(fc).toLowerCase();
                  var hay = (prov + ' ' + dist + ' ' + fc + ' ' + fn + (isUnits ? ' ' + item[3] + ' ' + item[5] : ' ' + item[2])).toLowerCase();
                  if (hay.indexOf(q) === -1) continue;
                }
                out.push(item);
              }
              var mul = svState.sortDir === 'asc' ? 1 : -1;
              if (svState.sort === 'gap_desc') {
                out.sort(function (a, b) {
                  var ad = isUnits ? a[8] : a[7], ac = isUnits ? a[7] : a[6];
                  var bd = isUnits ? b[8] : b[7], bc = isUnits ? b[7] : b[6];
                  return ((ad - ac) - (bd - bc)) * mul || ((ad > 0 ? ac / ad : 0) - (bd > 0 ? bc / bd : 0));
                });
              } else if (svState.sort === 'cov_asc') {
                out.sort(function (a, b) {
                  var ad = isUnits ? a[8] : a[7], ac = isUnits ? a[7] : a[6];
                  var bd = isUnits ? b[8] : b[7], bc = isUnits ? b[7] : b[6];
                  return ((ad > 0 ? ac / ad : 0) - (bd > 0 ? bc / bd : 0)) * mul || ((bd - bc) - (ad - ac));
                });
              } else if (svState.sort === 'dep_desc') {
                out.sort(function (a, b) { return ((isUnits ? a[8] - b[8] : a[7] - b[7])) * mul; });
              } else if (svState.sort === 'cp_desc') {
                out.sort(function (a, b) { return ((isUnits ? a[7] - b[7] : a[6] - b[6])) * mul; });
              }
              return out;
            }
            function renderSv() {
              var isUnits = svState.mode === 'units';
              svTabFunds.className = 'tab' + (!isUnits ? ' active' : '');
              svTabUnits.className = 'tab' + (isUnits ? ' active' : '');
              svTabFunds.setAttribute('aria-selected', String(!isUnits));
              svTabUnits.setAttribute('aria-selected', String(isUnits));
              svBtnCsv.textContent = 'ส่งออก CSV (' + (isUnits ? 'รายหน่วย' : 'รายกองทุน') + ')';
              svBtnAllProv.style.display = svState.prov ? 'inline-flex' : 'none';
              svProvBtns.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-sv-prov') === svState.prov); });
              var list = getFilteredSv();
              var total = list.length;
              var totalPages = Math.max(1, Math.ceil(total / PAGE));
              if (svState.page > totalPages) svState.page = totalPages;
              var start = (svState.page - 1) * PAGE;
              var slice = list.slice(start, start + PAGE);
              svMatchCount.innerHTML = 'พบ <strong class="mono">' + total.toLocaleString() + '</strong> รายการ';
              if (isUnits) {
                svThead.innerHTML = '<tr><th>หน่วยสำรวจ</th><th>กองทุน</th><th>จังหวัด / อำเภอ</th>' + svSortBtn('ทั้งหมด', 'dep', 'dep_desc') + svSortBtn('ได้รับบริการตาม CP', 'cp', 'cp_desc') + svSortBtn('ยังไม่ได้จัดทำ CP', 'gap', 'gap_desc') + svSortBtn('% ครอบคลุม', 'cov', 'cov_asc') + '</tr>';
                bindSvSort();
                svTbody.innerHTML = slice.length === 0 ? '<tr><td colspan="7" style="text-align:center;padding:28px" class="muted">ไม่พบข้อมูลที่ตรงกับตัวกรอง</td></tr>' : slice.map(function (r) {
                  var gap = r[8] - r[7];
                  var pct = r[8] > 0 ? (r[7] / r[8]) * 100 : 0;
                  var fn = getFundName(r[2]);
                  return '<tr><td><a class="unit-link mono" href="https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=' + encodeURIComponent(r[3]) + '" target="_blank" rel="noopener noreferrer" title="ดูข้อมูลหน่วยบริการ ' + escSv(r[3]) + ' ที่ระบบทะเบียนหน่วยบริการ สปสช.">' + escSv(r[3]) + '</a> <span' + (r[4] === 1 ? '' : ' class="muted"') + '>' + escSv(r[4] === 1 ? r[5] : 'ยังไม่พบชื่อในฐานข้อมูลหน่วยบริการ') + '</span></td>' +
                    '<td><button type="button" class="link-btn mono fw" data-open-fund="' + escSv(r[2]) + '">' + escSv(r[2]) + '</button> <span class="muted">' + escSv(fn) + '</span></td>' +
                    '<td class="nowrap">' + escSv(r[0]) + ' · ' + escSv(r[1]) + '</td>' +
                    '<td class="num mono fw">' + r[8].toLocaleString() + '</td>' +
                    '<td class="num mono st-emerald fw">' + r[7].toLocaleString() + '</td>' +
                    '<td class="num mono ' + (gap > 0 ? 'st-rose fw' : 'muted') + '">' + (gap > 0 ? gap.toLocaleString() : '-') + '</td>' +
                    '<td class="num mono fw ' + covClass(pct) + '">' + pct.toFixed(1) + '%</td></tr>';
                }).join('');
              } else {
                svThead.innerHTML = '<tr><th>รหัส</th><th>ชื่อกองทุน</th><th>จังหวัด / อำเภอ</th><th class="num">หน่วย</th>' + svSortBtn('ทั้งหมด', 'dep', 'dep_desc') + svSortBtn('ได้รับบริการตาม CP', 'cp', 'cp_desc') + svSortBtn('ยังไม่ได้จัดทำ CP', 'gap', 'gap_desc') + svSortBtn('% ครอบคลุม', 'cov', 'cov_asc') + '</tr>';
                bindSvSort();
                svTbody.innerHTML = slice.length === 0 ? '<tr><td colspan="8" style="text-align:center;padding:28px" class="muted">ไม่พบข้อมูลที่ตรงกับตัวกรอง</td></tr>' : slice.map(function (f) {
                  var gap = f[7] - f[6];
                  var pct = f[7] > 0 ? (f[6] / f[7]) * 100 : 0;
                  var fn = getFundName(f[3]);
                  return '<tr><td class="mono fw nowrap"><button type="button" class="link-btn mono fw" data-open-fund="' + escSv(f[3]) + '">' + escSv(f[3]) + '</button></td>' +
                    '<td>' + escSv(fn) + '</td>' +
                    '<td class="nowrap">' + escSv(f[0]) + ' · ' + escSv(f[1]) + '</td>' +
                    '<td class="num mono muted">' + f[4].toLocaleString() + '</td>' +
                    '<td class="num mono fw">' + f[7].toLocaleString() + '</td>' +
                    '<td class="num mono st-emerald fw">' + f[6].toLocaleString() + '</td>' +
                    '<td class="num mono ' + (gap > 0 ? 'st-rose fw' : 'muted') + '">' + (gap > 0 ? gap.toLocaleString() : '-') + '</td>' +
                    '<td class="num mono fw ' + covClass(pct) + '">' + pct.toFixed(1) + '%</td></tr>';
                }).join('');
              }
              if (total <= PAGE) {
                svPager.innerHTML = '<span>แสดง ' + total.toLocaleString() + ' รายการ</span>';
              } else {
                var eIdx = Math.min(start + PAGE, total);
                svPager.innerHTML = '<span class="mono">แสดง ' + (start + 1) + '–' + eIdx + ' จาก ' + total.toLocaleString() + ' รายการ</span>' +
                  '<div style="display:flex;gap:8px;align-items:center">' +
                  '<button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-svpg="' + (svState.page - 1) + '"' + (svState.page <= 1 ? ' disabled' : '') + '>ก่อนหน้า</button>' +
                  '<span class="mono">' + svState.page + ' / ' + totalPages + '</span>' +
                  '<button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-svpg="' + (svState.page + 1) + '"' + (svState.page >= totalPages ? ' disabled' : '') + '>ถัดไป</button></div>';
                Array.prototype.forEach.call(svPager.querySelectorAll('[data-svpg]'), function (b) {
                  b.addEventListener('click', function () {
                    var nxt = parseInt(b.getAttribute('data-svpg'), 10);
                    if (nxt >= 1 && nxt <= totalPages) { svState.page = nxt; renderSv(); }
                  });
                });
              }
            }
            if (svBtnUnmatchedCsv) {
              svBtnUnmatchedCsv.addEventListener('click', function () {
                var q = function (v) { var s = String(v == null ? '' : v); return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\\n') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s; };
                var list = SURVEY_DATA.rows.filter(function (r) { return r[4] !== 1; }).sort(function (a, b) { return (b[8] - a[8]) || ((b[8] - b[7]) - (a[8] - a[7])); });
                var lines = [['รหัสหน่วยบริการ','รหัสกองทุน','ชื่อกองทุน','จังหวัด','อำเภอ','ทั้งหมด','ได้รับบริการตาม CP','ยังไม่ได้จัดทำ CP','ลิงก์ reghosp'].map(q).join(',')];
                list.forEach(function (r) {
                  lines.push(['="' + r[3] + '"', r[2], getFundName(r[2]), r[0], r[1], r[8], r[7], r[8] - r[7], 'https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=' + encodeURIComponent(r[3])].map(q).join(','));
                });
                var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'ltc-unmatched-units-' + SURVEY_DATA.dateStamp + '.csv';
                a.click();
                URL.revokeObjectURL(a.href);
              });
            }
            svTabFunds.addEventListener('click', function () { svState.mode = 'funds'; svState.page = 1; renderSv(); });
            svTabUnits.addEventListener('click', function () { svState.mode = 'units'; svState.page = 1; renderSv(); });
            svQ.addEventListener('input', function () { svState.q = svQ.value; svState.page = 1; renderSv(); });
            svProv.addEventListener('change', function () { svState.prov = svProv.value; svState.dist = ''; svState.page = 1; fillSvDist(); renderSv(); });
            svDist.addEventListener('change', function () { svState.dist = svDist.value; svState.page = 1; renderSv(); });
            svGap.addEventListener('change', function () { svState.gap = svGap.value; svState.page = 1; renderSv(); });
            svSort.addEventListener('change', function () { svState.sort = svSort.value; svState.sortDir = svSort.value === 'cov_asc' ? 'asc' : 'desc'; svState.page = 1; renderSv(); });
            svReset.addEventListener('click', function () { svState.q = ''; svState.prov = ''; svState.dist = ''; svState.gap = ''; svQ.value = ''; svProv.value = ''; svGap.value = ''; svState.page = 1; fillSvDist(); renderSv(); });
            svBtnAllProv.addEventListener('click', function () { svState.prov = ''; svState.dist = ''; svProv.value = ''; svState.page = 1; fillSvDist(); renderSv(); });
            svProvBtns.forEach(function (b) {
              b.addEventListener('click', function () {
                var p = b.getAttribute('data-sv-prov');
                svState.prov = svState.prov === p ? '' : p;
                svState.dist = '';
                svProv.value = svState.prov;
                svState.page = 1;
                fillSvDist();
                renderSv();
              });
            });
            svBtnCsv.addEventListener('click', function () {
              var isUnits = svState.mode === 'units';
              var list = getFilteredSv();
              var q = function (v) { var s = String(v == null ? '' : v); return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\\n') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s; };
              var lines;
              if (isUnits) {
                lines = [['จังหวัด','อำเภอ','รหัสกองทุน','ชื่อกองทุน','รหัสหน่วยสำรวจ','ชื่อหน่วยบริการ','ทั้งหมด','ได้รับบริการตาม CP','ยังไม่ได้จัดทำ CP','ร้อยละครอบคลุม CP'].map(q).join(',')];
                list.forEach(function (r) {
                  var gap = r[8] - r[7];
                  var pct = r[8] > 0 ? ((r[7] / r[8]) * 100).toFixed(2) : '0.00';
                  lines.push([r[0], r[1], r[2], getFundName(r[2]), '="' + r[3] + '"', r[4] === 1 ? r[5] : 'รหัส ' + r[3], r[8], r[7], gap, pct].map(q).join(','));
                });
              } else {
                lines = [['จังหวัด','อำเภอ','ตำบล','รหัสกองทุน','ชื่อกองทุน','จำนวนหน่วยสำรวจ','ทั้งหมด','ได้รับบริการตาม CP','ยังไม่ได้จัดทำ CP','ร้อยละครอบคลุม CP'].map(q).join(',')];
                list.forEach(function (f) {
                  var gap = f[7] - f[6];
                  var pct = f[7] > 0 ? ((f[6] / f[7]) * 100).toFixed(2) : '0.00';
                  lines.push([f[0], f[1], f[2], f[3], getFundName(f[3]), f[4], f[7], f[6], gap, pct].map(q).join(','));
                });
              }
              var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
              var a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'ltc-dependent-survey-' + (isUnits ? 'units' : 'funds') + '-' + SURVEY_DATA.dateStamp + '.csv';
              a.click();
              URL.revokeObjectURL(a.href);
            });
            fillSvDist();
            renderSv();
          })();
        }
        if (document.documentElement.classList.contains('is-embed') && window.parent && window.parent !== window) {
          var postEmbedHeight = function () {
            try {
              window.parent.postMessage({ type: 'nhso9-ltc-height', height: document.documentElement.scrollHeight }, '*');
            } catch (_) {}
          };
          postEmbedHeight();
          if (typeof ResizeObserver !== 'undefined') {
            new ResizeObserver(postEmbedHeight).observe(document.body);
          }
          window.addEventListener('resize', postEmbedHeight);
        }
      })();
    </script>
  </body>
</html>
`;
  if (isLtcPage) {
    return renderedHtml.replace(
      /font-size:\s*(\d+(?:\.\d+)?)px(?!\s*!important)/g,
      'font-size:calc($1px * var(--fs-scale, 1))',
    );
  }
  return renderedHtml;
}
