/**
 * Reusable updater for new LTC-CPเขต9_YYYYMMDD.csv reports.
 *
 * Usage:
 *   npx tsx scripts/update-ltc-care-plan.ts <path-to-csv> [--as-of=YYYY-MM-DD] [--prev=YYYYMMDD]
 *
 * Features:
 * - Parses Buddhist-era (25691227) or CE (20261227) date directly from filename
 * - Uses persistent src/data/ltcUnitMaster.json (includes baseline + supplemental units)
 * - Uses persistent src/data/ltcFundMaster.json (all 852 baseline funds + base pairs)
 * - Automatically compares against the latest prior snapshot in src/data/ltcSnapshots/
 * - Writes dated TS data + details files, snapshot JSON, and updates ltcCarePlanCurrent*.ts pointers
 * - Reports any newly seen unmapped unit codes so they can be added once to ltcUnitMaster.json
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  CARE_PLAN_SHEET_URL,
  CARE_PLAN_STATUS_ORDER,
  classifyCarePlanStatus,
} from '../src/lib/carePlanData.ts';
import type {
  CarePlanAgreementRecord,
  CarePlanDataset,
  CarePlanFundDetailsData,
  CarePlanFundRow,
  CarePlanStatusCategory,
  CarePlanUnitRow,
  ProvinceSummary,
  StatusSummary,
} from '../src/types/carePlan.ts';

const UNIT_MASTER_REL = 'src/data/ltcUnitMaster.json';
const FUND_MASTER_REL = 'src/data/ltcFundMaster.json';
const SNAPSHOTS_DIR_REL = 'src/data/ltcSnapshots';

const MONTHS_EN: Record<string, number> = {
  January: 1,
  February: 2,
  March: 3,
  April: 4,
  May: 5,
  June: 6,
  July: 7,
  August: 8,
  September: 9,
  October: 10,
  November: 11,
  December: 12,
};

const MONTHS_TH = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

interface UnitMasterFile {
  updatedAt: string;
  totalUnits: number;
  units: Record<string, { unitName: string; affiliation: string }>;
}

interface FundMasterFile {
  updatedAt: string;
  totalFunds: number;
  totalBasePairs: number;
  funds: Array<{
    fundCode: string;
    fundName: string;
    province: string;
    district: string;
    subdistrict: string;
  }>;
  basePairs: Array<{ fundCode: string; unitCode: string }>;
}

interface SnapshotFile {
  key: string;
  asOf: string;
  cutoffIso: string;
  rawFileName: string;
  comparedTo: string;
  totals: CarePlanDataset['totals'];
  provinces: ProvinceSummary[];
  delta: Record<string, number>;
  changedFunds: Array<{
    fundCode: string;
    fundName: string;
    province: string;
    district: string;
    previousStatus: string;
    previousCategory: CarePlanStatusCategory;
    newStatus: string;
    newCategory: CarePlanStatusCategory;
  }>;
  fundStatuses: Record<string, { status: string; statusCategory: CarePlanStatusCategory }>;
  unitPairs: string[];
}

interface RawPivotRow {
  province: string;
  district: string;
  subdistrict: string;
  fundCode: string;
  fundName: string;
  unitCode: string;
  projectStatus: string;
  startDate: string;
  endDate: string;
  colYear: number;
  colStatus: string;
  caseCount: number;
}

function parseDateEn(y: string, m: string, d: string): string {
  const yy = Number((y || '').trim());
  const mm = MONTHS_EN[(m || '').trim()];
  const dd = Number((d || '').trim());
  if (!yy || !mm || !dd) return '';
  return `${String(yy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

function formatThaiFullBE(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS_TH[m - 1] || m} ${y + 543}`;
}

function inferDateFromArgs(filePath: string, asOfArg?: string): { keyBE: string; cutoffIso: string; asOfTh: string } {
  if (asOfArg && /^\d{4}-\d{2}-\d{2}$/.test(asOfArg)) {
    const [y, m, d] = asOfArg.split('-').map(Number);
    const yBE = y > 2400 ? y : y + 543;
    const yCE = y > 2400 ? y - 543 : y;
    const iso = `${yCE}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { keyBE: `${yBE}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`, cutoffIso: iso, asOfTh: formatThaiFullBE(iso) };
  }
  const base = path.basename(filePath);
  const m = base.match(/(25\d{2}|20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
  if (!m) {
    throw new Error(`Could not detect YYYYMMDD date in filename "${base}". Pass --as-of=YYYY-MM-DD.`);
  }
  const rawY = Number(m[1]);
  const mm = m[2];
  const dd = m[3];
  const yBE = rawY > 2400 ? rawY : rawY + 543;
  const yCE = rawY > 2400 ? rawY - 543 : rawY;
  const iso = `${yCE}-${mm}-${dd}`;
  return { keyBE: `${yBE}${mm}${dd}`, cutoffIso: iso, asOfTh: formatThaiFullBE(iso) };
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 10000) / 100;
}

function parseRawPivotTsv(filePath: string): {
  rows: RawPivotRow[];
  totalCases: number;
  invertedDateAnomalies: Array<{ fundCode: string; unitCode: string; startDate: string; endDate: string }>;
} {
  const buf = fs.readFileSync(filePath);
  const text = buf.toString('utf16le').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 4) {
    throw new Error('Unexpected raw CSV format: fewer than 4 lines');
  }
  const yrRow = lines[1].split('\t');
  const hdRow = lines[2].split('\t');
  const rows: RawPivotRow[] = [];
  const invertedDateAnomalies: Array<{ fundCode: string; unitCode: string; startDate: string; endDate: string }> = [];
  let totalCases = 0;

  const last = ['', '', '', '', '', '', ''];
  for (let i = 3; i < lines.length; i++) {
    const c = lines[i].split('\t');
    if (c[0] === 'Grand Total' || c[0] === 'Total') continue;
    for (let j = 0; j < 7; j++) {
      const val = (c[j] || '').trim();
      if (val) last[j] = val;
    }
    const startDate = parseDateEn(c[7], c[9], c[10]);
    const endDate = parseDateEn(c[11], c[13], c[14]);
    if (startDate && endDate && endDate < startDate) {
      invertedDateAnomalies.push({ fundCode: last[3], unitCode: last[5], startDate, endDate });
    }
    let emitted = false;
    for (let k = 15; k < Math.min(c.length, hdRow.length); k++) {
      const hd = (hdRow[k] || '').trim();
      const yr = Number((yrRow[k] || '').trim());
      if (!yr || !hd || hd === 'Total' || yrRow[k]?.trim() === 'Grand Total') continue;
      const num = Number((c[k] || '').replace(/,/g, '').trim());
      if (num > 0) {
        totalCases += num;
        emitted = true;
        rows.push({
          province: last[0],
          district: last[1],
          subdistrict: last[2],
          fundCode: last[3],
          fundName: last[4],
          unitCode: last[5],
          projectStatus: last[6],
          startDate,
          endDate,
          colYear: yr,
          colStatus: hd,
          caseCount: num,
        });
      }
    }
    if (!emitted) {
      rows.push({
        province: last[0],
        district: last[1],
        subdistrict: last[2],
        fundCode: last[3],
        fundName: last[4],
        unitCode: last[5],
        projectStatus: last[6],
        startDate,
        endDate,
        colYear: 0,
        colStatus: '',
        caseCount: 0,
      });
    }
  }
  return { rows, totalCases, invertedDateAnomalies };
}

function evaluateFund(fRows: RawPivotRow[], cutoffIso: string) {
  const isValidDateRange = (r: RawPivotRow) => Boolean(r.endDate && (!r.startDate || r.endDate >= r.startDate));
  const r70 = fRows.filter((r) => r.colYear === 2027 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r69 = fRows.filter((r) => r.colYear === 2026 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r68 = fRows.filter((r) => r.colYear === 2025 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r69All = fRows.filter((r) => r.colYear === 2026);
  const r70All = fRows.filter((r) => r.colYear === 2027);
  const validMaxEnd = (arr: RawPivotRow[]) => arr.map((r) => r.endDate).filter(Boolean).sort().slice(-1)[0] || '';

  const maxEnd69 = validMaxEnd(r69);
  const maxEnd68 = validMaxEnd(r68);
  const activeRows69 = r69.filter((r) => r.endDate >= cutoffIso);
  const activeRows70 = r70.filter((r) => r.endDate >= cutoffIso);
  const activeRows68 = r68.filter((r) => r.endDate >= cutoffIso);
  const activeCp2569 = activeRows69.reduce((a, b) => a + b.caseCount, 0);
  const activeCp2570 = activeRows70.reduce((a, b) => a + b.caseCount, 0);
  const earliestEndDate =
    [...activeRows69, ...activeRows70].map((r) => r.endDate).sort()[0] ||
    activeRows68.map((r) => r.endDate).sort()[0] ||
    '';
  const waitExcluded2026_2027 = [...r69All, ...r70All].filter((r) => r.colStatus === 'WAIT').reduce((a, b) => a + b.caseCount, 0);

  const cp2570 = r70.length > 0 ? 'มี CP ปี 2570 - จะสิ้นสุดข้อตกลง ปี2570/71' : 'ไม่มีข้อมูล Care Plan เริ่มต้นในปี 2570';
  let cp2569 = 'ไม่มีข้อมูล Care Plan เริ่มต้นในปี 2569';
  if (r69.length > 0) {
    if (maxEnd69 >= '2027-01-01') cp2569 = 'มี CP ปี 2569 - จะสิ้นสุดข้อตกลง ปี2570';
    else if (maxEnd69 >= '2026-12-01') cp2569 = 'มี CP ปี 2569 - จะสิ้นสุดข้อตกลง 12/2569';
    else cp2569 = 'มี CP ปี 2569 - สิ้นสุดข้อตกลงแล้ว ปี2569';
  }
  let cp2568 = 'ไม่มีข้อมูล Care Plan เริ่มต้นในปี 2568';
  if (r68.length > 0) {
    if (maxEnd68 >= '2026-12-01') cp2568 = 'มี CP ปี 2568 - จะสิ้นสุดข้อตกลง 12/2569';
    else if (maxEnd68 >= '2026-01-01') cp2568 = 'มี CP ปี 2568 - สิ้นสุดข้อตกลงแล้ว ปี2569';
    else cp2568 = 'มี CP ปี 2568 - สิ้นสุดข้อตกลงแล้ว ปี2568';
  }

  let status = 'ขาดการดำเนินการ 2568-2570';
  if (r70.length > 0) status = 'มีการอนุมัติ Care Plan ดำเนินการในปี 2570';
  else if (r69.length > 0 && maxEnd69 >= '2027-01-01') status = 'มีการอนุมัติ Care Plan ดำเนินการในปี 2569';
  else if (r69.length > 0 && maxEnd69 >= cutoffIso) status = 'มี Care Plan ปี 2569 จะสิ้นสุดข้อตกลง ธ.ค. 2569';
  else if (r68.length > 0 && maxEnd68 >= cutoffIso) status = 'มี Care Plan ปี 2568 จะสิ้นสุดข้อตกลง ธ.ค. 2569';
  else if (r69.length > 0 || r68.length > 0) status = 'ขาดการดำเนินการต่อเนื่อง';

  return {
    status,
    statusCategory: classifyCarePlanStatus(status),
    cp2570,
    cp2569,
    cp2568,
    activeCp2569,
    activeCp2570,
    activeCpTotal: activeCp2569 + activeCp2570,
    earliestEndDate,
    waitExcluded2026_2027,
  };
}

function main() {
  const args = process.argv.slice(2);
  const csvArg = args.find((a) => !a.startsWith('--'));
  if (!csvArg) {
    console.error('Usage: npx tsx scripts/update-ltc-care-plan.ts <path-to-csv> [--as-of=YYYY-MM-DD] [--prev=YYYYMMDD]');
    process.exit(1);
  }
  const asOfArg = args.find((a) => a.startsWith('--as-of='))?.slice('--as-of='.length);
  const prevArg = args.find((a) => a.startsWith('--prev='))?.slice('--prev='.length);
  const root = process.cwd();
  const rawPath = path.resolve(root, csvArg);
  const { keyBE, cutoffIso, asOfTh } = inferDateFromArgs(rawPath, asOfArg);

  const unitMaster = JSON.parse(fs.readFileSync(path.join(root, UNIT_MASTER_REL), 'utf8')) as UnitMasterFile;
  const fundMaster = JSON.parse(fs.readFileSync(path.join(root, FUND_MASTER_REL), 'utf8')) as FundMasterFile;
  const snapshotsDir = path.join(root, SNAPSHOTS_DIR_REL);
  fs.mkdirSync(snapshotsDir, { recursive: true });

  const existingKeys = fs
    .readdirSync(snapshotsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
  const prevKey = prevArg || existingKeys.filter((k) => k < keyBE).slice(-1)[0];
  if (!prevKey) {
    throw new Error('No previous snapshot found in src/data/ltcSnapshots/. Provide --prev=<key>.');
  }
  const prevSnap = JSON.parse(fs.readFileSync(path.join(snapshotsDir, `${prevKey}.json`), 'utf8')) as SnapshotFile;
  const parsed = parseRawPivotTsv(rawPath);

  const rawByFund = new Map<string, RawPivotRow[]>();
  for (const r of parsed.rows) {
    const arr = rawByFund.get(r.fundCode);
    if (arr) arr.push(r);
    else rawByFund.set(r.fundCode, [r]);
  }

  const fundMasterMap = new Map(fundMaster.funds.map((f) => [f.fundCode, f]));
  const funds: CarePlanFundRow[] = [];
  const fundStatusByCode = new Map<string, { status: string; statusCategory: CarePlanStatusCategory }>();
  const changedFunds: SnapshotFile['changedFunds'] = [];
  let waitExcludedTotal = 0;

  for (const mf of fundMaster.funds) {
    const evalRes = evaluateFund(rawByFund.get(mf.fundCode) || [], cutoffIso);
    waitExcludedTotal += evalRes.waitExcluded2026_2027;
    funds.push({
      ...mf,
      status: evalRes.status,
      statusCategory: evalRes.statusCategory,
      cp2570: evalRes.cp2570,
      cp2569: evalRes.cp2569,
      cp2568: evalRes.cp2568,
      activeCp2569: evalRes.activeCp2569,
      activeCp2570: evalRes.activeCp2570,
      activeCpTotal: evalRes.activeCpTotal,
      earliestEndDate: evalRes.earliestEndDate,
    });
    fundStatusByCode.set(mf.fundCode, { status: evalRes.status, statusCategory: evalRes.statusCategory });
    const prevSt = prevSnap.fundStatuses[mf.fundCode];
    if (prevSt && prevSt.statusCategory !== evalRes.statusCategory) {
      changedFunds.push({
        fundCode: mf.fundCode,
        fundName: mf.fundName,
        province: mf.province,
        district: mf.district,
        previousStatus: prevSt.status,
        previousCategory: prevSt.statusCategory,
        newStatus: evalRes.status,
        newCategory: evalRes.statusCategory,
      });
    }
  }

  const newFundCodes: string[] = [];
  for (const [fc, fRows] of rawByFund.entries()) {
    if (fundMasterMap.has(fc)) continue;
    newFundCodes.push(fc);
    const evalRes = evaluateFund(fRows, cutoffIso);
    waitExcludedTotal += evalRes.waitExcluded2026_2027;
    const sample = fRows[0];
    funds.push({
      province: sample.province,
      district: sample.district,
      subdistrict: sample.subdistrict,
      fundCode: fc,
      fundName: sample.fundName,
      status: evalRes.status,
      statusCategory: evalRes.statusCategory,
      cp2570: evalRes.cp2570,
      cp2569: evalRes.cp2569,
      cp2568: evalRes.cp2568,
      activeCp2569: evalRes.activeCp2569,
      activeCp2570: evalRes.activeCp2570,
      activeCpTotal: evalRes.activeCpTotal,
      earliestEndDate: evalRes.earliestEndDate,
    });
    fundStatusByCode.set(fc, { status: evalRes.status, statusCategory: evalRes.statusCategory });
  }

  const units: CarePlanUnitRow[] = [];
  const seenPairs = new Set<string>();
  const unmappedMap = new Map<string, { rows: RawPivotRow[]; years: Set<number>; cases: number }>();
  let newPairsMapped = 0;
  let newPairsUnmapped = 0;

  for (const bp of fundMaster.basePairs) {
    const key = `${bp.fundCode}::${bp.unitCode}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    const mf = fundMasterMap.get(bp.fundCode);
    const um = unitMaster.units[bp.unitCode];
    const fSt = fundStatusByCode.get(bp.fundCode);
    if (!mf) continue;
    units.push({
      ...mf,
      unitCode: bp.unitCode,
      unitName: um ? um.unitName : `ไม่พบชื่อในฐานข้อมูล (รหัส ${bp.unitCode})`,
      affiliation: um ? um.affiliation : 'ยังไม่ระบุสังกัด',
      status: fSt?.status ?? 'ขาดการดำเนินการ 2568-2570',
      statusCategory: fSt?.statusCategory ?? 'inactive_2568_2570',
    });
  }

  const prevPairSet = new Set(prevSnap.unitPairs);
  for (const r of parsed.rows) {
    if (r.colYear < 2025) continue;
    const key = `${r.fundCode}::${r.unitCode}`;
    const um = unitMaster.units[r.unitCode];
    if (!um) {
      let entry = unmappedMap.get(r.unitCode);
      if (!entry) {
        entry = { rows: [], years: new Set(), cases: 0 };
        unmappedMap.set(r.unitCode, entry);
      }
      entry.rows.push(r);
      entry.years.add(r.colYear);
      entry.cases += r.caseCount;
    }
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    if (um) newPairsMapped++;
    else newPairsUnmapped++;
    const mf = fundMasterMap.get(r.fundCode);
    const fSt = fundStatusByCode.get(r.fundCode);
    units.push({
      province: mf?.province || r.province,
      district: mf?.district || r.district,
      subdistrict: mf?.subdistrict || r.subdistrict,
      fundCode: r.fundCode,
      fundName: mf?.fundName || r.fundName,
      unitCode: r.unitCode,
      unitName: um ? um.unitName : `ไม่พบชื่อในฐานข้อมูล (รหัส ${r.unitCode})`,
      affiliation: um ? um.affiliation : 'ยังไม่ระบุสังกัด',
      status: fSt?.status ?? 'ขาดการดำเนินการ 2568-2570',
      statusCategory: fSt?.statusCategory ?? 'inactive_2568_2570',
    });
  }

  const unmappedUnitCodes = Array.from(unmappedMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([uc, info]) => {
      const first = info.rows[0];
      const mf = fundMasterMap.get(first.fundCode);
      return {
        unitCode: uc,
        province: mf?.province || first.province,
        district: mf?.district || first.district,
        subdistrict: mf?.subdistrict || first.subdistrict,
        fundCode: first.fundCode,
        fundName: mf?.fundName || first.fundName,
        years: Array.from(info.years).sort(),
        cases: info.cases,
      };
    });

  const provinceMap = new Map<string, ProvinceSummary>();
  const ensureProvince = (name: string): ProvinceSummary => {
    let e = provinceMap.get(name);
    if (!e) {
      e = {
        province: name,
        totalFunds: 0,
        totalUnits: 0,
        approved2570: 0,
        approved2569: 0,
        ending2569: 0,
        inactiveContinuous: 0,
        inactive2568_2570: 0,
        other: 0,
        activeRatePct: 0,
      };
      provinceMap.set(name, e);
    }
    return e;
  };
  const statusMap = new Map<string, StatusSummary>();
  for (const f of funds) {
    const p = ensureProvince(f.province);
    p.totalFunds++;
    if (f.statusCategory === 'approved_2570') p.approved2570++;
    else if (f.statusCategory === 'approved_2569') p.approved2569++;
    else if (f.statusCategory === 'ending_2569') p.ending2569++;
    else if (f.statusCategory === 'inactive_continuous') p.inactiveContinuous++;
    else if (f.statusCategory === 'inactive_2568_2570') p.inactive2568_2570++;
    else p.other++;
    const sKey = f.status || 'ไม่ระบุสถานะ';
    let s = statusMap.get(sKey);
    if (!s) {
      s = { status: sKey, category: f.statusCategory, count: 0, pct: 0 };
      statusMap.set(sKey, s);
    }
    s.count++;
  }
  const affiliationMap = new Map<string, number>();
  for (const u of units) {
    ensureProvince(u.province).totalUnits++;
    const aff = u.affiliation || 'ยังไม่ระบุสังกัด';
    affiliationMap.set(aff, (affiliationMap.get(aff) || 0) + 1);
  }
  const provinces = Array.from(provinceMap.values())
    .map((p) => ({ ...p, activeRatePct: pct(p.approved2569 + p.approved2570, p.totalFunds) }))
    .sort((a, b) => a.province.localeCompare(b.province, 'th'));

  const totalFunds = funds.length;
  const approved2570 = provinces.reduce((a, p) => a + p.approved2570, 0);
  const approved2569 = provinces.reduce((a, p) => a + p.approved2569, 0);
  const ending2569 = provinces.reduce((a, p) => a + p.ending2569, 0);
  const inactiveContinuous = provinces.reduce((a, p) => a + p.inactiveContinuous, 0);
  const inactive2568_2570 = provinces.reduce((a, p) => a + p.inactive2568_2570, 0);
  const activeFunds = approved2569 + approved2570;
  const inactiveTotal = inactiveContinuous + inactive2568_2570;
  const activeCp2569Total = funds.reduce((a, f) => a + (f.activeCp2569 ?? 0), 0);
  const activeCp2570Total = funds.reduce((a, f) => a + (f.activeCp2570 ?? 0), 0);
  const activeCpGrandTotal = activeCp2569Total + activeCp2570Total;

  const statuses = Array.from(statusMap.values())
    .map((s) => ({ ...s, pct: pct(s.count, totalFunds) }))
    .sort((a, b) => CARE_PLAN_STATUS_ORDER.indexOf(a.category) - CARE_PLAN_STATUS_ORDER.indexOf(b.category) || b.count - a.count);
  const affiliations = Array.from(affiliationMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const rawFileName = path.basename(rawPath);
  const dataset: CarePlanDataset = {
    title: 'LTC Care Plan เขต 9',
    asOf: asOfTh,
    fetchedAt: `${cutoffIso}T00:00:00.000Z`,
    sourceSheetId: rawFileName,
    sourceUrl: CARE_PLAN_SHEET_URL,
    totals: {
      funds: totalFunds,
      units: units.length,
      approved2570,
      approved2569,
      activeFunds,
      activeRatePct: pct(activeFunds, totalFunds),
      ending2569,
      endingRatePct: pct(ending2569, totalFunds),
      inactiveContinuous,
      inactive2568_2570,
      inactiveTotal,
      inactiveRatePct: pct(inactiveTotal, totalFunds),
      activeCp2569: activeCp2569Total,
      activeCp2570: activeCp2570Total,
      activeCpTotal: activeCpGrandTotal,
    },
    provinces,
    statuses,
    affiliations,
    funds,
    units,
  };

  const delta = {
    approved2570: approved2570 - prevSnap.totals.approved2570,
    approved2569: approved2569 - prevSnap.totals.approved2569,
    activeFunds: activeFunds - prevSnap.totals.activeFunds,
    activeRatePct: Math.round((dataset.totals.activeRatePct - prevSnap.totals.activeRatePct) * 100) / 100,
    ending2569: ending2569 - prevSnap.totals.ending2569,
    inactiveContinuous: inactiveContinuous - prevSnap.totals.inactiveContinuous,
    inactive2568_2570: inactive2568_2570 - prevSnap.totals.inactive2568_2570,
    inactiveTotal: inactiveTotal - prevSnap.totals.inactiveTotal,
    units: units.length - prevSnap.totals.units,
  };

  const meta = {
    rawFileName,
    baselineAsOf: prevSnap.asOf,
    asOf: asOfTh,
    cutoffIso,
    rawRowCount: parsed.rows.length,
    rawTotalCases: parsed.totalCases,
    activeCp2569: activeCp2569Total,
    activeCp2570: activeCp2570Total,
    activeCpTotal: activeCpGrandTotal,
    waitExcluded2026_2027: waitExcludedTotal,
    rawUniqueFunds: rawByFund.size,
    rawActivePeriodPairs: new Set(parsed.rows.filter((r) => r.colYear >= 2025).map((r) => `${r.fundCode}::${r.unitCode}`)).size,
    baselineOnlyFunds: fundMaster.funds.filter((f) => !rawByFund.has(f.fundCode)).length,
    newFundCodes,
    baselineTotals: prevSnap.totals,
    delta,
    unitMapping: {
      baselineUnitPairs: fundMaster.basePairs.length,
      newPairs2025_2027: newPairsMapped + newPairsUnmapped,
      newPairsMapped,
      newPairsUnmapped,
      unmappedUnitCodes,
    },
    changedFunds,
    invertedDateAnomalies: parsed.invertedDateAnomalies,
  };

  // Build details
  const usedUnits = new Set<string>();
  const byFund: Record<string, CarePlanAgreementRecord[]> = {};
  for (const [fc, fRows] of rawByFund.entries()) {
    const recs: CarePlanAgreementRecord[] = [];
    for (const r of fRows) {
      if (r.caseCount <= 0 || r.colYear <= 0) continue;
      usedUnits.add(r.unitCode);
      const isAnom = Boolean(r.startDate && r.endDate && r.endDate < r.startDate);
      recs.push({
        year: r.colYear,
        unitCode: r.unitCode,
        startDate: r.startDate,
        endDate: r.endDate,
        status: r.colStatus,
        cases: r.caseCount,
        ...(isAnom ? { dateAnomaly: true } : {}),
      });
    }
    recs.sort((a, b) => b.year - a.year || (a.endDate || '9999').localeCompare(b.endDate || '9999') || a.unitCode.localeCompare(b.unitCode));
    if (recs.length > 0) byFund[fc] = recs;
  }
  const unitNames: CarePlanFundDetailsData['unitNames'] = {};
  for (const uc of Array.from(usedUnits).sort()) {
    const um = unitMaster.units[uc];
    if (um) unitNames[uc] = { name: um.unitName, affiliation: um.affiliation };
  }
  const detailsData: CarePlanFundDetailsData = { cutoffIso, unitNames, byFund };

  // Write dated data modules
  const dataFileName = `ltcCarePlan${keyBE}.ts`;
  const detailsFileName = `ltcCarePlan${keyBE}Details.ts`;
  const exportPrefix = `LTC_CARE_PLAN_${keyBE}`;
  fs.writeFileSync(
    path.join(root, 'src/data', dataFileName),
    `/* Auto-generated by scripts/update-ltc-care-plan.ts — do not edit manually */\nimport type { CarePlanDataset } from '../types/carePlan.ts';\nimport type { LtcCarePlanComparisonMeta } from './ltcCarePlan25691227.ts';\n\nexport const ${exportPrefix}_META: LtcCarePlanComparisonMeta = ${JSON.stringify(meta, null, 2)};\n\nexport const ${exportPrefix}: CarePlanDataset = ${JSON.stringify(dataset)};\n`,
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'src/data', detailsFileName),
    `/* Auto-generated by scripts/update-ltc-care-plan.ts — do not edit manually */\nimport type { CarePlanFundDetailsData } from '../types/carePlan.ts';\n\nexport const ${exportPrefix}_DETAILS: CarePlanFundDetailsData = ${JSON.stringify(detailsData)};\n`,
    'utf8',
  );

  // Save snapshot JSON
  const nextSnap: SnapshotFile = {
    key: keyBE,
    asOf: asOfTh,
    cutoffIso,
    rawFileName,
    comparedTo: prevSnap.asOf,
    totals: dataset.totals,
    provinces,
    delta,
    changedFunds,
    fundStatuses: Object.fromEntries(fundStatusByCode.entries()),
    unitPairs: Array.from(seenPairs),
  };
  fs.writeFileSync(path.join(snapshotsDir, `${keyBE}.json`), JSON.stringify(nextSnap, null, 2) + '\n', 'utf8');

  // Update current barrel pointers
  fs.writeFileSync(
    path.join(root, 'src/data/ltcCarePlanCurrent.ts'),
    `/* Auto-updated by scripts/update-ltc-care-plan.ts — points to the latest LTC Care Plan snapshot */\nexport {\n  ${exportPrefix} as LTC_CARE_PLAN_CURRENT,\n  ${exportPrefix}_META as LTC_CARE_PLAN_CURRENT_META,\n} from './${dataFileName}';\nexport type { LtcCarePlanComparisonMeta } from './ltcCarePlan25691227.ts';\n`,
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'src/data/ltcCarePlanCurrentDetails.ts'),
    `/* Auto-updated by scripts/update-ltc-care-plan.ts — points to the latest LTC Care Plan details */\nexport { ${exportPrefix}_DETAILS as LTC_CARE_PLAN_CURRENT_DETAILS } from './${detailsFileName}';\n`,
    'utf8',
  );

  const newlyAddedPairs = Array.from(seenPairs).filter((k) => !prevPairSet.has(k));
  console.log(`Updated LTC Care Plan snapshot: ${keyBE} (${asOfTh}) compared to ${prevKey} (${prevSnap.asOf})`);
  console.log('Delta:', JSON.stringify(delta));
  console.log('Changed funds:', changedFunds.length);
  console.log('New unit pairs since previous snapshot:', newlyAddedPairs.length);
  if (unmappedUnitCodes.length > 0) {
    console.log('\n⚠️  Unmapped NEW unit codes (add these to src/data/ltcUnitMaster.json):');
    for (const u of unmappedUnitCodes) {
      console.log(`  - ${u.unitCode} (fund ${u.fundCode}, ${u.province} · ${u.district}, ${u.cases} CP)`);
    }
  } else {
    console.log('All active unit codes matched Unit Master (100%).');
  }
}

main();
