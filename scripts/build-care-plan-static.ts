import type { CarePlanDataset, CarePlanStatusCategory } from '../src/types/carePlan.ts';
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

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortLabel(cat: CarePlanStatusCategory): string {
  switch (cat) {
    case 'approved_2570':
      return 'อนุมัติ CP ปี 2570';
    case 'approved_2569':
      return 'อนุมัติ CP ปี 2569';
    case 'ending_2569':
      return 'CP ปี 2568 (สิ้นสุด 2569)';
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

export function renderCarePlanFundsMarkdown(ds: CarePlanDataset, baseUrl: string): string {
  const url = baseUrl ? `${baseUrl}/care-plan/` : '/care-plan/';
  const lines = [
    `# ${ds.title} — รายชื่อกองทุน LTC`,
    '',
    `- URL: ${url}`,
    `- ข้อมูล ณ: ${ds.asOf}`,
    `- จำนวนกองทุนทั้งหมด: ${ds.totals.funds}`,
    `- อนุมัติปี 2569–2570: ${ds.totals.activeFunds} (${ds.totals.activeRatePct.toFixed(2)}%)`,
    `- CP ปี 2568 สิ้นสุดปี 2569: ${ds.totals.ending2569} (${ds.totals.endingRatePct.toFixed(2)}%)`,
    `- ขาดการดำเนินการ (ต่อเนื่อง/68–70): ${ds.totals.inactiveTotal} (${ds.totals.inactiveRatePct.toFixed(2)}%)`,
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
    '| รหัสกองทุน | ชื่อกองทุน | จังหวัด | อำเภอ | ตำบล | สรุปการดำเนินการ | CP ปี2569 | CP ปี2570 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...ds.funds.map(
      (f) =>
        `| ${f.fundCode} | ${f.fundName} | ${f.province} | ${f.district} | ${f.subdistrict} | ${f.status} | ${f.cp2569 || '-'} | ${f.cp2570 || '-'} |`,
    ),
    '',
  ];
  return lines.join('\n');
}

export function renderCarePlanUnitsMarkdown(ds: CarePlanDataset, baseUrl: string): string {
  const url = baseUrl ? `${baseUrl}/care-plan/` : '/care-plan/';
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
        `<tr><td class="mono fw">${esc(u.unitCode)}</td><td>${esc(u.unitName)}</td><td>${esc(u.affiliation)}</td><td class="mono">${esc(u.fundCode)}</td><td>${esc(u.fundName || '-')}</td><td>${esc(u.district)} · ${esc(u.subdistrict)}</td><td>${esc(shortLabel(u.statusCategory))}</td></tr>`,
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

export function renderCarePlanStaticHtml(
  ds: CarePlanDataset,
  baseUrl: string,
  bingSiteAuth: string,
): string {
  const canonicalUrl = baseUrl ? `${baseUrl}/care-plan/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const maxFunds = Math.max(...ds.provinces.map((p) => p.totalFunds), 1);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Dataset',
        '@id': `${canonicalUrl || 'care-plan/'}#dataset`,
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
        <div class="bar-track"><div class="bar-stack" style="width:${widthScale.toFixed(2)}%">${seg(p.approved2570, 'bg-sky', 'อนุมัติ CP ปี 2570')}${seg(p.approved2569, 'bg-emerald', 'อนุมัติ CP ปี 2569')}${seg(p.ending2569, 'bg-amber', 'CP 2568 สิ้นสุดปี 2569')}${seg(p.inactiveContinuous, 'bg-orange', 'ขาดต่อเนื่อง')}${seg(p.inactive2568_2570, 'bg-rose', 'ขาด 2568–2570')}</div></div>
      </button>`;
    })
    .join('\n');

  const statusRowsHtml = ds.statuses
    .map(
      (s) => `<tr class="st-row" data-cat="${esc(s.category)}">
        <td><strong class="${statusClass(s.category)}">${esc(shortLabel(s.category))}</strong><span class="sub">${esc(s.status)}</span></td>
        <td class="num mono">${s.count.toLocaleString()}</td>
        <td class="num mono muted">${s.pct.toFixed(2)}%</td>
      </tr>`,
    )
    .join('\n');

  const provinceOptions = ds.provinces
    .map((p) => `<option value="${esc(p.province)}">${esc(p.province)}</option>`)
    .join('');
  const statusOptions = ds.statuses
    .map((s) => `<option value="${esc(s.category)}">${esc(shortLabel(s.category))} (${s.count})</option>`)
    .join('');
  const affOptions = ds.affiliations
    .map((a) => `<option value="${esc(a.name)}">${esc(a.name)} (${a.count})</option>`)
    .join('');

  const fundRowsHtml = ds.funds
    .map(
      (f) => `<tr data-prov="${esc(f.province)}" data-dist="${esc(f.district)}" data-cat="${esc(f.statusCategory)}">
        <td class="mono fw">${esc(f.fundCode)}</td>
        <td>${esc(f.fundName)}</td>
        <td class="nowrap">${esc(f.province)} · ${esc(f.district)} · ${esc(f.subdistrict)}</td>
        <td class="${statusClass(f.statusCategory)} fw">${esc(shortLabel(f.statusCategory))}</td>
        <td class="small">${esc(f.cp2569 || '-')}</td>
        <td class="small">${esc(f.cp2570 || '-')}</td>
      </tr>`,
    )
    .join('\n');

  const unitRowsHtml = ds.units
    .map(
      (u) => `<tr data-prov="${esc(u.province)}" data-dist="${esc(u.district)}" data-cat="${esc(u.statusCategory)}" data-aff="${esc(u.affiliation)}">
        <td class="mono fw">${esc(u.unitCode)}</td>
        <td>${esc(u.unitName)}</td>
        <td class="small nowrap">${esc(u.affiliation)}</td>
        <td class="mono">${esc(u.fundCode)}</td>
        <td>${esc(u.fundName || '-')}</td>
        <td class="nowrap">${esc(u.province)} · ${esc(u.district)} · ${esc(u.subdistrict)}</td>
        <td class="${statusClass(u.statusCategory)} fw">${esc(shortLabel(u.statusCategory))}</td>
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
  for (const s of pStatMap.values()) s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;
  for (const s of dStatMap.values()) s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;

  const districtPathsHtml = REGION9_DISTRICTS.map((dist) => {
    const dk = `${dist.province}::${normDist(dist.district)}`;
    const st = dStatMap.get(dk);
    const total = st?.totalFunds ?? 0;
    const rate = st?.activeRatePct ?? 0;
    const inact = st?.inactiveTotal ?? 0;
    return `<path class="map-dist" d="${dist.d}" fill="${mapFillActive(rate, total)}" data-key="${esc(dk)}" data-prov="${esc(dist.province)}" data-dist="${esc(st?.district || dist.district)}" data-fa="${mapFillActive(rate, total)}" data-fi="${mapFillInactive(inact, total)}"><title>อ.${esc(dist.district)} จ.${esc(dist.province)} — กองทุน ${total}, อนุมัติ ${rate.toFixed(1)}%, ขาด ${inact}</title></path>`;
  }).join('');

  const provinceOutlinesHtml = REGION9_PROVINCES.map(
    (prov) => `<path class="map-prov-outline" d="${prov.d}" data-prov="${esc(prov.name)}" fill="none" stroke="#1c1917" stroke-width="1.3" stroke-opacity="0.85" pointer-events="none"></path>`,
  ).join('');

  const provincePathsHtml = REGION9_PROVINCES.map((prov) => {
    const st = pStatMap.get(prov.name);
    const total = st?.totalFunds ?? 0;
    const rate = st?.activeRatePct ?? 0;
    const inact = st?.inactiveTotal ?? 0;
    return `<path class="map-prov" d="${prov.d}" fill="${mapFillActive(rate, total)}" data-key="${esc(prov.name)}" data-prov="${esc(prov.name)}" data-fa="${mapFillActive(rate, total)}" data-fi="${mapFillInactive(inact, total)}"><title>จ.${esc(prov.name)} — กองทุน ${total}, อนุมัติ ${rate.toFixed(1)}%, ขาด ${inact}</title></path>`;
  }).join('');

  const provinceLabelsHtml = REGION9_PROVINCES.map((prov) => {
    const st = pStatMap.get(prov.name);
    return `<g transform="translate(${prov.labelX},${prov.labelY})"><text text-anchor="middle" font-size="14" font-weight="600" fill="#0c0a09" stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">${esc(prov.name)}</text><text class="map-prov-sub mono" y="17" text-anchor="middle" font-size="12" fill="#1c1917" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke" data-active="${st ? `${st.activeRatePct.toFixed(1)}% (${st.totalFunds})` : ''}" data-inact="${st ? `ขาด ${st.inactiveTotal} / ${st.totalFunds}` : ''}" style="display:none">${st ? `${st.activeRatePct.toFixed(1)}% (${st.totalFunds})` : ''}</text></g>`;
  }).join('');

  const mapStatsJson = JSON.stringify({
    provinces: Object.fromEntries(pStatMap.entries()),
    districts: Object.fromEntries(dStatMap.entries()),
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge</title>
    <link rel="icon" type="image/svg+xml" href="${esc(faviconHref)}" />
    <meta name="description" content="ติดตามสถานะการดำเนินการ Care Plan กองทุน LTC เขต 9 นครราชสีมา ข้อมูล ณ ${esc(ds.asOf)} (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ)" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
    ${bingSiteAuth ? `<meta name="msvalidate.01" content="${esc(bingSiteAuth)}" />` : ''}
    ${canonicalUrl ? `<link rel="canonical" href="${esc(canonicalUrl)}" />` : ''}
    ${baseUrl ? `<link rel="sitemap" type="application/xml" href="${esc(`${baseUrl}/sitemap.xml`)}" />` : ''}
    <meta property="og:site_name" content="NHSO9 Knowledge" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge" />
    <meta property="og:description" content="ข้อมูล ณ ${esc(ds.asOf)} · ${ds.totals.funds} กองทุน LTC · ${ds.totals.units} หน่วยจัดบริการ ใน 4 จังหวัด เขต 9 นครราชสีมา" />
    ${canonicalUrl ? `<meta property="og:url" content="${esc(canonicalUrl)}" />` : ''}
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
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
      h1 { font-size: clamp(22px, 3vw, 30px); margin: 6px 0 8px; line-height: 1.25; }
      h2 { font-size: 16px; margin: 0 0 4px; }
      .kicker { font-size: 12px; color: #57534e; margin: 0; }
      .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; font-size: 13px; font-weight: 600; border-radius: 8px; border: 1px solid #d6d3d1; background: #fff; color: #1c1917; cursor: pointer; text-decoration: none; white-space: nowrap; }
      .btn:hover { background: #f5f5f4; }
      .btn-primary { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
      .btn-primary:hover { background: #1e40af; }
      .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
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
      .grp-sep { width: 1px; height: 24px; background: #e7e5e4; display: inline-block; }
      .filters { display: grid; grid-template-columns: 2fr 1fr 1fr 1.2fr 1fr auto; gap: 10px; padding: 14px 20px; background: #fafaf9; border-bottom: 1px solid #e7e5e4; }
      .filters input, .filters select { width: 100%; padding: 8px 10px; font-size: 13px; border: 1px solid #d6d3d1; border-radius: 7px; background: #fff; font-family: inherit; color: #1c1917; }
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
      footer { max-width: 1440px; margin: 0 auto; padding: 0 24px 36px; font-size: 12px; color: #57534e; }
      footer a { color: #1d4ed8; text-decoration: none; }
      @media (max-width: 960px) {
        .hero-sub { white-space: normal; }
        .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .two-col, .map-grid { grid-template-columns: 1fr; }
        .filters { grid-template-columns: 1fr 1fr; }
      }
      @media (max-width: 560px) {
        .kpi-grid, .filters { grid-template-columns: 1fr; }
        .wrap, .topbar-in, footer { padding-left: 14px; padding-right: 14px; }
      }
    </style>
  </head>
  <body>
    <header class="topbar">
      <div class="topbar-in">
        <a class="brand" href="${esc(homeHref)}">NHSO9 Knowledge</a>
        <nav class="topnav" aria-label="เมนูหลัก">
          <a href="${esc(homeHref)}">คลังความรู้</a>
          <a href="${esc(canonicalUrl || './')}" class="active">Care Plan เขต 9</a>
          <a href="${esc(baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/')}">บัญชีเร่งรัด (Watchlist)</a>
        </nav>
      </div>
    </header>

    <main class="wrap">
      <section class="hero">
        <div>
          <p class="kicker">สปสช. เขต 9 นครราชสีมา · ข้อมูล ณ ${esc(ds.asOf)}</p>
          <h1>${esc(ds.title)}</h1>
          <p class="muted" style="font-size:14px;margin:0;white-space:normal">
            <span class="hero-sub">ติดตามสถานะการจัดทำ Care Plan รายจังหวัด รายกองทุน (${ds.totals.funds.toLocaleString()} กองทุน) และหน่วยจัดบริการ (${ds.totals.units.toLocaleString()} หน่วยจัดบริการ)</span>
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn" style="background:#eff6ff;border-color:#bfdbfe;color:#1e40af" href="${esc(baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/')}">บัญชีเร่งรัด (Watchlist)</a>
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
          <div class="muted st-amber fw">CP ปี 2568 สิ้นสุดข้อตกลงปี 2569</div>
          <div class="kpi-num mono">${ds.totals.ending2569.toLocaleString()}</div>
          <div class="muted">${ds.totals.endingRatePct.toFixed(2)}% · ควรติดตามต่ออายุ</div>
        </div>
        <div class="card">
          <div class="muted st-rose fw">ขาดการดำเนินการ (ต่อเนื่อง/68–70)</div>
          <div class="kpi-num mono">${ds.totals.inactiveTotal.toLocaleString()}</div>
          <div class="muted">${ds.totals.inactiveRatePct.toFixed(2)}% (ต่อเนื่อง: ${ds.totals.inactiveContinuous} · 68–70: ${ds.totals.inactive2568_2570})</div>
        </div>
      </section>

      <nav class="card" aria-label="ดูข้อมูล Care Plan แยกรายจังหวัด" style="padding:12px 18px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;font-size:13px">
        <strong style="color:#44403c">ตารางข้อมูลแยกรายจังหวัด:</strong>
        ${CARE_PLAN_PROVINCE_PAGES.map((p) => {
          const ps = ds.provinces.find((x) => x.province === p.province);
          const href = baseUrl ? `${baseUrl}/${p.slug}/` : `../${p.slug}/`;
          return `<a href="${esc(href)}" style="color:#1d4ed8;text-decoration:none;font-weight:500">จ.${esc(p.province)}${ps ? ` (${ps.totalFunds} กองทุน)` : ''}</a>`;
        }).join('\n        ')}
      </nav>

      <section class="card" aria-label="แผนที่สถานะ Care Plan รายพื้นที่">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px">
          <div>
            <h2>แผนที่สถานะ Care Plan รายพื้นที่ (เขต 9 นครราชสีมา)</h2>
            <p class="muted" style="margin:2px 0 0">ขอบเขตจริง 4 จังหวัด 88 อำเภอ · ชี้เมาส์เพื่อดูรายละเอียด หรือคลิกพื้นที่เพื่อกรองตารางด้านล่าง</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <div class="tabs" role="group" aria-label="เลือกระดับแผนที่">
              <button type="button" class="tab active-blue" data-map-level="district">ระดับอำเภอ (88)</button>
              <button type="button" class="tab" data-map-level="province">ระดับจังหวัด (4)</button>
            </div>
            <span class="grp-sep" aria-hidden="true"></span>
            <div class="tabs" role="group" aria-label="เลือกตัวชี้วัดสีแผนที่">
              <button type="button" class="tab active-emerald" data-map-metric="active">% อนุมัติปี 69–70</button>
              <button type="button" class="tab" data-map-metric="inactive">จำนวนขาดดำเนินการ</button>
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
              <div class="fw" style="font-size:14px" id="hotTitle">10 อำเภอควรติดตามในเขต 9</div>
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
            <span><span class="swatch bg-amber"></span>CP 2568 สิ้นสุด 2569</span>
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
        <div class="tabbar">
          <div class="tabs" role="tablist">
            <button type="button" class="tab active" data-tab="funds">รายกองทุน LTC (${ds.totals.funds.toLocaleString()})</button>
            <button type="button" class="tab" data-tab="units">หน่วยจัดบริการ (${ds.totals.units.toLocaleString()})</button>
          </div>
          <span class="muted mono" id="matchCount">แสดงทั้งหมด ${ds.totals.funds.toLocaleString()} กองทุน</span>
        </div>

        <div class="filters" id="filterBar">
          <input type="search" id="qInput" placeholder="ค้นหารหัสกองทุน (J0971), รหัสหน่วย (03968), ชื่อ, ตำบล..." aria-label="ค้นหา" />
          <select id="provSelect" aria-label="จังหวัด"><option value="">ทุกจังหวัด</option>${provinceOptions}</select>
          <select id="distSelect" aria-label="อำเภอ"><option value="">ทุกอำเภอ</option></select>
          <select id="catSelect" aria-label="สถานะ"><option value="">ทุกสถานะ</option>${statusOptions}</select>
          <select id="affSelect" aria-label="สังกัด" style="display:none"><option value="">ทุกสังกัด</option>${affOptions}</select>
          <button type="button" class="btn" id="btnReset">ล้าง</button>
        </div>

        <div id="panelFunds">
          <div class="table-wrap">
            <table id="fundsTable" aria-label="รายชื่อกองทุน LTC เขต 9">
              <thead><tr><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด / อำเภอ / ตำบล</th><th scope="col">สรุปการดำเนินการ</th><th scope="col">CP ปี 2569</th><th scope="col">CP ปี 2570</th></tr></thead>
              <tbody>${fundRowsHtml}</tbody>
            </table>
          </div>
          <div class="pager" id="pagerFunds"></div>
        </div>

        <div id="panelUnits">
          <div class="table-wrap">
            <table id="unitsTable" aria-label="รายชื่อหน่วยจัดบริการ LTC เขต 9">
              <thead><tr><th scope="col">รหัสหน่วยจัดบริการ</th><th scope="col">ชื่อหน่วยบริการ</th><th scope="col">สังกัด</th><th scope="col">รหัสกองทุน</th><th scope="col">ชื่อกองทุน</th><th scope="col">จังหวัด / อำเภอ / ตำบล</th><th scope="col">สถานะกองทุน</th></tr></thead>
              <tbody>${unitRowsHtml}</tbody>
            </table>
          </div>
          <div class="pager" id="pagerUnits"></div>
        </div>
      </section>
    </main>

    <footer>
      <a href="${esc(homeHref)}">กลับหน้าหลัก NHSO9 Knowledge</a> · <a href="${esc(baseUrl ? `${baseUrl}/sitemap.xml` : '../sitemap.xml')}">sitemap.xml</a>
    </footer>

    <script>
      (function () {
        document.documentElement.classList.add('js-on');
        var PAGE = 50;
        var state = { tab: 'funds', q: '', prov: '', dist: '', cat: '', aff: '', page: 1 };
        var fundRows = Array.prototype.slice.call(document.querySelectorAll('#fundsTable tbody tr'));
        var unitRows = Array.prototype.slice.call(document.querySelectorAll('#unitsTable tbody tr'));
        var fundTexts = fundRows.map(function (r) { return r.textContent.toLowerCase(); });
        var unitTexts = unitRows.map(function (r) { return r.textContent.toLowerCase(); });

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
          var rows = state.tab === 'units' ? unitRows : fundRows;
          var set = {};
          rows.forEach(function (r) {
            if (!state.prov || r.dataset.prov === state.prov) {
              if (r.dataset.dist) set[r.dataset.dist] = true;
            }
          });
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

        function getFiltered(isUnits) {
          var rows = isUnits ? unitRows : fundRows;
          var texts = isUnits ? unitTexts : fundTexts;
          var q = state.q.trim().toLowerCase();
          var matched = [];
          for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (state.prov && r.dataset.prov !== state.prov) continue;
            if (state.dist && r.dataset.dist !== state.dist) continue;
            if (state.cat && r.dataset.cat !== state.cat) continue;
            if (isUnits && state.aff && r.dataset.aff !== state.aff) continue;
            if (q && texts[i].indexOf(q) === -1) continue;
            matched.push(r);
          }
          return matched;
        }

        function render() {
          Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (t) {
            t.classList.toggle('active', t.getAttribute('data-tab') === state.tab);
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

          var isUnits = state.tab === 'units';
          var allRows = isUnits ? unitRows : fundRows;
          var matched = getFiltered(isUnits);
          var totalPages = Math.max(1, Math.ceil(matched.length / PAGE));
          if (state.page > totalPages) state.page = totalPages;
          var start = (state.page - 1) * PAGE;
          var end = start + PAGE;
          var visible = new Set(matched.slice(start, end));
          for (var i = 0; i < allRows.length; i++) {
            allRows[i].style.display = visible.has(allRows[i]) ? '' : 'none';
          }
          matchCount.textContent = 'พบ ' + matched.length.toLocaleString() + ' รายการ';
          renderPager(isUnits ? pagerUnits : pagerFunds, matched.length, state.page, totalPages);
        }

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
        btnReset.addEventListener('click', function () {
          state.q = ''; state.prov = ''; state.dist = ''; state.cat = ''; state.aff = ''; state.page = 1;
          qInput.value = ''; provSelect.value = ''; catSelect.value = ''; affSelect.value = '';
          populateDistricts(); render(); renderMap();
        });
        document.getElementById('btnExportCsv').addEventListener('click', function () {
          var isUnits = state.tab === 'units';
          var matched = getFiltered(isUnits);
          var headers = isUnits
            ? ['รหัสหน่วยจัดบริการ', 'ชื่อหน่วยบริการ', 'สังกัด', 'รหัสกองทุน', 'ชื่อกองทุน', 'พื้นที่', 'สถานะ']
            : ['รหัสกองทุน', 'ชื่อกองทุน', 'พื้นที่', 'สถานะ', 'CP ปี2569', 'CP ปี2570'];
          var csvCell = function (v) { var s = String(v || '').trim(); return (s.indexOf(',') !== -1 || s.indexOf('"') !== -1) ? '"' + s.replace(/"/g, '""') + '"' : s; };
          var lines = [headers.map(csvCell).join(',')];
          matched.forEach(function (r) {
            var cells = Array.prototype.map.call(r.children, function (td, idx) {
              var txt = td.textContent.trim();
              if (isUnits && idx === 0) return '="' + txt.replace(/"/g, '""') + '"';
              return csvCell(txt);
            });
            lines.push(cells.join(','));
          });
          var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = isUnits ? 'care-plan-ltc-units.csv' : 'care-plan-ltc-funds.csv';
          a.click();
          URL.revokeObjectURL(a.href);
        });

        var MAP_DATA = ${mapStatsJson};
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

        function normD(s) { return String(s || '').replace('อำเภอ', '').replace('กิ่งอำเภอ', '').replace(/\\s+/g, '').trim(); }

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
            '<div><dt class="st-amber">CP 2568 สิ้นสุด 69</dt><dd class="mono st-amber">' + st.ending2569 + '</dd></div>' +
            '<div style="grid-column:1 / -1;border-top:1px solid #e7e5e4;padding-top:8px"><dt class="st-rose">ขาดการดำเนินการรวม</dt><dd class="mono st-rose">' + st.inactiveTotal + ' <span class="muted" style="font-weight:400">(ต่อเนื่อง ' + st.inactiveContinuous + ' · 68–70: ' + st.inactive2568_2570 + ')</span></dd></div></dl>';
        }

        function renderMap() {
          Array.prototype.forEach.call(document.querySelectorAll('[data-map-level]'), function (b) {
            b.classList.toggle('active-blue', b.getAttribute('data-map-level') === mapLevel);
          });
          Array.prototype.forEach.call(document.querySelectorAll('[data-map-metric]'), function (b) {
            var isAct = b.getAttribute('data-map-metric') === mapMetric;
            b.classList.toggle('active-emerald', isAct && mapMetric === 'active');
            b.classList.toggle('active-rose', isAct && mapMetric === 'inactive');
          });
          layerD.style.display = mapLevel === 'district' ? '' : 'none';
          layerP.style.display = mapLevel === 'province' ? '' : 'none';
          btnClearMap.style.display = (state.prov || state.dist) ? 'inline-flex' : 'none';

          Array.prototype.forEach.call(document.querySelectorAll('.map-dist'), function (el) {
            el.setAttribute('fill', mapMetric === 'active' ? el.getAttribute('data-fa') : el.getAttribute('data-fi'));
            var isSel = state.prov === el.getAttribute('data-prov') && normD(state.dist) === normD(el.getAttribute('data-dist'));
            el.classList.toggle('selected', isSel);
            el.classList.toggle('dimmed', Boolean(state.prov) && state.prov !== el.getAttribute('data-prov'));
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov'), function (el) {
            el.setAttribute('fill', mapMetric === 'active' ? el.getAttribute('data-fa') : el.getAttribute('data-fi'));
            el.classList.toggle('selected', state.prov === el.getAttribute('data-prov') && !state.dist);
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov-outline'), function (el) {
            var match = state.prov && state.prov === el.getAttribute('data-prov');
            el.setAttribute('stroke', match ? '#1d4ed8' : '#1c1917');
            el.setAttribute('stroke-width', match ? '2.2' : '1.3');
          });
          Array.prototype.forEach.call(document.querySelectorAll('.map-prov-sub'), function (el) {
            el.style.display = mapLevel === 'province' ? '' : 'none';
            el.textContent = mapMetric === 'active' ? el.getAttribute('data-active') : el.getAttribute('data-inact');
          });

          var legend = mapMetric === 'active'
            ? { label: 'ร้อยละกองทุนอนุมัติปี 2569–2570:', items: [['#f87171','< 40%'],['#fcd34d','40–59%'],['#6ee7b7','60–74%'],['#10b981','75–89%'],['#047857','90–100%']] }
            : { label: 'จำนวนกองทุนขาดดำเนินการ:', items: [['#a7f3d0','0 แห่ง'],['#fde68a','1–2'],['#fbbf24','3–5'],['#f97316','6–9'],['#dc2626','10+']] };
          mapLegend.innerHTML = '<strong>' + legend.label + '</strong><span style="display:flex;flex-wrap:wrap;gap:10px">' + legend.items.map(function (it) {
            return '<span><span class="swatch" style="background:' + it[0] + ';border:1px solid rgba(0,0,0,0.1)"></span>' + it[1] + '</span>';
          }).join('') + '</span>';

          hotTitle.textContent = state.prov ? '10 อำเภอควรติดตาม (จ.' + state.prov + ')' : '10 อำเภอควรติดตามในเขต 9';
          hotSub.textContent = mapMetric === 'inactive' ? 'เรียงตามจำนวนกองทุนขาดดำเนินการมากที่สุด' : 'เรียงตามร้อยละการอนุมัติต่ำที่สุด';
          var dList = Object.keys(MAP_DATA.districts).map(function (k) { return { key: k, v: MAP_DATA.districts[k] }; })
            .filter(function (x) { return !state.prov || x.v.province === state.prov; });
          dList.sort(function (a, b) {
            return mapMetric === 'inactive'
              ? (b.v.inactiveTotal - a.v.inactiveTotal) || (a.v.activeRatePct - b.v.activeRatePct)
              : (a.v.activeRatePct - b.v.activeRatePct) || (b.v.inactiveTotal - a.v.inactiveTotal);
          });
          hotList.innerHTML = dList.slice(0, 10).map(function (x) {
            var sel = state.prov === x.v.province && normD(state.dist) === normD(x.v.district);
            return '<li><button type="button" class="hot-btn' + (sel ? ' selected' : '') + '" data-hp="' + x.v.province + '" data-hd="' + x.v.district + '"><span><strong>อ.' + x.v.district + '</strong> <span class="muted">' + x.v.province + '</span></span><span class="mono" style="font-size:12px"><span class="st-rose fw">ขาด ' + x.v.inactiveTotal + '</span> / ' + x.v.activeRatePct.toFixed(0) + '%</span></button></li>';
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
      })();
    </script>
  </body>
</html>
`;
}
