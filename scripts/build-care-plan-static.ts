import type { CarePlanDataset, CarePlanStatusCategory } from '../src/types/carePlan.ts';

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

export function renderCarePlanStaticHtml(
  ds: CarePlanDataset,
  baseUrl: string,
  bingSiteAuth: string,
): string {
  const canonicalUrl = baseUrl ? `${baseUrl}/care-plan/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const apiUrl = baseUrl ? `${baseUrl}/care-plan-api.json` : '../care-plan-api.json';
  const fundsTxtUrl = baseUrl ? `${baseUrl}/care-plan-funds.txt` : '../care-plan-funds.txt';
  const unitsTxtUrl = baseUrl ? `${baseUrl}/care-plan-units.txt` : '../care-plan-units.txt';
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
          { '@type': 'ListItem', position: 1, name: 'ShortKB', item: homeHref },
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
        <div class="prov-head"><strong>${esc(p.province)}</strong><span class="mono muted">อนุมัติแล้ว ${p.activeRatePct.toFixed(1)}% · ${p.totalFunds} กองทุน · ${p.totalUnits} หน่วย</span></div>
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
        <td class="nowrap">${esc(u.province)} · ${esc(u.district)} · ${esc(u.subdistrict)}</td>
        <td class="${statusClass(u.statusCategory)} fw">${esc(shortLabel(u.statusCategory))}</td>
      </tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>แดชบอร์ด Care Plan กองทุน LTC เขต 9 — ShortKB</title>
    <meta name="description" content="ติดตามสถานะการดำเนินการ Care Plan กองทุน LTC เขต 9 นครราชสีมา ข้อมูล ณ ${esc(ds.asOf)} (${ds.totals.funds} กองทุน, ${ds.totals.units} หน่วยจัดบริการ)" />
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
    ${bingSiteAuth ? `<meta name="msvalidate.01" content="${esc(bingSiteAuth)}" />` : ''}
    ${canonicalUrl ? `<link rel="canonical" href="${esc(canonicalUrl)}" />` : ''}
    ${baseUrl ? `<link rel="sitemap" type="application/xml" href="${esc(`${baseUrl}/sitemap.xml`)}" />` : ''}
    <link rel="alternate" type="application/json" href="${esc(apiUrl)}" title="Care Plan JSON API for LINE OA" />
    <link rel="alternate" type="text/plain" href="${esc(fundsTxtUrl)}" title="Care Plan Funds Text" />
    <meta property="og:site_name" content="ShortKB" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="แดชบอร์ด Care Plan กองทุน LTC เขต 9 — ShortKB" />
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
      .prov-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; margin-bottom: 6px; }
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
      .tabs { display: inline-flex; gap: 4px; background: #f5f5f4; padding: 4px; border-radius: 8px; flex-wrap: wrap; }
      .tab { border: 0; background: transparent; padding: 7px 12px; font-size: 13px; font-weight: 500; color: #57534e; border-radius: 6px; cursor: pointer; font-family: inherit; white-space: nowrap; }
      .tab.active { background: #fff; color: #0c0a09; font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
      .filters { display: grid; grid-template-columns: 2fr 1fr 1fr 1.2fr 1fr auto; gap: 10px; padding: 14px 20px; background: #fafaf9; border-bottom: 1px solid #e7e5e4; }
      .filters input, .filters select { width: 100%; padding: 8px 10px; font-size: 13px; border: 1px solid #d6d3d1; border-radius: 7px; background: #fff; font-family: inherit; color: #1c1917; }
      .table-wrap { overflow-x: auto; }
      .pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 20px; border-top: 1px solid #e7e5e4; font-size: 12px; color: #57534e; }
      .api-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; padding: 20px; }
      .url-box { border: 1px solid #e7e5e4; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; background: #fafaf9; }
      .url-box a { font-family: "JetBrains Mono", monospace; font-size: 12px; color: #1d4ed8; word-break: break-all; }
      .hidden-panel { display: none; }
      .js-on .hidden-by-js { display: none; }
      footer { max-width: 1440px; margin: 0 auto; padding: 0 24px 36px; font-size: 12px; color: #57534e; }
      footer a { color: #1d4ed8; text-decoration: none; }
      @media (max-width: 960px) {
        .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .two-col, .api-grid { grid-template-columns: 1fr; }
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
        <a class="brand" href="${esc(homeHref)}">ShortKB</a>
        <nav class="topnav" aria-label="เมนูหลัก">
          <a href="${esc(homeHref)}">คลังความรู้</a>
          <a href="${esc(canonicalUrl || './')}" class="active">Care Plan เขต 9</a>
          <a href="${esc(baseUrl ? `${baseUrl}/ndp-list/` : '../ndp-list/')}">รายชื่อ NDP</a>
        </nav>
      </div>
    </header>

    <main class="wrap">
      <section class="hero">
        <div>
          <p class="kicker">สปสช. เขต 9 นครราชสีมา · ข้อมูล ณ ${esc(ds.asOf)} · อัปเดตจาก Google Sheets อัตโนมัติทุกวัน</p>
          <h1>${esc(ds.title)}</h1>
          <p class="muted" style="font-size:14px;margin:0;max-width:64ch">
            ติดตามสถานะการจัดทำ Care Plan รายจังหวัด รายกองทุน (${ds.totals.funds.toLocaleString()} กองทุน) และหน่วยจัดบริการ (${ds.totals.units.toLocaleString()} หน่วย) รองรับทั้งผู้ใช้งานทั่วไป Microsoft 365 AI Agent และ LINE OA
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="btnExportCsv">ส่งออก CSV</button>
          <a class="btn" href="${esc(ds.sourceUrl)}" target="_blank" rel="noreferrer">เปิด Google Sheets</a>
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
            <button type="button" class="tab" data-tab="api">เชื่อม AI Agent &amp; LINE OA</button>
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
              <thead><tr><th scope="col">รหัสหน่วยจัดบริการ</th><th scope="col">ชื่อหน่วยบริการ</th><th scope="col">สังกัด</th><th scope="col">รหัสกองทุน</th><th scope="col">จังหวัด / อำเภอ / ตำบล</th><th scope="col">สถานะกองทุน</th></tr></thead>
              <tbody>${unitRowsHtml}</tbody>
            </table>
          </div>
          <div class="pager" id="pagerUnits"></div>
        </div>

        <div id="panelApi" class="hidden-panel">
          <div class="api-grid">
            <div>
              <h2>URL สำหรับ AI Agent และ LINE OA</h2>
              <p class="muted" style="margin:6px 0 14px">URL แบบ 2 ระดับใช้งานได้ตรงกับ Microsoft 365 Copilot Agent Builder และ LINE Messaging API</p>
              <div class="url-box"><strong>หน้าแดชบอร์ด &amp; HTML (2 ระดับสำหรับ AI Agent)</strong><br/><a href="${esc(canonicalUrl || './')}">${esc(canonicalUrl || './')}</a></div>
              <div class="url-box"><strong>JSON API สาธารณะ (สำหรับ LINE OA / Power Automate)</strong><br/><a href="${esc(apiUrl)}">${esc(apiUrl)}</a></div>
              <div class="url-box"><strong>ข้อความสรุปกองทุน LTC (Plain Text)</strong><br/><a href="${esc(fundsTxtUrl)}">${esc(fundsTxtUrl)}</a></div>
              <div class="url-box"><strong>ข้อความหน่วยจัดบริการ (Plain Text)</strong><br/><a href="${esc(unitsTxtUrl)}">${esc(unitsTxtUrl)}</a></div>
            </div>
            <div>
              <h2>ทดสอบค้นหาคำตอบสำหรับ LINE OA</h2>
              <p class="muted" style="margin:6px 0 10px">ลองพิมพ์ <code>03968</code>, <code>J0971</code> หรือชื่อตำบล/อำเภอ</p>
              <input type="search" id="lineInput" value="03968" style="width:100%;padding:8px 10px;border:1px solid #d6d3d1;border-radius:7px;font-family:inherit;font-size:13px" />
              <div id="lineOutput" style="margin-top:12px;display:grid;gap:8px"></div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer>
      <a href="${esc(homeHref)}">กลับหน้าหลัก ShortKB</a> · <a href="${esc(baseUrl ? `${baseUrl}/sitemap.xml` : '../sitemap.xml')}">sitemap.xml</a> · <a href="${esc(apiUrl)}">care-plan-api.json</a>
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
        var panelApi = document.getElementById('panelApi');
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
          Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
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
          filterBar.style.display = state.tab === 'api' ? 'none' : 'grid';
          panelFunds.style.display = state.tab === 'funds' ? 'block' : 'none';
          panelUnits.style.display = state.tab === 'units' ? 'block' : 'none';
          panelApi.style.display = state.tab === 'api' ? 'block' : 'none';
          if (state.tab === 'api') { matchCount.textContent = 'พร้อมเชื่อม LINE OA & AI Agent'; renderLinePreview(); return; }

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

        function renderLinePreview() {
          var q = (document.getElementById('lineInput').value || '').trim().toLowerCase();
          var out = document.getElementById('lineOutput');
          if (!q) { out.innerHTML = '<div class="muted">พิมพ์คำค้นเพื่อดูตัวอย่างคำตอบ</div>'; return; }
          var html = '';
          var hits = 0;
          for (var i = 0; i < unitRows.length && hits < 3; i++) {
            if (unitTexts[i].indexOf(q) !== -1) {
              var c = unitRows[i].children;
              html += '<div class="card" style="padding:12px;font-size:13px"><strong>หน่วยจัดบริการ <span class="mono">' + c[0].textContent + '</span> ' + c[1].textContent + '</strong><div class="muted">' + c[2].textContent + ' · กองทุน ' + c[3].textContent + ' (' + c[4].textContent + ')</div><div style="margin-top:4px;font-weight:600">' + c[5].textContent + '</div></div>';
              hits++;
            }
          }
          var fhits = 0;
          for (var j = 0; j < fundRows.length && fhits < 3; j++) {
            if (fundTexts[j].indexOf(q) !== -1) {
              var fc = fundRows[j].children;
              html += '<div class="card" style="padding:12px;font-size:13px"><strong>กองทุน <span class="mono">' + fc[0].textContent + '</span> ' + fc[1].textContent + '</strong><div class="muted">' + fc[2].textContent + '</div><div style="margin-top:4px;font-weight:600">' + fc[3].textContent + '</div></div>';
              fhits++;
            }
          }
          out.innerHTML = html || '<div class="muted">ไม่พบข้อมูลสำหรับคำค้นนี้</div>';
        }

        Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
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
        btnAllProv.addEventListener('click', function () { state.prov = ''; state.dist = ''; provSelect.value = ''; state.page = 1; populateDistricts(); render(); });
        qInput.addEventListener('input', function () { state.q = qInput.value; state.page = 1; render(); });
        provSelect.addEventListener('change', function () { state.prov = provSelect.value; state.dist = ''; state.page = 1; populateDistricts(); render(); });
        distSelect.addEventListener('change', function () { state.dist = distSelect.value; state.page = 1; render(); });
        catSelect.addEventListener('change', function () { state.cat = catSelect.value; state.page = 1; render(); });
        affSelect.addEventListener('change', function () { state.aff = affSelect.value; state.page = 1; render(); });
        btnReset.addEventListener('click', function () {
          state.q = ''; state.prov = ''; state.dist = ''; state.cat = ''; state.aff = ''; state.page = 1;
          qInput.value = ''; provSelect.value = ''; catSelect.value = ''; affSelect.value = '';
          populateDistricts(); render();
        });
        document.getElementById('lineInput').addEventListener('input', renderLinePreview);
        document.getElementById('btnExportCsv').addEventListener('click', function () {
          var isUnits = state.tab === 'units';
          var matched = getFiltered(isUnits);
          var headers = isUnits
            ? ['รหัสหน่วยจัดบริการ', 'ชื่อหน่วยบริการ', 'สังกัด', 'รหัสกองทุน', 'พื้นที่', 'สถานะ']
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

        populateDistricts();
        render();
      })();
    </script>
  </body>
</html>
`;
}
