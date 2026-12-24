interface WatchlistStaticConfig {
  projectId: string;
  firestoreDatabaseId: string;
  baseUrl: string;
  bingSiteAuth: string;
}

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderWatchlistStaticHtml(cfg: WatchlistStaticConfig): string {
  const { projectId, firestoreDatabaseId, baseUrl, bingSiteAuth } = cfg;
  const canonicalUrl = baseUrl ? `${baseUrl}/care-plan-watchlist/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const carePlanHref = baseUrl ? `${baseUrl}/care-plan/` : '../care-plan/';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const apiJsonHref = baseUrl ? `${baseUrl}/care-plan-api.json` : '../care-plan-api.json';
  const title = 'บัญชีเร่งรัด LTC รายกองทุน (LTC Priority Watchlist) — NHSO9 Knowledge';
  const desc =
    'บันทึกและติดตามกองทุน LTC ที่ต้องเร่งรัดระดับเขต โดย สปสช. เขต 9 นครราชสีมา ระบุผู้รับผิดชอบ ปัญหา และกำหนดวันแก้ไขได้ทันทีโดยไม่ต้องเข้าสู่ระบบ';

  const runtimeConfig = JSON.stringify({
    projectId,
    databaseId: firestoreDatabaseId,
    apiJsonUrl: apiJsonHref,
  }).replace(/</g, '\\u003c');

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
<meta property="og:type" content="website" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
${canonicalUrl ? `<meta property="og:url" content="${esc(canonicalUrl)}" />` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
<style>
*{box-sizing:border-box}
body{margin:0;font-family:"IBM Plex Sans Thai",system-ui,-apple-system,sans-serif;background:#faf9f6;color:#1c1917;line-height:1.55}
.mono{font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
.muted{color:#57534e;font-size:12px}
.topbar{background:#fff;border-bottom:1px solid #e7e5e4}
.topbar-in{max-width:1440px;margin:0 auto;padding:0 24px;height:60px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.brand{font-size:18px;font-weight:700;color:#0c0a09;text-decoration:none;white-space:nowrap}
.topnav{display:flex;gap:18px;font-size:14px;flex-wrap:wrap}
.topnav a{color:#57534e;text-decoration:none;white-space:nowrap}
.topnav a:hover,.topnav a.active{color:#1d4ed8;font-weight:600}
.wrap{max-width:1440px;margin:0 auto;padding:28px 24px 56px;display:grid;gap:20px}
.hero{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:1px solid #e7e5e4;padding-bottom:20px}
h1{font-size:clamp(22px,3vw,30px);margin:6px 0 8px;line-height:1.25}
h2{font-size:16px;margin:0}
.kicker{font-size:12px;color:#57534e;margin:0}
.kicker a{color:#1d4ed8;text-decoration:none}
.kicker a:hover{text-decoration:underline}
.btn{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;font-size:13px;font-weight:600;border-radius:8px;border:1px solid #d6d3d1;background:#fff;color:#1c1917;cursor:pointer;text-decoration:none;white-space:nowrap;font-family:inherit}
.btn:hover{background:#f5f5f4}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:#1d4ed8;border-color:#1d4ed8;color:#fff}
.btn-primary:hover{background:#1e40af}
.btn-soft{background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8}
.btn-soft:hover{background:#dbeafe}
.btn-sm{padding:5px 10px;font-size:12px}
.kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.card{background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:20px}
.kpi-num{font-size:30px;font-weight:700;margin:6px 0 4px}
.summary-bar{display:grid;gap:16px}
.summary-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px}
.summary-prog{flex:1;min-width:260px;display:grid;gap:8px}
.summary-prog-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px}
.prog-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:12px}
.leg-btn{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;padding:0;cursor:pointer;font-family:inherit;font-size:12px;color:#44403c}
.leg-btn:hover,.leg-btn.active{text-decoration:underline;font-weight:700}
.dot{width:10px;height:10px;border-radius:2px;display:inline-block}
.prog-track{height:12px;width:100%;background:#f5f5f4;border-radius:999px;overflow:hidden;display:flex}
.prog-seg{height:100%;transition:width .25s ease}
.summary-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px 14px;font-size:12px;border-left:1px solid #e7e5e4;padding-left:18px}
.prov-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding-top:14px;border-top:1px solid #f5f5f4}
.prov-tile{text-align:left;border:1px solid #e7e5e4;background:#fafaf9;border-radius:8px;padding:10px 12px;cursor:pointer;font-family:inherit;color:#1c1917;transition:background .15s,border-color .15s}
.prov-tile:hover{background:#f5f5f4;border-color:#d6d3d1}
.prov-tile.active{background:#eff6ff;border-color:#60a5fa;box-shadow:0 0 0 1px #93c5fd}
.prov-tile-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.prov-tile-sub{margin-top:4px;display:flex;flex-wrap:wrap;gap:2px 10px;font-size:11px;color:#57534e}
.banner{padding:12px 16px;border-radius:10px;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.banner-ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}
.banner-err{background:#fff1f2;border:1px solid #fecdd3;color:#9f1239}
.banner-warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e}
.form-card{border-color:#bfdbfe;overflow:hidden;padding:0}
.form-head{padding:14px 20px;background:#eff6ff;border-bottom:1px solid #dbeafe;display:flex;justify-content:space-between;align-items:center;gap:12px}
.form-body{padding:20px;display:grid;gap:16px}
.lookup-box{position:relative;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;padding:12px 14px}
.suggest{position:absolute;left:14px;right:14px;top:calc(100% - 6px);z-index:20;background:#fff;border:1px solid #d6d3d1;border-radius:8px;box-shadow:0 10px 24px rgba(0,0,0,.08);list-style:none;padding:0;margin:0;max-height:260px;overflow-y:auto}
.suggest li button{width:100%;text-align:left;background:transparent;border:0;border-bottom:1px solid #f5f5f4;padding:10px 12px;cursor:pointer;font-family:inherit;color:#1c1917}
.suggest li button:hover{background:#eff6ff}
.grid-form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.span-2{grid-column:span 2}
.span-3{grid-column:span 3}
label{display:block;font-size:12px;font-weight:600;color:#44403c;margin-bottom:4px}
.req{color:#e11d48}
input[type=text],input[type=date],select,textarea{width:100%;padding:8px 10px;font-size:13px;border:1px solid #d6d3d1;border-radius:7px;background:#fff;font-family:inherit;color:#1c1917}
input:disabled{background:#f5f5f4;color:#57534e}
textarea{resize:vertical;min-height:76px}
.lock-card{background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:14px 16px;display:grid;gap:10px}
.lock-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 14px;font-size:13px}
.lock-grid dt{font-size:11px;color:#57534e}
.lock-grid dd{margin:2px 0 0;font-weight:600;color:#1c1917}
.form-foot{display:flex;justify-content:flex-end;gap:8px;padding-top:12px;border-top:1px solid #f5f5f4}
.table-card{padding:0;overflow:hidden}
.filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr auto;gap:10px;padding:14px 20px;background:#fafaf9;border-bottom:1px solid #e7e5e4;align-items:center}
.table-meta{padding:10px 20px;border-bottom:1px solid #f5f5f4;font-size:12px;color:#57534e;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
.table-wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px;min-width:1100px}
th,td{border-bottom:1px solid #e7e5e4;padding:10px 12px;text-align:left;vertical-align:top}
thead th{background:#fafaf9;font-size:12px;font-weight:600;color:#44403c;white-space:nowrap}
tbody tr:hover td{background:#fafaf9}
.badge{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:6px;font-size:12px;font-weight:600;border:1px solid transparent;white-space:nowrap}
.p-critical{background:#fff1f2;color:#9f1239;border-color:#fecdd3}
.p-high{background:#fffbeb;color:#92400e;border-color:#fde68a}
.p-normal{background:#f5f5f4;color:#44403c;border-color:#e7e5e4}
.st-sel{width:auto;padding:4px 8px;font-size:12px;font-weight:600;border-radius:6px;cursor:pointer}
.s-pending{background:#fff7ed;color:#9a3412;border-color:#fed7aa}
.s-in_progress{background:#f0f9ff;color:#075985;border-color:#bae6fd}
.s-resolved{background:#ecfdf5;color:#065f46;border-color:#a7f3d0}
.overdue{color:#be123c;font-weight:600}
.empty{padding:44px 20px;text-align:center;color:#57534e}
footer{font-size:12px;color:#57534e;max-width:1440px;margin:0 auto;padding:0 24px 36px}
footer a{color:#1d4ed8;text-decoration:none}
@media (max-width:960px){
  .kpi-grid,.grid-form,.prov-strip{grid-template-columns:repeat(2,minmax(0,1fr))}
  .summary-meta{border-left:0;padding-left:0;border-top:1px solid #e7e5e4;padding-top:12px;width:100%}
  .span-3{grid-column:span 2}
  .filters{grid-template-columns:1fr 1fr}
}
@media (max-width:560px){
  .kpi-grid,.grid-form,.filters,.prov-strip{grid-template-columns:1fr}
  .span-2,.span-3{grid-column:span 1}
  .wrap,.topbar-in,footer{padding-left:14px;padding-right:14px}
}
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-in">
    <a class="brand" href="${esc(homeHref)}">NHSO9 Knowledge</a>
    <nav class="topnav" aria-label="เมนูหลัก">
      <a href="${esc(homeHref)}">คลังความรู้</a>
      <a href="${esc(carePlanHref)}">Care Plan เขต 9</a>
      <a href="${esc(canonicalUrl || './')}" class="active">บัญชีเร่งรัด (Watchlist)</a>
    </nav>
  </div>
</header>

<main class="wrap">
  <section class="hero">
    <div>
      <p class="kicker"><a href="${esc(carePlanHref)}">← Care Plan เขต 9</a> · สปสช. เขต 9 นครราชสีมา · <strong style="color:#065f46">บันทึกข้อมูลได้ทันทีโดยไม่ต้องเข้าสู่ระบบ</strong></p>
      <h1>บัญชีเร่งรัด LTC รายกองทุน (LTC Priority Watchlist)</h1>
      <p class="muted" style="font-size:14px;margin:0">ระบุรหัสกองทุน ชื่อ อปท. อำเภอ จังหวัด สถานะ Care Plan ผู้รับผิดชอบ ปัญหา และกำหนดวันแก้ไข พร้อมบันทึกรวมในฐานข้อมูลกลาง</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46" id="btnSyncDash">อัปเดตสถานะจาก Dashboard</button>
      <button type="button" class="btn" id="btnExport">ส่งออก CSV</button>
      <button type="button" class="btn" style="background:#ea580c;border-color:#ea580c;color:#fff" id="btnNew">+ เพิ่มกองทุนเร่งรัด</button>
    </div>
  </section>

  <div id="noticeBox" class="banner banner-ok" style="display:none" role="status"></div>
  <div id="errorBox" class="banner banner-err" style="display:none" role="alert"></div>

  <section class="kpi-grid" aria-label="สรุปบัญชีเร่งรัด">
    <div class="card"><div class="muted">กองทุนในบัญชีเร่งรัด</div><div class="kpi-num mono" id="kpiTotal">0</div><div class="muted" id="kpiActive">กำลังติดตาม 0 กองทุน</div></div>
    <div class="card"><div class="muted" style="color:#9f1239;font-weight:600">เร่งด่วนมาก (ยังไม่ปิดงาน)</div><div class="kpi-num mono" id="kpiCritical">0</div><div class="muted">ต้องเร่งรัดเป็นลำดับแรก</div></div>
    <div class="card"><div class="muted" style="color:#92400e;font-weight:600">เลยกำหนดวันแก้ไข</div><div class="kpi-num mono" id="kpiOverdue">0</div><div class="muted"><button type="button" id="btnOverdueFilter" style="border:0;background:transparent;color:#1d4ed8;padding:0;cursor:pointer;font-family:inherit;font-size:12px">กรองเฉพาะเลยกำหนด</button></div></div>
    <div class="card"><div class="muted" style="color:#065f46;font-weight:600">แก้ไขเสร็จสิ้น</div><div class="kpi-num mono" id="kpiResolved">0</div><div class="muted" id="kpiResolvedPct">0% ของรายการทั้งหมด</div></div>
  </section>

  <section class="card summary-bar" aria-label="แถบสรุปข้อมูลแยกตามสถานะและจังหวัด">
    <div class="summary-top">
      <div class="summary-prog">
        <div class="summary-prog-head">
          <h2 style="font-size:14px">ความคืบหน้าการติดตามผล</h2>
          <div class="prog-legend">
            <button type="button" class="leg-btn" id="legPending"><span class="dot" style="background:#f97316"></span>รอติดตาม <span class="mono" style="font-weight:600" id="sumPending">0</span></button>
            <button type="button" class="leg-btn" id="legProgress"><span class="dot" style="background:#0ea5e9"></span>กำลังดำเนินการ <span class="mono" style="font-weight:600" id="sumInProgress">0</span></button>
            <button type="button" class="leg-btn" id="legResolved"><span class="dot" style="background:#059669"></span>แก้ไขเสร็จสิ้น <span class="mono" style="font-weight:600" id="sumResolved">0</span></button>
          </div>
        </div>
        <div class="prog-track">
          <div class="prog-seg" id="barResolved" style="background:#059669;width:0%"></div>
          <div class="prog-seg" id="barProgress" style="background:#0ea5e9;width:0%"></div>
          <div class="prog-seg" id="barPending" style="background:#f97316;width:0%"></div>
        </div>
      </div>
      <div class="summary-meta">
        <button type="button" class="leg-btn" id="priCritBtn" style="color:#9f1239">เร่งด่วนมาก <span class="mono" style="font-weight:600" id="sumPCrit">0</span></button>
        <button type="button" class="leg-btn" id="priHighBtn" style="color:#92400e">เร่งด่วนสูง <span class="mono" style="font-weight:600" id="sumPHigh">0</span></button>
        <button type="button" class="leg-btn" id="priNormBtn" style="color:#57534e">ติดตามปกติ <span class="mono" style="font-weight:600" id="sumPNorm">0</span></button>
        <span style="color:#d6d3d1">|</span>
        <span style="color:#57534e">ยังไม่ระบุผู้รับผิดชอบ <strong class="mono" style="color:#1c1917" id="sumUnassigned">0</strong></span>
        <span style="color:#065f46">อนุมัติ CP บน Dashboard <strong class="mono" id="sumApprovedDash">0</strong></span>
      </div>
    </div>
    <div class="prov-strip" id="provStrip"></div>
  </section>

  <section class="card form-card" id="formCard" style="display:none">
    <div class="form-head">
      <div>
        <h2 id="formTitle">เพิ่มกองทุนเข้าบัญชีเร่งรัด LTC</h2>
        <p class="muted" style="margin:2px 0 0">กรุณาไม่กรอกข้อมูลส่วนบุคคลของผู้ป่วย (ชื่อผู้ป่วย เลขบัตรประชาชน หรือเบอร์โทรส่วนตัว)</p>
      </div>
      <button type="button" class="btn btn-sm" id="btnCloseForm">ปิด</button>
    </div>
    <form class="form-body" id="wlForm">
      <div class="lookup-box" id="lookupWrap">
        <label for="catalogLookup">ดึงข้อมูลอัตโนมัติจากแดชบอร์ด Care Plan (ค้นหารหัสกองทุน ชื่อ อปท. หรืออำเภอ)</label>
        <input type="text" id="catalogLookup" placeholder="เช่น J0971, เทศบาล, ปากช่อง..." autocomplete="off" />
        <ul class="suggest" id="suggestList" style="display:none"></ul>
      </div>
      <div id="dupWarn" class="banner banner-warn" style="display:none"></div>
      <div id="formErr" class="banner banner-err" style="display:none"></div>
      <div class="lock-card" id="lockCard" style="display:none">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <strong style="font-size:12px;color:#44403c">ข้อมูลอ้างอิงจากแดชบอร์ด Care Plan (แก้ไขไม่ได้)</strong>
          <button type="button" id="btnUnlockDash" style="display:none;border:0;background:transparent;color:#1d4ed8;font-size:12px;cursor:pointer;font-family:inherit;padding:0">เปลี่ยนกองทุน</button>
        </div>
        <dl class="lock-grid">
          <div><dt>รหัสกองทุน</dt><dd class="mono" id="lCode">-</dd></div>
          <div class="span-3"><dt>ชื่อ อปท. / กองทุน</dt><dd id="lName">-</dd></div>
          <div><dt>จังหวัด</dt><dd id="lProv">-</dd></div>
          <div><dt>อำเภอ</dt><dd id="lDist">-</dd></div>
          <div class="span-2"><dt>สถานะ Care Plan (อัปเดตผ่านปุ่ม Dashboard)</dt><dd id="lCpStatus">-</dd></div>
        </dl>
      </div>
      <div class="grid-form" id="manualDashFields">
        <div>
          <label for="fCode">รหัสกองทุน <span class="req">*</span></label>
          <input type="text" id="fCode" class="mono" required maxlength="32" placeholder="เช่น J0971" />
        </div>
        <div class="span-3">
          <label for="fName">ชื่อ อปท. / กองทุน <span class="req">*</span></label>
          <input type="text" id="fName" required maxlength="160" placeholder="เช่น กองทุนหลักประกันสุขภาพ อบต. ..." />
        </div>
        <div>
          <label for="fProvince">จังหวัด <span class="req">*</span></label>
          <select id="fProvince" required>
            <option value="ชัยภูมิ">ชัยภูมิ</option>
            <option value="นครราชสีมา" selected>นครราชสีมา</option>
            <option value="บุรีรัมย์">บุรีรัมย์</option>
            <option value="สุรินทร์">สุรินทร์</option>
          </select>
        </div>
        <div>
          <label for="fDistrict">อำเภอ <span class="req">*</span></label>
          <input type="text" id="fDistrict" required maxlength="80" placeholder="เช่น เมืองนครราชสีมา" />
        </div>
        <div class="span-2">
          <label for="fCareStatus">สถานะ Care Plan <span class="req">*</span></label>
          <input type="text" id="fCareStatus" list="cpStatusList" required maxlength="160" value="ขาดดำเนินการต่อเนื่อง" />
          <datalist id="cpStatusList">
            <option value="ขาดดำเนินการต่อเนื่อง"></option>
            <option value="ขาดดำเนินการ 2568–2570"></option>
            <option value="CP ปี 2568 (สิ้นสุด 2569)"></option>
            <option value="อนุมัติ CP ปี 2569"></option>
            <option value="อนุมัติ CP ปี 2570"></option>
            <option value="รอคณะกรรมการกองทุนอนุมัติ"></option>
            <option value="อื่น ๆ"></option>
          </datalist>
        </div>
      </div>
      <div class="grid-form">
        <div>
          <label for="fPriority">ระดับความเร่งด่วน</label>
          <select id="fPriority">
            <option value="critical">เร่งด่วนมาก</option>
            <option value="high">เร่งด่วนสูง</option>
            <option value="normal">ติดตามปกติ</option>
          </select>
        </div>
        <div>
          <label for="fStatus">สถานะการเร่งรัด</label>
          <select id="fStatus">
            <option value="pending">รอติดตาม</option>
            <option value="in_progress">กำลังดำเนินการ</option>
            <option value="resolved">แก้ไขเสร็จสิ้น</option>
          </select>
        </div>
        <div>
          <label for="fOwner">ผู้รับผิดชอบ</label>
          <input type="text" id="fOwner" maxlength="120" placeholder="ชื่อทีม / เจ้าหน้าที่ผู้ประสาน" />
        </div>
        <div>
          <label for="fDueDate">กำหนดวันแก้ไข</label>
          <input type="date" id="fDueDate" />
        </div>
        <div class="span-2">
          <label for="fIssue">ปัญหา / สาเหตุที่ต้องเร่งรัด</label>
          <textarea id="fIssue" maxlength="1000" placeholder="เช่น ยังไม่ต่ออายุข้อตกลง, ไม่มี Care Manager ประจำพื้นที่..."></textarea>
        </div>
        <div class="span-2">
          <label for="fNote">แนวทางแก้ไข / ความคืบหน้าล่าสุด</label>
          <textarea id="fNote" maxlength="1000" placeholder="เช่น ประสาน สสอ. นัดประชุมร่วม อปท. แล้ว..."></textarea>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn" id="btnCancelForm">ยกเลิก</button>
        <button type="submit" class="btn btn-primary" id="btnSave">บันทึกเข้าบัญชีเร่งรัด</button>
      </div>
    </form>
  </section>

  <section class="card table-card">
    <div class="filters">
      <input type="text" id="fltSearch" placeholder="ค้นหารหัสกองทุน, ชื่อ อปท., อำเภอ, ผู้รับผิดชอบ, ปัญหา..." />
      <select id="fltProv">
        <option value="">ทุกจังหวัด</option>
        <option value="ชัยภูมิ">ชัยภูมิ</option>
        <option value="นครราชสีมา">นครราชสีมา</option>
        <option value="บุรีรัมย์">บุรีรัมย์</option>
        <option value="สุรินทร์">สุรินทร์</option>
      </select>
      <select id="fltStatus">
        <option value="">ทุกสถานะติดตาม</option>
        <option value="pending">รอติดตาม</option>
        <option value="in_progress">กำลังดำเนินการ</option>
        <option value="resolved">แก้ไขเสร็จสิ้น</option>
      </select>
      <select id="fltPriority">
        <option value="">ทุกระดับความเร่งด่วน</option>
        <option value="critical">เร่งด่วนมาก</option>
        <option value="high">เร่งด่วนสูง</option>
        <option value="normal">ติดตามปกติ</option>
      </select>
      <div style="display:flex;align-items:center;gap:10px;white-space:nowrap">
        <label style="display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-weight:500"><input type="checkbox" id="fltOverdue" style="width:auto" /> เลยกำหนด</label>
        <button type="button" class="btn btn-sm" id="btnResetFilters">ล้าง</button>
      </div>
    </div>
    <div class="table-meta">
      <span id="countText">กำลังโหลดข้อมูล...</span>
      <span>แก้ไขและอัปเดตสถานะได้ทันที · การลบรายการสงวนไว้สำหรับผู้ดูแลระบบ</span>
    </div>
    <div class="table-wrap">
      <table aria-label="ตารางบัญชีเร่งรัด LTC รายกองทุน">
        <thead>
          <tr>
            <th>รหัสกองทุน</th>
            <th>ชื่อ อปท. / พื้นที่</th>
            <th>สถานะ Care Plan</th>
            <th>ความเร่งด่วน</th>
            <th>สถานะติดตาม</th>
            <th>ผู้รับผิดชอบ</th>
            <th>ปัญหา / แนวทางแก้ไข</th>
            <th>กำหนดวันแก้ไข</th>
            <th style="text-align:right">จัดการ</th>
          </tr>
        </thead>
        <tbody id="tbody"></tbody>
      </table>
      <div id="emptyBox" class="empty" style="display:none"></div>
    </div>
  </section>
</main>

<footer>
  <a href="${esc(carePlanHref)}">กลับหน้าแดชบอร์ด Care Plan เขต 9</a> · <a href="${esc(homeHref)}">หน้าหลัก NHSO9 Knowledge</a>
</footer>

<script>
(function(){
  var CFG = ${runtimeConfig};
  var DB_ROOT = 'projects/' + CFG.projectId + '/databases/' + CFG.databaseId + '/documents';
  var BASE = 'https://firestore.googleapis.com/v1/' + DB_ROOT;
  var COLLECTION = 'ltc_watchlist';
  var PROVINCES = ['ชัยภูมิ','นครราชสีมา','บุรีรัมย์','สุรินทร์'];
  var PRIORITY_LABEL = { critical: 'เร่งด่วนมาก', high: 'เร่งด่วนสูง', normal: 'ติดตามปกติ' };
  var STATUS_LABEL = { pending: 'รอติดตาม', in_progress: 'กำลังดำเนินการ', resolved: 'แก้ไขเสร็จสิ้น' };

  var entries = [];
  var catalog = [];
  var editingCode = null;
  var lockedByDash = false;
  var prefillHandled = false;

  var $ = function(id){ return document.getElementById(id); };
  function normCode(s){ return String(s||'').trim().toUpperCase().replace(/[^A-Za-z0-9_-]+/g,'').slice(0,32); }
  function todayIso(){
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function isOverdue(e){ return Boolean(e.dueDate && e.followUpStatus !== 'resolved' && e.dueDate < todayIso()); }
  function fmtDate(s){
    if(!s || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return '-';
    var p = s.split('-').map(Number);
    return new Date(p[0],p[1]-1,p[2]).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});
  }
  function fmtDateTime(iso){
    if(!iso) return '-';
    var d = new Date(iso);
    if(isNaN(d.getTime())) return '-';
    return d.toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'});
  }
  function showNotice(msg){
    var el = $('noticeBox');
    el.textContent = msg;
    el.style.display = 'flex';
    $('errorBox').style.display = 'none';
  }
  function showError(msg){
    var el = $('errorBox');
    el.textContent = msg;
    el.style.display = 'flex';
  }
  function parseVal(v){
    if(!v) return '';
    if('stringValue' in v) return v.stringValue;
    if('timestampValue' in v) return v.timestampValue;
    return '';
  }
  function parseDoc(doc){
    if(!doc || !doc.fields) return null;
    var f = doc.fields;
    return {
      fundCode: String(parseVal(f.fundCode) || (doc.name||'').split('/').pop() || ''),
      fundName: String(parseVal(f.fundName) || ''),
      district: String(parseVal(f.district) || ''),
      province: String(parseVal(f.province) || 'นครราชสีมา'),
      carePlanStatus: String(parseVal(f.carePlanStatus) || ''),
      priority: String(parseVal(f.priority) || 'high'),
      followUpStatus: String(parseVal(f.followUpStatus) || 'pending'),
      ownerName: String(parseVal(f.ownerName) || ''),
      issue: String(parseVal(f.issue) || ''),
      resolutionNote: String(parseVal(f.resolutionNote) || ''),
      dueDate: String(parseVal(f.dueDate) || ''),
      createdAt: String(parseVal(f.createdAt) || ''),
      updatedAt: String(parseVal(f.updatedAt) || '')
    };
  }
  function statusShort(cat, raw){
    if(cat==='approved_2570') return 'อนุมัติ CP ปี 2570';
    if(cat==='approved_2569') return 'อนุมัติ CP ปี 2569';
    if(cat==='ending_2569') return 'CP ปี 2568 (สิ้นสุด 2569)';
    if(cat==='inactive_continuous') return 'ขาดดำเนินการต่อเนื่อง';
    if(cat==='inactive_2568_2570') return 'ขาดดำเนินการ 2568–2570';
    return raw || 'อื่น ๆ';
  }

  async function loadEntries(){
    $('countText').textContent = 'กำลังโหลดข้อมูล...';
    try{
      var res = await fetch(BASE + ':runQuery', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: COLLECTION }],
            orderBy: [{ field: { fieldPath: 'updatedAt' }, direction: 'DESCENDING' }],
            limit: 500
          }
        })
      });
      if(!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      entries = [];
      for(var i=0;i<rows.length;i++){
        if(rows[i].document){
          var p = parseDoc(rows[i].document);
          if(p && p.fundCode) entries.push(p);
        }
      }
      render();
      maybePrefillFromQuery();
    }catch(err){
      $('countText').textContent = 'โหลดข้อมูลไม่สำเร็จ';
      showError('ไม่สามารถโหลดบัญชีเร่งรัดได้ กรุณาลองกดรีเฟรชอีกครั้ง');
    }
  }

  async function saveEntry(payload){
    var code = normCode(payload.fundCode);
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(code)) throw new Error('รหัสกองทุนต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง (-) หรือขีดล่าง (_)');
    var fundName = String(payload.fundName||'').trim().slice(0,160);
    var district = String(payload.district||'').trim().replace(/^อ\\.\\s*/,'').replace(/^อำเภอ\\s*/,'').slice(0,80);
    var province = String(payload.province||'').trim();
    var carePlanStatus = String(payload.carePlanStatus||'').trim().slice(0,160);
    var priority = (payload.priority in PRIORITY_LABEL) ? payload.priority : 'high';
    var followUpStatus = (payload.followUpStatus in STATUS_LABEL) ? payload.followUpStatus : 'pending';
    var ownerName = String(payload.ownerName||'').trim().slice(0,120);
    var issue = String(payload.issue||'').trim().slice(0,1000);
    var resolutionNote = String(payload.resolutionNote||'').trim().slice(0,1000);
    var dueDate = String(payload.dueDate||'').trim();
    if(!fundName) throw new Error('กรุณากรอกชื่อ อปท. / กองทุน');
    if(!district) throw new Error('กรุณากรอกอำเภอ');
    if(PROVINCES.indexOf(province) === -1) throw new Error('กรุณาเลือกจังหวัดในเขต 9');
    if(!carePlanStatus) throw new Error('กรุณาระบุสถานะ Care Plan');
    if(dueDate && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dueDate)) throw new Error('รูปแบบวันที่ไม่ถูกต้อง');

    var docUrl = BASE + '/' + COLLECTION + '/' + encodeURIComponent(code);
    var docName = DB_ROOT + '/' + COLLECTION + '/' + code;
    var exists = Boolean(editingCode);
    if(!exists){
      var checkRes = await fetch(docUrl);
      exists = checkRes.ok;
    }

    var fieldTransforms = [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }];
    var writeOp = {};
    if(exists){
      // Update ONLY staff tracking fields; never alter Dashboard reference fields on edit.
      var trackFields = {
        priority: { stringValue: priority },
        followUpStatus: { stringValue: followUpStatus },
        ownerName: { stringValue: ownerName },
        issue: { stringValue: issue },
        resolutionNote: { stringValue: resolutionNote },
        dueDate: { stringValue: dueDate }
      };
      writeOp = {
        update: { name: docName, fields: trackFields },
        updateMask: { fieldPaths: Object.keys(trackFields) },
        updateTransforms: fieldTransforms
      };
    } else {
      var allFields = {
        fundCode: { stringValue: code },
        fundName: { stringValue: fundName },
        district: { stringValue: district },
        province: { stringValue: province },
        carePlanStatus: { stringValue: carePlanStatus },
        priority: { stringValue: priority },
        followUpStatus: { stringValue: followUpStatus },
        ownerName: { stringValue: ownerName },
        issue: { stringValue: issue },
        resolutionNote: { stringValue: resolutionNote },
        dueDate: { stringValue: dueDate }
      };
      fieldTransforms.unshift({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
      writeOp = {
        update: { name: docName, fields: allFields },
        updateTransforms: fieldTransforms
      };
    }

    var commitRes = await fetch(BASE + ':commit', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ writes: [writeOp] })
    });
    if(!commitRes.ok){
      throw new Error('บันทึกข้อมูลไม่สำเร็จ กรุณาตรวจสอบค่าที่กรอกแล้วลองใหม่อีกครั้ง');
    }
    return { code: code, fundName: fundName, mode: exists ? 'updated' : 'created' };
  }

  async function syncFromDashboard(){
    if(!entries.length) return;
    var btn = $('btnSyncDash');
    btn.disabled = true;
    btn.textContent = 'กำลังอัปเดต...';
    try{
      var sep = CFG.apiJsonUrl.indexOf('?') >= 0 ? '&' : '?';
      var res = await fetch(CFG.apiJsonUrl + sep + 't=' + Date.now());
      if(!res.ok) throw new Error('โหลดข้อมูลแดชบอร์ดไม่สำเร็จ');
      var json = await res.json();
      if(!json || !Array.isArray(json.funds)) throw new Error('ไม่พบรายการกองทุนจากแดชบอร์ด');
      catalog = json.funds;
      var byCode = {};
      json.funds.forEach(function(f){
        var c = normCode(f.fundCode);
        if(c) byCode[c] = f;
      });
      var writes = [];
      var approvedCount = 0;
      entries.forEach(function(e){
        var match = byCode[normCode(e.fundCode)];
        if(!match) return;
        var nextName = String(match.fundName||'').trim().slice(0,160) || e.fundName;
        var nextDist = String(match.district||'').trim().replace(/^อ\\.\\s*/,'').replace(/^อำเภอ\\s*/,'').slice(0,80) || e.district;
        var nextProv = PROVINCES.indexOf(match.province) >= 0 ? match.province : e.province;
        var nextStatus = statusShort(match.statusCategory, match.status);
        if(match.statusCategory === 'approved_2569' || match.statusCategory === 'approved_2570') approvedCount++;
        if(nextName !== e.fundName || nextDist !== e.district || nextProv !== e.province || nextStatus !== e.carePlanStatus){
          writes.push({
            update: {
              name: DB_ROOT + '/' + COLLECTION + '/' + normCode(e.fundCode),
              fields: {
                fundName: { stringValue: nextName },
                district: { stringValue: nextDist },
                province: { stringValue: nextProv },
                carePlanStatus: { stringValue: nextStatus }
              }
            },
            updateMask: { fieldPaths: ['fundName','district','province','carePlanStatus'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
          });
        }
      });
      for(var i=0;i<writes.length;i+=50){
        var cRes = await fetch(BASE + ':commit', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ writes: writes.slice(i, i+50) })
        });
        if(!cRes.ok) throw new Error('บันทึกสถานะจากแดชบอร์ดไม่สำเร็จ');
      }
      await loadEntries();
      if(writes.length === 0){
        showNotice('ตรวจสอบ ' + entries.length + ' กองทุนเทียบกับแดชบอร์ดล่าสุดแล้ว (ข้อมูลตรงกันทั้งหมด' + (approvedCount ? ' · มี ' + approvedCount + ' กองทุนที่อนุมัติ Care Plan แล้ว' : '') + ')');
      } else {
        showNotice('อัปเดตสถานะจากแดชบอร์ดเรียบร้อย ' + writes.length + ' กองทุน (จาก ' + entries.length + ' กองทุน' + (approvedCount ? ' · พบอนุมัติ Care Plan แล้ว ' + approvedCount + ' กองทุน' : '') + ')');
      }
    }catch(err){
      showError(err && err.message ? err.message : 'ไม่สามารถอัปเดตสถานะจากแดชบอร์ดได้');
    }finally{
      btn.disabled = false;
      btn.textContent = 'อัปเดตสถานะจาก Dashboard';
    }
  }

  async function quickStatus(code, nextStatus){
    var docName = DB_ROOT + '/' + COLLECTION + '/' + code;
    var res = await fetch(BASE + ':commit', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({
        writes: [{
          update: { name: docName, fields: { followUpStatus: { stringValue: nextStatus } } },
          updateMask: { fieldPaths: ['followUpStatus'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
        }]
      })
    });
    if(!res.ok) throw new Error('HTTP ' + res.status);
  }

  function setDashLockUi(locked, canUnlock){
    lockedByDash = locked;
    $('lockCard').style.display = locked ? 'grid' : 'none';
    $('manualDashFields').style.display = locked ? 'none' : 'grid';
    $('btnUnlockDash').style.display = (locked && canUnlock) ? 'inline' : 'none';
    ['fCode','fName','fProvince','fDistrict','fCareStatus'].forEach(function(id){
      var el = $(id);
      if(el) el.required = !locked;
    });
    if(locked){
      $('lCode').textContent = $('fCode').value || '-';
      $('lName').textContent = $('fName').value || '-';
      $('lProv').textContent = $('fProvince').value || '-';
      $('lDist').textContent = $('fDistrict').value || '-';
      $('lCpStatus').textContent = $('fCareStatus').value || '-';
    }
  }

  function openForm(entry){
    $('formErr').style.display = 'none';
    $('dupWarn').style.display = 'none';
    if(entry){
      editingCode = entry.fundCode;
      $('formTitle').textContent = 'แก้ไขข้อมูลการติดตามกองทุน ' + entry.fundCode;
      $('btnSave').textContent = 'บันทึกการแก้ไข';
      $('lookupWrap').style.display = 'none';
      $('fCode').value = entry.fundCode;
      $('fName').value = entry.fundName;
      $('fProvince').value = entry.province;
      $('fDistrict').value = entry.district;
      $('fCareStatus').value = entry.carePlanStatus;
      $('fPriority').value = entry.priority;
      $('fStatus').value = entry.followUpStatus;
      $('fOwner').value = entry.ownerName;
      $('fDueDate').value = entry.dueDate;
      $('fIssue').value = entry.issue;
      $('fNote').value = entry.resolutionNote;
      setDashLockUi(true, false);
    } else {
      editingCode = null;
      $('formTitle').textContent = 'เพิ่มกองทุนเข้าบัญชีเร่งรัด LTC';
      $('btnSave').textContent = 'บันทึกเข้าบัญชีเร่งรัด';
      $('lookupWrap').style.display = catalog.length ? 'block' : 'none';
      $('wlForm').reset();
      $('fProvince').value = 'นครราชสีมา';
      $('fCareStatus').value = 'ขาดดำเนินการต่อเนื่อง';
      $('fPriority').value = 'critical';
      $('fStatus').value = 'pending';
      setDashLockUi(false, false);
    }
    $('formCard').style.display = 'block';
    $('formCard').scrollIntoView({behavior:'smooth', block:'start'});
  }

  function getFiltered(){
    var q = $('fltSearch').value.trim().toLowerCase();
    var prov = $('fltProv').value;
    var st = $('fltStatus').value;
    var pr = $('fltPriority').value;
    var od = $('fltOverdue').checked;
    return entries.filter(function(e){
      if(prov && e.province !== prov) return false;
      if(st && e.followUpStatus !== st) return false;
      if(pr && e.priority !== pr) return false;
      if(od && !isOverdue(e)) return false;
      if(!q) return true;
      return (e.fundCode+' '+e.fundName+' '+e.district+' '+e.province+' '+e.carePlanStatus+' '+e.ownerName+' '+e.issue+' '+e.resolutionNote).toLowerCase().indexOf(q) >= 0;
    });
  }

  function render(){
    var total = entries.length;
    var active = 0, critical = 0, overdue = 0, resolved = 0;
    var pending = 0, inProgress = 0, pCrit = 0, pHigh = 0, pNorm = 0, unassigned = 0, approvedDash = 0;
    var provMap = {};
    PROVINCES.forEach(function(p){
      provMap[p] = { province: p, total: 0, criticalOpen: 0, highOpen: 0, resolved: 0, approvedDash: 0 };
    });
    entries.forEach(function(e){
      var isRes = e.followUpStatus === 'resolved';
      var isApp = Boolean(e.carePlanStatus && e.carePlanStatus.indexOf('อนุมัติ') === 0);
      if(isApp) approvedDash++;
      if(!isRes && !String(e.ownerName||'').trim()) unassigned++;
      if(isRes) resolved++;
      else {
        active++;
        if(e.followUpStatus === 'in_progress') inProgress++;
        else pending++;
        if(e.priority === 'critical') critical++;
        if(isOverdue(e)) overdue++;
      }
      if(e.priority === 'critical') pCrit++;
      else if(e.priority === 'high') pHigh++;
      else pNorm++;
      var b = provMap[e.province] || (provMap[e.province] = { province: e.province, total: 0, criticalOpen: 0, highOpen: 0, resolved: 0, approvedDash: 0 });
      b.total++;
      if(isRes) b.resolved++;
      else if(e.priority === 'critical') b.criticalOpen++;
      else if(e.priority === 'high') b.highOpen++;
      if(isApp) b.approvedDash++;
    });
    $('kpiTotal').textContent = total.toLocaleString();
    $('kpiActive').textContent = 'กำลังติดตาม ' + active.toLocaleString() + ' กองทุน';
    $('kpiCritical').textContent = critical.toLocaleString();
    $('kpiOverdue').textContent = overdue.toLocaleString();
    $('kpiResolved').textContent = resolved.toLocaleString();
    $('kpiResolvedPct').textContent = (total ? Math.round((resolved/total)*100) : 0) + '% ของรายการทั้งหมด';
    $('btnOverdueFilter').textContent = $('fltOverdue').checked ? 'แสดงทุกรายการ' : 'กรองเฉพาะเลยกำหนด';

    $('sumPending').textContent = pending.toLocaleString();
    $('sumInProgress').textContent = inProgress.toLocaleString();
    $('sumResolved').textContent = resolved.toLocaleString();
    $('sumPCrit').textContent = pCrit.toLocaleString();
    $('sumPHigh').textContent = pHigh.toLocaleString();
    $('sumPNorm').textContent = pNorm.toLocaleString();
    $('sumUnassigned').textContent = unassigned.toLocaleString();
    $('sumApprovedDash').textContent = approvedDash.toLocaleString();
    $('barResolved').style.width = (total ? (resolved/total)*100 : 0) + '%';
    $('barProgress').style.width = (total ? (inProgress/total)*100 : 0) + '%';
    $('barPending').style.width = (total ? (pending/total)*100 : 0) + '%';

    var curSt = $('fltStatus').value;
    var curPr = $('fltPriority').value;
    var curProv = $('fltProv').value;
    $('legPending').classList.toggle('active', curSt === 'pending');
    $('legProgress').classList.toggle('active', curSt === 'in_progress');
    $('legResolved').classList.toggle('active', curSt === 'resolved');
    $('priCritBtn').classList.toggle('active', curPr === 'critical');
    $('priHighBtn').classList.toggle('active', curPr === 'high');
    $('priNormBtn').classList.toggle('active', curPr === 'normal');

    var pStrip = $('provStrip');
    pStrip.innerHTML = '';
    Object.keys(provMap).forEach(function(pk){
      var pv = provMap[pk];
      var pct = pv.total ? Math.round((pv.resolved/pv.total)*100) : 0;
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'prov-tile' + (curProv === pv.province ? ' active' : '');
      tile.addEventListener('click', function(){
        $('fltProv').value = ($('fltProv').value === pv.province) ? '' : pv.province;
        render();
      });
      var top = document.createElement('div');
      top.className = 'prov-tile-top';
      var nm = document.createElement('span');
      nm.style.fontWeight = '600';
      nm.style.fontSize = '13px';
      nm.textContent = 'จ.' + pv.province;
      var cnt = document.createElement('span');
      cnt.className = 'mono';
      cnt.style.fontWeight = '700';
      cnt.style.fontSize = '17px';
      cnt.textContent = pv.total.toLocaleString();
      top.appendChild(nm);
      top.appendChild(cnt);
      var sub = document.createElement('div');
      sub.className = 'prov-tile-sub';
      var sCrit = document.createElement('span');
      sCrit.style.color = '#be123c';
      sCrit.style.fontWeight = '500';
      sCrit.textContent = 'เร่งด่วนมาก ' + pv.criticalOpen;
      var sHigh = document.createElement('span');
      sHigh.style.color = '#b45309';
      sHigh.textContent = 'สูง ' + pv.highOpen;
      var sRes = document.createElement('span');
      sRes.style.color = '#047857';
      sRes.textContent = 'ปิดงาน ' + pv.resolved + ' (' + pct + '%)';
      sub.appendChild(sCrit);
      sub.appendChild(sHigh);
      sub.appendChild(sRes);
      if(pv.approvedDash > 0){
        var sApp = document.createElement('span');
        sApp.style.color = '#065f46';
        sApp.style.fontWeight = '600';
        sApp.textContent = 'อนุมัติแล้ว ' + pv.approvedDash;
        sub.appendChild(sApp);
      }
      tile.appendChild(top);
      tile.appendChild(sub);
      pStrip.appendChild(tile);
    });

    var list = getFiltered();
    $('btnExport').disabled = list.length === 0;
    $('countText').textContent = 'แสดง ' + list.length + ' จาก ' + total + ' รายการ';

    var tbody = $('tbody');
    tbody.innerHTML = '';
    if(list.length === 0){
      $('emptyBox').style.display = 'block';
      $('emptyBox').textContent = total === 0
        ? 'ยังไม่มีกองทุนในบัญชีเร่งรัด LTC กดปุ่ม “+ เพิ่มกองทุนเร่งรัด” ด้านบนเพื่อเริ่มต้นบันทึกข้อมูล'
        : 'ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา';
      return;
    }
    $('emptyBox').style.display = 'none';
    list.forEach(function(e){
      var tr = document.createElement('tr');
      if(e.followUpStatus === 'resolved') tr.style.opacity = '0.75';

      var tdCode = document.createElement('td');
      tdCode.className = 'mono';
      tdCode.style.fontWeight = '600';
      tdCode.textContent = e.fundCode;
      tr.appendChild(tdCode);

      var tdName = document.createElement('td');
      var nm = document.createElement('div');
      nm.style.fontWeight = '600';
      nm.textContent = e.fundName;
      var loc = document.createElement('div');
      loc.className = 'muted';
      loc.textContent = 'อ.' + e.district + ' · จ.' + e.province;
      tdName.appendChild(nm);
      tdName.appendChild(loc);
      tr.appendChild(tdName);

      var tdCp = document.createElement('td');
      tdCp.style.fontSize = '12px';
      tdCp.textContent = e.carePlanStatus;
      if(e.carePlanStatus && e.carePlanStatus.indexOf('อนุมัติ') === 0){
        tdCp.style.color = '#065f46';
        tdCp.style.fontWeight = '600';
      }
      tr.appendChild(tdCp);

      var tdPr = document.createElement('td');
      var badge = document.createElement('span');
      badge.className = 'badge p-' + e.priority;
      badge.textContent = PRIORITY_LABEL[e.priority] || e.priority;
      tdPr.appendChild(badge);
      tr.appendChild(tdPr);

      var tdSt = document.createElement('td');
      var sel = document.createElement('select');
      sel.className = 'st-sel s-' + e.followUpStatus;
      sel.setAttribute('aria-label', 'เปลี่ยนสถานะกองทุน ' + e.fundCode);
      ['pending','in_progress','resolved'].forEach(function(k){
        var o = document.createElement('option');
        o.value = k;
        o.textContent = STATUS_LABEL[k];
        if(e.followUpStatus === k) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', async function(){
        var next = sel.value;
        sel.disabled = true;
        try{
          await quickStatus(e.fundCode, next);
          e.followUpStatus = next;
          e.updatedAt = new Date().toISOString();
          showNotice('อัปเดตสถานะกองทุน ' + e.fundCode + ' เป็น "' + STATUS_LABEL[next] + '" แล้ว');
          render();
        }catch(err){
          showError('ไม่สามารถอัปเดตสถานะได้ กรุณาลองใหม่อีกครั้ง');
          sel.value = e.followUpStatus;
        }finally{
          sel.disabled = false;
        }
      });
      tdSt.appendChild(sel);
      tr.appendChild(tdSt);

      var tdOwn = document.createElement('td');
      tdOwn.style.fontSize = '12px';
      tdOwn.textContent = e.ownerName || 'ยังไม่ระบุ';
      tr.appendChild(tdOwn);

      var tdIss = document.createElement('td');
      tdIss.style.fontSize = '12px';
      tdIss.style.maxWidth = '300px';
      tdIss.style.whiteSpace = 'pre-wrap';
      tdIss.textContent = e.issue || '-';
      if(e.resolutionNote){
        var note = document.createElement('div');
        note.style.marginTop = '6px';
        note.style.paddingTop = '6px';
        note.style.borderTop = '1px solid #f5f5f4';
        note.style.color = '#57534e';
        note.textContent = 'คืบหน้า: ' + e.resolutionNote;
        tdIss.appendChild(note);
      }
      tr.appendChild(tdIss);

      var tdDue = document.createElement('td');
      var dt = document.createElement('div');
      dt.style.fontSize = '12px';
      if(isOverdue(e)) dt.className = 'overdue';
      dt.textContent = fmtDate(e.dueDate);
      tdDue.appendChild(dt);
      if(isOverdue(e)){
        var ov = document.createElement('div');
        ov.className = 'overdue';
        ov.style.fontSize = '11px';
        ov.textContent = 'เลยกำหนด';
        tdDue.appendChild(ov);
      }
      var up = document.createElement('div');
      up.className = 'muted';
      up.style.fontSize = '11px';
      up.textContent = 'อัปเดต ' + fmtDateTime(e.updatedAt);
      tdDue.appendChild(up);
      tr.appendChild(tdDue);

      var tdAct = document.createElement('td');
      tdAct.style.textAlign = 'right';
      var bEdit = document.createElement('button');
      bEdit.type = 'button';
      bEdit.className = 'btn btn-soft btn-sm';
      bEdit.textContent = 'แก้ไข';
      bEdit.addEventListener('click', function(){ openForm(e); });
      tdAct.appendChild(bEdit);
      tr.appendChild(tdAct);

      tbody.appendChild(tr);
    });
  }

  function maybePrefillFromQuery(){
    if(prefillHandled) return;
    var params = new URLSearchParams(window.location.search);
    var fund = normCode(params.get('fund') || '');
    if(!fund) return;
    var existing = entries.find(function(e){ return e.fundCode.toUpperCase() === fund; });
    if(existing){
      prefillHandled = true;
      openForm(existing);
      return;
    }
    var found = catalog.find(function(f){ return normCode(f.fundCode) === fund; });
    if(found){
      prefillHandled = true;
      openForm(null);
      $('fCode').value = normCode(found.fundCode);
      $('fName').value = found.fundName || '';
      $('fProvince').value = PROVINCES.indexOf(found.province) >= 0 ? found.province : 'นครราชสีมา';
      $('fDistrict').value = found.district || '';
      $('fCareStatus').value = statusShort(found.statusCategory, found.status);
      setDashLockUi(true, true);
    }
  }

  function exportCsv(){
    var list = getFiltered();
    var cell = function(v){
      var s = String(v == null ? '' : v);
      return /["\\n\\r,]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
    };
    var lines = [['รหัสกองทุน','ชื่อ อปท. / กองทุน','อำเภอ','จังหวัด','สถานะ Care Plan','ระดับความเร่งด่วน','สถานะการเร่งรัด','ผู้รับผิดชอบ','ปัญหา / สาเหตุ','แนวทางแก้ไข / ความคืบหน้า','กำหนดวันแก้ไข','อัปเดตล่าสุด'].map(cell).join(',')];
    list.forEach(function(r){
      lines.push([r.fundCode,r.fundName,r.district,r.province,r.carePlanStatus,PRIORITY_LABEL[r.priority]||r.priority,STATUS_LABEL[r.followUpStatus]||r.followUpStatus,r.ownerName,r.issue,r.resolutionNote,r.dueDate,(r.updatedAt||'').slice(0,19).replace('T',' ')].map(cell).join(','));
    });
    var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], {type:'text/csv;charset=utf-8;'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'ltc-priority-watchlist-' + todayIso() + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  $('btnNew').addEventListener('click', function(){ openForm(null); });
  $('btnSyncDash').addEventListener('click', syncFromDashboard);
  $('btnUnlockDash').addEventListener('click', function(){ setDashLockUi(false, false); });
  $('btnExport').addEventListener('click', exportCsv);
  $('btnCloseForm').addEventListener('click', function(){ $('formCard').style.display = 'none'; });
  $('btnCancelForm').addEventListener('click', function(){ $('formCard').style.display = 'none'; });
  $('btnOverdueFilter').addEventListener('click', function(){ $('fltOverdue').checked = !$('fltOverdue').checked; render(); });
  [['legPending','pending'],['legProgress','in_progress'],['legResolved','resolved']].forEach(function(pair){
    $(pair[0]).addEventListener('click', function(){
      $('fltStatus').value = ($('fltStatus').value === pair[1]) ? '' : pair[1];
      render();
    });
  });
  [['priCritBtn','critical'],['priHighBtn','high'],['priNormBtn','normal']].forEach(function(pair){
    $(pair[0]).addEventListener('click', function(){
      $('fltPriority').value = ($('fltPriority').value === pair[1]) ? '' : pair[1];
      render();
    });
  });
  ['fltSearch','fltProv','fltStatus','fltPriority','fltOverdue'].forEach(function(id){
    $(id).addEventListener(id==='fltSearch' ? 'input' : 'change', render);
  });
  $('btnResetFilters').addEventListener('click', function(){
    $('fltSearch').value = '';
    $('fltProv').value = '';
    $('fltStatus').value = '';
    $('fltPriority').value = '';
    $('fltOverdue').checked = false;
    render();
  });

  $('fCode').addEventListener('input', function(){
    $('fCode').value = normCode($('fCode').value);
    if(!editingCode){
      var match = entries.find(function(e){ return e.fundCode.toUpperCase() === $('fCode').value; });
      if(match){
        $('dupWarn').textContent = 'รหัสกองทุน ' + match.fundCode + ' มีอยู่ในบัญชีเร่งรัดแล้ว หากบันทึกจะอัปเดตทับรายการเดิม';
        $('dupWarn').style.display = 'flex';
      } else {
        $('dupWarn').style.display = 'none';
      }
    }
  });

  $('catalogLookup').addEventListener('input', function(){
    var q = $('catalogLookup').value.trim().toLowerCase();
    var ul = $('suggestList');
    ul.innerHTML = '';
    if(!q || !catalog.length){ ul.style.display = 'none'; return; }
    var hits = catalog.filter(function(f){
      return (f.fundCode+' '+f.fundName+' '+f.district+' '+f.subdistrict).toLowerCase().indexOf(q) >= 0;
    }).slice(0,8);
    if(!hits.length){ ul.style.display = 'none'; return; }
    hits.forEach(function(f){
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = f.fundCode + ' — ' + f.fundName + ' (อ.' + f.district + ' จ.' + f.province + ' · ' + statusShort(f.statusCategory, f.status) + ')';
      btn.addEventListener('click', function(){
        var existing = entries.find(function(e){ return e.fundCode.toUpperCase() === normCode(f.fundCode); });
        if(existing){ openForm(existing); }
        else {
          $('fCode').value = normCode(f.fundCode);
          $('fName').value = f.fundName || '';
          $('fProvince').value = PROVINCES.indexOf(f.province) >= 0 ? f.province : 'นครราชสีมา';
          $('fDistrict').value = f.district || '';
          $('fCareStatus').value = statusShort(f.statusCategory, f.status);
          $('fPriority').value = (f.statusCategory==='inactive_continuous'||f.statusCategory==='inactive_2568_2570') ? 'critical' : (f.statusCategory==='ending_2569' ? 'high' : 'normal');
          setDashLockUi(true, true);
        }
        $('catalogLookup').value = '';
        ul.style.display = 'none';
      });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    ul.style.display = 'block';
  });

  $('wlForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    $('formErr').style.display = 'none';
    $('btnSave').disabled = true;
    $('btnSave').textContent = 'กำลังบันทึก...';
    try{
      var out = await saveEntry({
        fundCode: $('fCode').value,
        fundName: $('fName').value,
        province: $('fProvince').value,
        district: $('fDistrict').value,
        carePlanStatus: $('fCareStatus').value,
        priority: $('fPriority').value,
        followUpStatus: $('fStatus').value,
        ownerName: $('fOwner').value,
        dueDate: $('fDueDate').value,
        issue: $('fIssue').value,
        resolutionNote: $('fNote').value
      });
      $('formCard').style.display = 'none';
      showNotice(out.mode === 'updated'
        ? 'อัปเดตข้อมูลกองทุน ' + out.code + ' (' + out.fundName + ') เรียบร้อยแล้ว'
        : 'บันทึกกองทุน ' + out.code + ' (' + out.fundName + ') เข้าบัญชีเร่งรัดเรียบร้อยแล้ว');
      await loadEntries();
    }catch(err){
      $('formErr').textContent = err && err.message ? err.message : 'ไม่สามารถบันทึกข้อมูลได้';
      $('formErr').style.display = 'flex';
    }finally{
      $('btnSave').disabled = false;
      $('btnSave').textContent = editingCode ? 'บันทึกการแก้ไข' : 'บันทึกเข้าบัญชีเร่งรัด';
    }
  });

  fetch(CFG.apiJsonUrl)
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(json){
      if(json && Array.isArray(json.funds)){
        catalog = json.funds;
        if(!editingCode && $('formCard').style.display === 'block') $('lookupWrap').style.display = 'block';
        maybePrefillFromQuery();
      }
    }).catch(function(){});

  loadEntries();
})();
</script>
</body>
</html>`;
}
