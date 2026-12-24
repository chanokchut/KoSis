import {
  STAFF_DIRECTORY,
  STAFF_DIRECTORY_SOURCE,
  STAFF_DIRECTORY_UPDATED,
  STAFF_TIER_LIST,
} from '../src/data/staffDirectory.ts';
import { WORK_GROUP_OPTIONS } from '../src/types/staff.ts';

interface StaffStaticConfig {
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

function initialsOf(fullNameTh: string, nickname: string): string {
  if (nickname) return nickname.slice(0, 2);
  const stripped = fullNameTh
    .replace(/^(นางสาว|นาง|นาย|ว่าที่\s*ร\.ต\.|ดร\.|นพ\.|พญ\.|ภก\.|ภญ\.)\s*/, '')
    .trim();
  return stripped.charAt(0) || 'ส';
}

export function renderStaffStaticHtml(cfg: StaffStaticConfig): string {
  const { projectId, firestoreDatabaseId, baseUrl, bingSiteAuth } = cfg;
  const canonicalUrl = baseUrl ? `${baseUrl}/staff/` : '';
  const homeHref = baseUrl ? `${baseUrl}/` : '../';
  const carePlanHref = baseUrl ? `${baseUrl}/care-plan/` : '../care-plan/';
  const watchlistHref = baseUrl ? `${baseUrl}/care-plan-watchlist/` : '../care-plan-watchlist/';
  const faviconHref = baseUrl ? `${baseUrl}/favicon.svg` : '../favicon.svg';
  const title = 'บุคลากร สปสช. เขต 9 นครราชสีมา — NHSO9 Knowledge';
  const desc =
    'ทำเนียบบุคลากรสำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา พร้อมตำแหน่ง ช่องทางติดต่อ และงานที่ได้รับมอบหมาย/รับผิดชอบ รวม 39 คน';

  const runtimeConfig = JSON.stringify({
    projectId,
    databaseId: firestoreDatabaseId,
    staff: STAFF_DIRECTORY.map((m) => ({
      id: m.id,
      order: m.order,
      fullNameTh: m.fullNameTh,
      nickname: m.nickname,
      fullNameEn: m.fullNameEn,
      position: m.position,
      tier: m.tier,
      email: m.email,
      phone: m.phone,
      phoneRaw: m.phoneRaw,
      unit: m.unit,
    })),
  }).replace(/</g, '\\u003c');

  const tierColors: Record<string, { bg: string; badgeBg: string; badgeFg: string; badgeBd: string }> = {
    T1: { bg: '#1d4ed8', badgeBg: '#eff6ff', badgeFg: '#1e40af', badgeBd: '#bfdbfe' },
    'T2-mgr': { bg: '#4338ca', badgeBg: '#eef2ff', badgeFg: '#3730a3', badgeBd: '#c7d2fe' },
    'T2-admin': { bg: '#0f766e', badgeBg: '#f0fdfa', badgeFg: '#115e59', badgeBd: '#99f6e4' },
    'T2-tech': { bg: '#047857', badgeBg: '#ecfdf5', badgeFg: '#065f46', badgeBd: '#a7f3d0' },
    'T3-support': { bg: '#57534e', badgeBg: '#f5f5f4', badgeFg: '#44403c', badgeBd: '#e7e5e4' },
  };

  const tierCounts: Record<string, number> = {};
  for (const m of STAFF_DIRECTORY) {
    tierCounts[m.tier] = (tierCounts[m.tier] || 0) + 1;
  }

  const tierTilesHtml = STAFF_TIER_LIST.map(
    (t) =>
      `<button type="button" class="tier-tile" data-tier="${esc(t.id)}"><span class="muted" style="font-weight:500">${esc(t.shortLabel)}</span><span class="mono tier-num">${tierCounts[t.id] || 0}</span></button>`,
  ).join('');

  const cardsHtml = STAFF_DIRECTORY.map((m) => {
    const c = tierColors[m.tier] || tierColors['T3-support'];
    const searchText = `${m.fullNameTh} ${m.nickname} ${m.fullNameEn} ${m.position} ${m.email} ${m.phone} ${m.phoneRaw}`.toLowerCase();
    return `<article class="s-card" data-id="${esc(m.id)}" data-tier="${esc(m.tier)}" data-search="${esc(searchText)}">
      <div class="s-head">
        <div class="avatar" id="av-${esc(m.id)}" style="background:${c.bg}" aria-hidden="true">${esc(initialsOf(m.fullNameTh, m.nickname))}</div>
        <div style="min-width:0;flex:1">
          <h2 class="s-name">${esc(m.fullNameTh)}${m.nickname ? ` <span class="nick">(${esc(m.nickname)})</span>` : ''}</h2>
          <div class="s-en">${esc(m.fullNameEn)}</div>
          <span class="badge" style="background:${c.badgeBg};color:${c.badgeFg};border-color:${c.badgeBd}">${esc(m.position)}</span>
        </div>
      </div>
      <div class="s-contact">
        <div><a class="mono" href="tel:${esc(m.phoneRaw)}">${esc(m.phone)}</a></div>
        <div><a class="mono" href="mailto:${esc(m.email)}">${esc(m.email)}</a></div>
      </div>
      <div class="duty-box" id="duty-${esc(m.id)}">
        <div class="duty-lbl">งานที่ได้รับมอบหมาย / รับผิดชอบ</div>
        <div class="duty-txt muted" style="font-style:italic">ยังไม่ได้ระบุงานที่รับผิดชอบ</div>
      </div>
    </article>`;
  }).join('\n');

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
.btn{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;font-size:13px;font-weight:600;border-radius:8px;border:1px solid #d6d3d1;background:#fff;color:#1c1917;cursor:pointer;text-decoration:none;white-space:nowrap;font-family:inherit}
.btn-primary{background:#1d4ed8;border-color:#1d4ed8;color:#fff}
.btn-primary:hover{background:#1e40af}
.card{background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:18px 20px}
.tier-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:12px}
.tier-tile{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:8px;border:1px solid #e7e5e4;background:#fafaf9;cursor:pointer;font-family:inherit;color:#1c1917;text-align:left}
.tier-tile:hover{background:#f5f5f4;border-color:#d6d3d1}
.tier-tile.active{background:#eff6ff;border-color:#60a5fa;box-shadow:0 0 0 1px #93c5fd}
.tier-num{font-size:18px;font-weight:700}
.filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.filters input,.filters select{padding:8px 12px;font-size:13px;border:1px solid #d6d3d1;border-radius:8px;background:#fff;font-family:inherit;color:#1c1917}
.filters input{flex:1;min-width:240px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.s-card{background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:18px;display:flex;flex-direction:column;gap:12px}
.s-head{display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center}
.avatar{width:186px;max-width:100%;aspect-ratio:3/4;border-radius:14px;color:#fff;font-weight:600;font-size:2.4rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;border:1px solid #e7e5e4}
.avatar img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.s-name{font-size:1rem;font-weight:700;margin:0;line-height:1.35}
.nick{font-size:.82rem;font-weight:500;color:#57534e}
.s-en{font-size:.8rem;color:#57534e;margin:2px 0 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{display:inline-block;padding:2px 8px;border-radius:6px;border:1px solid transparent;font-size:.75rem;font-weight:500;line-height:1.4}
.s-contact{border-top:1px solid #f5f5f4;padding-top:10px;font-size:.82rem;display:grid;gap:3px}
.s-contact a{color:#44403c;text-decoration:none}
.s-contact a:hover{color:#1d4ed8;text-decoration:underline}
.duty-box{margin-top:auto;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;padding:10px 12px;display:grid;gap:4px}
.duty-lbl{font-size:.75rem;font-weight:600;color:#57534e}
.duty-grp{display:inline-block;justify-self:start;padding:2px 8px;border-radius:6px;border:1px solid #bfdbfe;background:#eff6ff;font-size:.75rem;font-weight:600;color:#1e40af}
.duty-txt{font-size:.875rem;white-space:pre-line;line-height:1.5;color:#1c1917}
.font-ctrl{display:inline-flex;align-items:center;border:1px solid #d6d3d1;border-radius:8px;background:#fafaf9;padding:2px;gap:2px}
.font-ctrl button{border:0;background:transparent;color:#57534e;font-family:inherit;font-size:12px;font-weight:600;padding:5px 9px;border-radius:6px;cursor:pointer}
.font-ctrl button.active{background:#fff;color:#1d4ed8;box-shadow:0 1px 2px rgba(0,0,0,.08)}
html.fs-sm{font-size:14px}
html.fs-md{font-size:16px}
html.fs-lg{font-size:18px}
html.fs-xl{font-size:20px}
.note{font-size:.8rem;color:#57534e}
footer{font-size:12px;color:#57534e;max-width:1440px;margin:0 auto;padding:0 24px 36px}
footer a{color:#1d4ed8;text-decoration:none}
@media (max-width:1100px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tier-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:640px){.grid{grid-template-columns:1fr}.tier-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap,.topbar-in,footer{padding-left:14px;padding-right:14px}}
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-in">
    <a class="brand" href="${esc(homeHref)}">NHSO9 Knowledge</a>
    <nav class="topnav" aria-label="เมนูหลัก">
      <a href="${esc(homeHref)}">คลังความรู้</a>
      <a href="${esc(carePlanHref)}">Care Plan เขต 9</a>
      <a href="${esc(watchlistHref)}">บัญชีเร่งรัด</a>
      <a href="${esc(canonicalUrl || './')}" class="active">บุคลากรเขต 9</a>
    </nav>
  </div>
</header>

<main class="wrap">
  <section class="hero">
    <div>
      <p class="muted" style="margin:0">สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา · ข้อมูลรายชื่อ ณ ${esc(STAFF_DIRECTORY_UPDATED)} · <a href="${esc(STAFF_DIRECTORY_SOURCE)}" target="_blank" rel="noreferrer" style="color:#1d4ed8;text-decoration:none">office.nhso.go.th</a></p>
      <h1>บุคลากร สปสช. เขต 9 นครราชสีมา</h1>
      <p class="muted" style="font-size:14px;margin:0">ทำเนียบบุคลากร ช่องทางติดต่อ และงานที่ได้รับมอบหมาย/รับผิดชอบ (แก้ไขงานที่รับผิดชอบผ่านหน้าเว็บหลักเมื่อเข้าสู่ระบบ Google)</p>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <div class="font-ctrl" role="group" aria-label="ปรับขนาดตัวอักษร">
        <button type="button" data-fs="sm" title="เล็ก">ก-</button>
        <button type="button" data-fs="md" title="ปกติ" class="active">ก</button>
        <button type="button" data-fs="lg" title="ใหญ่">ก+</button>
        <button type="button" data-fs="xl" title="ใหญ่มาก">ก++</button>
      </div>
      <button type="button" class="btn btn-primary" id="btnExport">ส่งออก CSV</button>
    </div>
  </section>

  <section class="card" aria-label="สรุปจำนวนบุคลากร">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px">
      <strong style="font-size:14px">บุคลากรทั้งหมด <span class="mono" style="font-size:20px">${STAFF_DIRECTORY.length}</span> คน</strong>
      <span class="muted" id="dutySummary">กำลังโหลดข้อมูลงานที่รับผิดชอบ...</span>
    </div>
    <div class="tier-grid">${tierTilesHtml}</div>
  </section>

  <section class="card filters">
    <input type="text" id="qInput" placeholder="ค้นหาชื่อ, ชื่อเล่น, ตำแหน่ง, กลุ่มงาน, งานที่รับผิดชอบ, อีเมล หรือเบอร์โทร..." />
    <select id="wgSel" aria-label="กรองตามกลุ่มงาน">
      <option value="">ทุกกลุ่มงาน</option>
      ${WORK_GROUP_OPTIONS.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
      <option value="__none__">ยังไม่ระบุกลุ่มงาน</option>
    </select>
    <select id="tierSel" aria-label="กรองตามกลุ่มตำแหน่ง">
      <option value="">ทุกกลุ่มตำแหน่ง</option>
      ${STAFF_TIER_LIST.map((t) => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('')}
    </select>
    <button type="button" class="btn" id="btnReset">ล้าง</button>
  </section>

  <div class="note" id="countNote">แสดง ${STAFF_DIRECTORY.length} จาก ${STAFF_DIRECTORY.length} คน</div>

  <section class="grid" id="staffGrid">${cardsHtml}</section>
</main>

<footer>
  <a href="${esc(homeHref)}">หน้าหลัก NHSO9 Knowledge</a> · <a href="${esc(carePlanHref)}">Care Plan เขต 9</a>
</footer>

<script>
(function(){
  var CFG = ${runtimeConfig};
  var BASE = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/' + CFG.databaseId + '/documents';
  var duties = {};
  var activeTier = '';
  var $ = function(id){ return document.getElementById(id); };

  function parseVal(v){
    if(!v) return '';
    if('stringValue' in v) return v.stringValue;
    if('timestampValue' in v) return v.timestampValue;
    return '';
  }

  function isSafePhoto(u){
    if(!u || u.length > 80000) return false;
    return /^https:\\/\\//.test(u) || /^data:image\\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\\/=]+$/.test(u);
  }

  function applyFilters(){
    var q = $('qInput').value.trim().toLowerCase();
    var wg = $('wgSel').value;
    var tier = $('tierSel').value || activeTier;
    var cards = document.querySelectorAll('.s-card');
    var shown = 0;
    cards.forEach(function(el){
      var id = el.getAttribute('data-id');
      var t = el.getAttribute('data-tier');
      var base = el.getAttribute('data-search') || '';
      var d = duties[id];
      var curWg = d ? (d.workGroup||'') : '';
      var extra = d ? (curWg + ' ' + (d.responsibilities||'')).toLowerCase() : '';
      var okTier = !tier || t === tier;
      var okWg = !wg || (wg === '__none__' ? !curWg : curWg === wg);
      var okQ = !q || (base + ' ' + extra).indexOf(q) >= 0;
      var vis = okTier && okWg && okQ;
      el.style.display = vis ? 'flex' : 'none';
      if(vis) shown++;
    });
    $('countNote').textContent = 'แสดง ' + shown + ' จาก ' + CFG.staff.length + ' คน';
    document.querySelectorAll('.tier-tile').forEach(function(btn){
      btn.classList.toggle('active', btn.getAttribute('data-tier') === tier && Boolean(tier));
    });
  }

  async function loadDuties(){
    try{
      var res = await fetch(BASE + ':runQuery', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'staff_duties' }],
            limit: 200
          }
        })
      });
      if(!res.ok) throw new Error('HTTP ' + res.status);
      var rows = await res.json();
      var filled = 0;
      rows.forEach(function(row){
        if(!row.document || !row.document.fields) return;
        var f = row.document.fields;
        var id = String(parseVal(f.staffId) || (row.document.name||'').split('/').pop() || '');
        var wg = String(parseVal(f.workGroup) || '').trim();
        var pu = String(parseVal(f.photoUrl) || '').trim();
        var resp = String(parseVal(f.responsibilities) || '').trim();
        if(!id) return;
        duties[id] = { workGroup: wg, photoUrl: isSafePhoto(pu) ? pu : '', responsibilities: resp };
        var av = $('av-' + id);
        if(av && isSafePhoto(pu)){
          var origTxt = av.textContent;
          av.innerHTML = '';
          av.style.background = '#f5f5f4';
          var img = document.createElement('img');
          img.src = pu;
          img.alt = '';
          img.onerror = function(){ av.textContent = origTxt; };
          av.appendChild(img);
        }
        var box = $('duty-' + id);
        if(box && (wg || resp)){
          filled++;
          box.innerHTML = '';
          var lbl = document.createElement('div');
          lbl.className = 'duty-lbl';
          lbl.textContent = 'กลุ่มงาน / งานที่รับผิดชอบ';
          box.appendChild(lbl);
          if(wg){
            var g = document.createElement('div');
            g.className = 'duty-grp';
            g.textContent = wg;
            box.appendChild(g);
          }
          if(resp){
            var p = document.createElement('div');
            p.className = 'duty-txt';
            p.textContent = resp;
            box.appendChild(p);
          }
        }
      });
      $('dutySummary').textContent = 'บันทึกงานที่รับผิดชอบแล้ว ' + filled + ' คน · ยังไม่ระบุ ' + (CFG.staff.length - filled) + ' คน';
      applyFilters();
    }catch(e){
      $('dutySummary').textContent = 'ไม่สามารถโหลดงานที่รับผิดชอบล่าสุดได้ (แสดงรายชื่อหลัก)';
    }
  }

  function escCsv(s){
    var v = String(s||'');
    return (v.indexOf('"')>=0||v.indexOf(',')>=0||v.indexOf('\\n')>=0) ? '"' + v.replace(/"/g,'""') + '"' : v;
  }

  $('btnExport').addEventListener('click', function(){
    var lines = [['ลำดับ','ชื่อ-นามสกุล','ชื่อเล่น','ชื่อภาษาอังกฤษ','ตำแหน่ง','กลุ่มงาน / ทีม','งานที่ได้รับมอบหมาย / รับผิดชอบ','เบอร์โทรศัพท์','อีเมล'].map(escCsv).join(',')];
    CFG.staff.forEach(function(m){
      var d = duties[m.id] || {};
      lines.push([m.order, m.fullNameTh, m.nickname, m.fullNameEn, m.position, d.workGroup||'', d.responsibilities||'', '="' + m.phoneRaw + '"', m.email].map(escCsv).join(','));
    });
    var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], {type:'text/csv;charset=utf-8;'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'nhso9-staff-directory.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  $('qInput').addEventListener('input', applyFilters);
  $('wgSel').addEventListener('change', applyFilters);
  $('tierSel').addEventListener('change', function(){ activeTier = $('tierSel').value; applyFilters(); });
  $('btnReset').addEventListener('click', function(){ $('qInput').value = ''; $('wgSel').value = ''; $('tierSel').value = ''; activeTier = ''; applyFilters(); });
  document.querySelectorAll('.tier-tile').forEach(function(btn){
    btn.addEventListener('click', function(){
      var t = btn.getAttribute('data-tier');
      activeTier = (activeTier === t) ? '' : t;
      $('tierSel').value = activeTier;
      applyFilters();
    });
  });

  function applyFs(fs){
    var valid = (fs === 'sm' || fs === 'md' || fs === 'lg' || fs === 'xl') ? fs : 'md';
    var root = document.documentElement;
    root.classList.remove('fs-sm','fs-md','fs-lg','fs-xl');
    root.classList.add('fs-' + valid);
    document.querySelectorAll('.font-ctrl button').forEach(function(b){
      b.classList.toggle('active', b.getAttribute('data-fs') === valid);
    });
    try{ localStorage.setItem('nhso9_font_scale', valid); }catch(e){}
  }
  document.querySelectorAll('.font-ctrl button').forEach(function(b){
    b.addEventListener('click', function(){ applyFs(b.getAttribute('data-fs')); });
  });
  try{ applyFs(localStorage.getItem('nhso9_font_scale') || 'md'); }catch(e){ applyFs('md'); }

  loadDuties();
})();
</script>
</body>
</html>`;
}
