import fs from 'node:fs';
import path from 'node:path';
import {
  CARE_PLAN_SHEET_URL,
  CARE_PLAN_STATUS_ORDER,
  classifyCarePlanStatus,
  fetchCarePlanDataset,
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

const RAW_CSV_REL = 'public/assets/aistudio/LTC-CP___9_25691227_0a2f2590.csv';
const OUT_FILE_REL = 'src/data/ltcCarePlan25691227.ts';
const OUT_DETAILS_REL = 'src/data/ltcCarePlan25691227Details.ts';
const AS_OF_TH = '27 ธันวาคม 2569';
const CUTOFF_ISO = '2026-12-27';

const MONTHS: Record<string, number> = {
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

function parseDate(y: string, m: string, d: string): string {
  const yy = Number((y || '').trim());
  const mm = MONTHS[(m || '').trim()];
  const dd = Number((d || '').trim());
  if (!yy || !mm || !dd) return '';
  return `${String(yy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 10000) / 100;
}

function parseRawPivotTsv(filePath: string): {
  rows: RawPivotRow[];
  totalCases: number;
  colTotals: Record<string, number>;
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
  const colTotals: Record<string, number> = {};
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
    const startDate = parseDate(c[7], c[9], c[10]);
    const endDate = parseDate(c[11], c[13], c[14]);
    if (startDate && endDate && endDate < startDate) {
      invertedDateAnomalies.push({
        fundCode: last[3],
        unitCode: last[5],
        startDate,
        endDate,
      });
    }

    let emittedForLine = false;
    for (let k = 15; k <= 28; k++) {
      const num = Number((c[k] || '').replace(/,/g, '').trim());
      if (num > 0) {
        const colYear = Number((yrRow[k] || '').trim());
        const colStatus = (hdRow[k] || '').trim();
        const key = `${colYear}_${colStatus}`;
        colTotals[key] = (colTotals[key] || 0) + num;
        totalCases += num;
        emittedForLine = true;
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
          colYear,
          colStatus,
          caseCount: num,
        });
      }
    }
    if (!emittedForLine) {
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

  return { rows, totalCases, colTotals, invertedDateAnomalies };
}

function evaluateFund(fRows: RawPivotRow[]): {
  status: string;
  statusCategory: CarePlanStatusCategory;
  cp2570: string;
  cp2569: string;
  cp2568: string;
  activeCp2569: number;
  activeCp2570: number;
  activeCpTotal: number;
  earliestEndDate: string;
  waitExcluded2026_2027: number;
  cases2025: number;
  cases2026: number;
  cases2027: number;
  casesTotal: number;
} {
  const isValidDateRange = (r: RawPivotRow) => Boolean(r.endDate && (!r.startDate || r.endDate >= r.startDate));

  const r70 = fRows.filter((r) => r.colYear === 2027 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r69 = fRows.filter((r) => r.colYear === 2026 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r68 = fRows.filter((r) => r.colYear === 2025 && isValidDateRange(r) && r.colStatus !== 'WAIT');
  const r69All = fRows.filter((r) => r.colYear === 2026);
  const r70All = fRows.filter((r) => r.colYear === 2027);

  const validMaxEnd = (arr: RawPivotRow[]) =>
    arr
      .map((r) => r.endDate)
      .filter(Boolean)
      .sort()
      .slice(-1)[0] || '';

  const maxEnd69 = validMaxEnd(r69);
  const maxEnd68 = validMaxEnd(r68);

  const activeRows69 = r69.filter((r) => r.endDate >= CUTOFF_ISO);
  const activeRows70 = r70.filter((r) => r.endDate >= CUTOFF_ISO);
  const activeRows68 = r68.filter((r) => r.endDate >= CUTOFF_ISO);
  const activeCp2569 = activeRows69.reduce((a, b) => a + b.caseCount, 0);
  const activeCp2570 = activeRows70.reduce((a, b) => a + b.caseCount, 0);
  const activeCpTotal = activeCp2569 + activeCp2570;
  const earliestEndDate =
    [...activeRows69, ...activeRows70]
      .map((r) => r.endDate)
      .sort()[0] ||
    activeRows68.map((r) => r.endDate).sort()[0] ||
    '';
  const waitExcluded2026_2027 = [...r69All, ...r70All]
    .filter((r) => r.colStatus === 'WAIT')
    .reduce((a, b) => a + b.caseCount, 0);

  const cp2570 =
    r70.length > 0
      ? 'มี CP ปี 2570 - จะสิ้นสุดข้อตกลง ปี2570/71'
      : 'ไม่มีข้อมูล Care Plan เริ่มต้นในปี 2570';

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

  let status = '';
  if (r70.length > 0) {
    status = 'มีการอนุมัติ Care Plan ดำเนินการในปี 2570';
  } else if (r69.length > 0 && maxEnd69 >= '2027-01-01') {
    status = 'มีการอนุมัติ Care Plan ดำเนินการในปี 2569';
  } else if (r69.length > 0 && maxEnd69 >= CUTOFF_ISO) {
    status = 'มี Care Plan ปี 2569 จะสิ้นสุดข้อตกลง ธ.ค. 2569';
  } else if (r68.length > 0 && maxEnd68 >= CUTOFF_ISO) {
    status = 'มี Care Plan ปี 2568 จะสิ้นสุดข้อตกลง ธ.ค. 2569';
  } else if (r69.length > 0 || r68.length > 0) {
    status = 'ขาดการดำเนินการต่อเนื่อง';
  } else {
    status = 'ขาดการดำเนินการ 2568-2570';
  }

  const sumBy = (arr: RawPivotRow[]) => arr.reduce((a, b) => a + b.caseCount, 0);

  return {
    status,
    statusCategory: classifyCarePlanStatus(status),
    cp2570,
    cp2569,
    cp2568,
    activeCp2569,
    activeCp2570,
    activeCpTotal,
    earliestEndDate,
    waitExcluded2026_2027,
    cases2025: sumBy(r68),
    cases2026: sumBy(r69),
    cases2027: sumBy(r70),
    casesTotal: sumBy(fRows),
  };
}

async function main() {
  const root = process.cwd();
  const rawPath = path.join(root, RAW_CSV_REL);
  const outPath = path.join(root, OUT_FILE_REL);

  const parsed = parseRawPivotTsv(rawPath);
  const baseline = await fetchCarePlanDataset();

  const rawByFund = new Map<string, RawPivotRow[]>();
  for (const r of parsed.rows) {
    const arr = rawByFund.get(r.fundCode);
    if (arr) arr.push(r);
    else rawByFund.set(r.fundCode, [r]);
  }

const SUPPLEMENTAL_UNIT_META: Record<string, { unitName: string; affiliation: string }> = {
  '02310': { unitName: 'รพ.สต.จุฬาภรณ์อาทรราษฎร์', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '02630': { unitName: 'รพ.สต.หินดาด', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '02631': { unitName: 'รพ.สต.ห้วยจรเข้', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '04177': { unitName: 'รพ.สต.บ้านบก', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '04393': { unitName: 'รพ.สต.ละหานนา', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '04448': { unitName: 'รพ.สต.บ้านป่าเปือย', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '07837': { unitName: 'รพ.สต.วังกระดาษเงิน', affiliation: 'รัฐนอก สธ.(อปท.)' },
  '08994': { unitName: 'รพ.สต.บ้านไสไทย', affiliation: 'รัฐในสธ.(สังกัด สป.)' },
  '25048': { unitName: 'ศูนย์บริการสาธารณสุขชุมชนเทศบาลจัตุรัส', affiliation: 'รัฐนอก สธ.(อปท.)' },
  Q1207: { unitName: 'ศูนย์พัฒนาคุณภาพชีวิตผู้สูงอายุและคนพิการตำบลกู่กาสิงห์', affiliation: 'เอกชน' },
  Q2811: { unitName: 'ศูนย์พัฒนาและฟื้นฟูคุณภาพชีวิตผู้สูงอายุและผู้มีภาวะพึ่งพิงตำบลทมอ', affiliation: 'เอกชน' },
  Q3083: { unitName: 'ศูนย์พัฒนาและฟื้นฟูคุณภาพชีวิตผู้สูงอายุและผู้มีภาวะพึ่งพิง ในชุมชนเทศบาลตำบลหลวงศิริ', affiliation: 'เอกชน' },
  Q3084: { unitName: 'ศูนย์พัฒนาคุณภาพชีวิตและส่งเสริมอาชีพผู้สูงอายุ ผู้พิการ เทศบาลตำบลรังกาใหญ่', affiliation: 'เอกชน' },
  Q3117: { unitName: 'ศูนย์พัฒนาคุณภาพชีวิตผู้สูงอายุและคนพิการตำบลหมื่นไวย', affiliation: 'เอกชน' },
};

  // Build baseline unit code lookup (unitName + affiliation)
  const unitMetaMap = new Map<string, { unitName: string; affiliation: string }>();
  for (const u of baseline.units) {
    if (!unitMetaMap.has(u.unitCode)) {
      unitMetaMap.set(u.unitCode, {
        unitName: u.unitName,
        affiliation: u.affiliation,
      });
    }
  }
  for (const [code, info] of Object.entries(SUPPLEMENTAL_UNIT_META)) {
    if (!unitMetaMap.has(code)) {
      unitMetaMap.set(code, info);
    }
  }

  // Evaluate all baseline 852 funds (plus any brand-new funds if present in raw CSV)
  const baselineFundMap = new Map(baseline.funds.map((f) => [f.fundCode, f]));
  const funds: CarePlanFundRow[] = [];
  const fundStatusByCode = new Map<string, { status: string; statusCategory: CarePlanStatusCategory }>();
  const changedFunds: Array<{
    fundCode: string;
    fundName: string;
    province: string;
    district: string;
    previousStatus: string;
    previousCategory: CarePlanStatusCategory;
    newStatus: string;
    newCategory: CarePlanStatusCategory;
  }> = [];

  let waitExcludedTotal = 0;
  for (const bf of baseline.funds) {
    const fRows = rawByFund.get(bf.fundCode) || [];
    const evalRes = evaluateFund(fRows);
    waitExcludedTotal += evalRes.waitExcluded2026_2027;
    funds.push({
      province: bf.province,
      district: bf.district,
      subdistrict: bf.subdistrict,
      fundCode: bf.fundCode,
      fundName: bf.fundName,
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
    fundStatusByCode.set(bf.fundCode, {
      status: evalRes.status,
      statusCategory: evalRes.statusCategory,
    });
    if (evalRes.statusCategory !== bf.statusCategory) {
      changedFunds.push({
        fundCode: bf.fundCode,
        fundName: bf.fundName,
        province: bf.province,
        district: bf.district,
        previousStatus: bf.status,
        previousCategory: bf.statusCategory,
        newStatus: evalRes.status,
        newCategory: evalRes.statusCategory,
      });
    }
  }

  // Include any brand-new funds present only in raw CSV (safety guard)
  const newFundCodes: string[] = [];
  for (const [fc, fRows] of rawByFund.entries()) {
    if (baselineFundMap.has(fc)) continue;
    newFundCodes.push(fc);
    const evalRes = evaluateFund(fRows);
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
    fundStatusByCode.set(fc, {
      status: evalRes.status,
      statusCategory: evalRes.statusCategory,
    });
  }

  // Build units: all baseline (fundCode, unitCode) pairs + any new 2025-2027 pairs mapped from baseline
  const units: CarePlanUnitRow[] = [];
  const seenPairs = new Set<string>();

  for (const bu of baseline.units) {
    const key = `${bu.fundCode}::${bu.unitCode}`;
    seenPairs.add(key);
    const fSt = fundStatusByCode.get(bu.fundCode);
    units.push({
      province: bu.province,
      district: bu.district,
      subdistrict: bu.subdistrict,
      fundCode: bu.fundCode,
      fundName: bu.fundName,
      unitCode: bu.unitCode,
      unitName: bu.unitName,
      affiliation: bu.affiliation,
      status: fSt?.status ?? bu.status,
      statusCategory: fSt?.statusCategory ?? bu.statusCategory,
    });
  }

  let newPairsMapped = 0;
  let newPairsUnmapped = 0;
  const unmappedUnits: Array<{
    unitCode: string;
    province: string;
    district: string;
    subdistrict: string;
    fundCode: string;
    fundName: string;
    years: number[];
    cases: number;
  }> = [];
  const unmappedMap = new Map<string, { rows: RawPivotRow[]; years: Set<number>; cases: number }>();

  for (const r of parsed.rows) {
    if (r.colYear < 2025) continue;
    const key = `${r.fundCode}::${r.unitCode}`;
    const mapped = unitMetaMap.get(r.unitCode);
    if (!mapped) {
      let um = unmappedMap.get(r.unitCode);
      if (!um) {
        um = { rows: [], years: new Set(), cases: 0 };
        unmappedMap.set(r.unitCode, um);
      }
      um.rows.push(r);
      um.years.add(r.colYear);
      um.cases += r.caseCount;
    }

    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const bf = baselineFundMap.get(r.fundCode);
    const fSt = fundStatusByCode.get(r.fundCode);
    if (mapped) newPairsMapped++;
    else newPairsUnmapped++;

    units.push({
      province: bf?.province || r.province,
      district: bf?.district || r.district,
      subdistrict: bf?.subdistrict || r.subdistrict,
      fundCode: r.fundCode,
      fundName: bf?.fundName || r.fundName,
      unitCode: r.unitCode,
      unitName: mapped ? mapped.unitName : `ไม่พบชื่อในไฟล์เดิม (รหัส ${r.unitCode})`,
      affiliation: mapped ? mapped.affiliation : 'ยังไม่ระบุสังกัด',
      status: fSt?.status ?? 'ขาดการดำเนินการ 2568-2570',
      statusCategory: fSt?.statusCategory ?? 'inactive_2568_2570',
    });
  }

  for (const [uc, info] of Array.from(unmappedMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const first = info.rows[0];
    const bf = baselineFundMap.get(first.fundCode);
    unmappedUnits.push({
      unitCode: uc,
      province: bf?.province || first.province,
      district: bf?.district || first.district,
      subdistrict: bf?.subdistrict || first.subdistrict,
      fundCode: first.fundCode,
      fundName: bf?.fundName || first.fundName,
      years: Array.from(info.years).sort(),
      cases: info.cases,
    });
  }

  // Aggregate provinces, statuses, affiliations
  const provinceMap = new Map<string, ProvinceSummary>();
  const ensureProvince = (name: string): ProvinceSummary => {
    let entry = provinceMap.get(name);
    if (!entry) {
      entry = {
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
      provinceMap.set(name, entry);
    }
    return entry;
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
    const p = ensureProvince(u.province);
    p.totalUnits++;
    const aff = u.affiliation || 'ยังไม่ระบุสังกัด';
    affiliationMap.set(aff, (affiliationMap.get(aff) || 0) + 1);
  }

  const provinces = Array.from(provinceMap.values())
    .map((p) => ({
      ...p,
      activeRatePct: pct(p.approved2569 + p.approved2570, p.totalFunds),
    }))
    .sort((a, b) => a.province.localeCompare(b.province, 'th'));

  const totalFunds = funds.length;
  const approved2570 = provinces.reduce((acc, p) => acc + p.approved2570, 0);
  const approved2569 = provinces.reduce((acc, p) => acc + p.approved2569, 0);
  const ending2569 = provinces.reduce((acc, p) => acc + p.ending2569, 0);
  const inactiveContinuous = provinces.reduce((acc, p) => acc + p.inactiveContinuous, 0);
  const inactive2568_2570 = provinces.reduce((acc, p) => acc + p.inactive2568_2570, 0);
  const activeFunds = approved2569 + approved2570;
  const inactiveTotal = inactiveContinuous + inactive2568_2570;

  const statuses = Array.from(statusMap.values())
    .map((s) => ({ ...s, pct: pct(s.count, totalFunds) }))
    .sort((a, b) => {
      const ai = CARE_PLAN_STATUS_ORDER.indexOf(a.category);
      const bi = CARE_PLAN_STATUS_ORDER.indexOf(b.category);
      return ai - bi || b.count - a.count;
    });

  const affiliations = Array.from(affiliationMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const activeCp2569Total = funds.reduce((acc, f) => acc + (f.activeCp2569 ?? 0), 0);
  const activeCp2570Total = funds.reduce((acc, f) => acc + (f.activeCp2570 ?? 0), 0);
  const activeCpGrandTotal = activeCp2569Total + activeCp2570Total;

  const dataset: CarePlanDataset = {
    title: 'LTC Care Plan เขต 9',
    asOf: AS_OF_TH,
    fetchedAt: '2026-12-27T00:00:00.000Z',
    sourceSheetId: 'LTC-CPเขต9_25691227.csv',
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

  const baselineOnlyFunds = baseline.funds.filter((bf) => !rawByFund.has(bf.fundCode)).length;
  const raw2025To2027Pairs = new Set(parsed.rows.filter((r) => r.colYear >= 2025).map((r) => `${r.fundCode}::${r.unitCode}`)).size;

  const meta = {
    rawFileName: 'LTC-CPเขต9_25691227.csv',
    baselineAsOf: baseline.asOf,
    asOf: AS_OF_TH,
    cutoffIso: CUTOFF_ISO,
    rawRowCount: parsed.rows.length,
    rawTotalCases: parsed.totalCases,
    activeCp2569: activeCp2569Total,
    activeCp2570: activeCp2570Total,
    activeCpTotal: activeCpGrandTotal,
    waitExcluded2026_2027: waitExcludedTotal,
    rawUniqueFunds: rawByFund.size,
    rawActivePeriodPairs: raw2025To2027Pairs,
    baselineOnlyFunds,
    newFundCodes,
    baselineTotals: baseline.totals,
    delta: {
      approved2570: approved2570 - baseline.totals.approved2570,
      approved2569: approved2569 - baseline.totals.approved2569,
      activeFunds: activeFunds - baseline.totals.activeFunds,
      activeRatePct: Math.round((dataset.totals.activeRatePct - baseline.totals.activeRatePct) * 100) / 100,
      ending2569: ending2569 - baseline.totals.ending2569,
      inactiveContinuous: inactiveContinuous - baseline.totals.inactiveContinuous,
      inactive2568_2570: inactive2568_2570 - baseline.totals.inactive2568_2570,
      inactiveTotal: inactiveTotal - baseline.totals.inactiveTotal,
      units: units.length - baseline.totals.units,
    },
    unitMapping: {
      baselineUnitPairs: baseline.units.length,
      newPairs2025_2027: newPairsMapped + newPairsUnmapped,
      newPairsMapped,
      newPairsUnmapped,
      unmappedUnitCodes: unmappedUnits,
    },
    changedFunds,
    invertedDateAnomalies: parsed.invertedDateAnomalies,
  };

  const fileContent = `/* Auto-generated by scripts/generate-ltc-care-plan-25691227.ts — do not edit manually */
import type { CarePlanDataset, CarePlanStatusCategory } from '../types/carePlan.ts';

export interface LtcCarePlanComparisonMeta {
  rawFileName: string;
  baselineAsOf: string;
  asOf: string;
  cutoffIso: string;
  rawRowCount: number;
  rawTotalCases: number;
  activeCp2569: number;
  activeCp2570: number;
  activeCpTotal: number;
  waitExcluded2026_2027: number;
  rawUniqueFunds: number;
  rawActivePeriodPairs: number;
  baselineOnlyFunds: number;
  newFundCodes: string[];
  baselineTotals: CarePlanDataset['totals'];
  delta: {
    approved2570: number;
    approved2569: number;
    activeFunds: number;
    activeRatePct: number;
    ending2569: number;
    inactiveContinuous: number;
    inactive2568_2570: number;
    inactiveTotal: number;
    units: number;
  };
  unitMapping: {
    baselineUnitPairs: number;
    newPairs2025_2027: number;
    newPairsMapped: number;
    newPairsUnmapped: number;
    unmappedUnitCodes: Array<{
      unitCode: string;
      province: string;
      district: string;
      subdistrict: string;
      fundCode: string;
      fundName: string;
      years: number[];
      cases: number;
    }>;
  };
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
  invertedDateAnomalies: Array<{
    fundCode: string;
    unitCode: string;
    startDate: string;
    endDate: string;
  }>;
}

export const LTC_CARE_PLAN_25691227_META: LtcCarePlanComparisonMeta = ${JSON.stringify(meta, null, 2)};

export const LTC_CARE_PLAN_25691227: CarePlanDataset = ${JSON.stringify(dataset)};
`;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, fileContent, 'utf8');

  // Build per-fund multi-year detail dataset (all years 2023–2027)
  const usedUnitCodes = new Set<string>();
  const byFund: Record<string, CarePlanAgreementRecord[]> = {};
  for (const [fc, fRows] of rawByFund.entries()) {
    const records: CarePlanAgreementRecord[] = [];
    for (const r of fRows) {
      if (r.caseCount <= 0 || r.colYear <= 0) continue;
      usedUnitCodes.add(r.unitCode);
      const isAnomaly = Boolean(r.startDate && r.endDate && r.endDate < r.startDate);
      const rec: CarePlanAgreementRecord = {
        year: r.colYear,
        unitCode: r.unitCode,
        startDate: r.startDate,
        endDate: r.endDate,
        status: r.colStatus,
        cases: r.caseCount,
      };
      if (isAnomaly) rec.dateAnomaly = true;
      records.push(rec);
    }
    records.sort(
      (a, b) =>
        b.year - a.year ||
        (a.endDate || '9999').localeCompare(b.endDate || '9999') ||
        (a.startDate || '').localeCompare(b.startDate || '') ||
        a.unitCode.localeCompare(b.unitCode) ||
        a.status.localeCompare(b.status),
    );
    if (records.length > 0) byFund[fc] = records;
  }

  const unitNames: Record<string, { name: string; affiliation: string }> = {};
  for (const uc of Array.from(usedUnitCodes).sort()) {
    const mapped = unitMetaMap.get(uc);
    if (mapped) {
      unitNames[uc] = { name: mapped.unitName, affiliation: mapped.affiliation };
    }
  }

  const detailsData: CarePlanFundDetailsData = {
    cutoffIso: CUTOFF_ISO,
    unitNames,
    byFund,
  };
  const outDetailsPath = path.join(root, OUT_DETAILS_REL);
  const detailsFileContent = `/* Auto-generated by scripts/generate-ltc-care-plan-25691227.ts — do not edit manually */
import type { CarePlanFundDetailsData } from '../types/carePlan.ts';

export const LTC_CARE_PLAN_25691227_DETAILS: CarePlanFundDetailsData = ${JSON.stringify(detailsData)};
`;
  fs.writeFileSync(outDetailsPath, detailsFileContent, 'utf8');
  const detailRecordTotal = Object.values(byFund).reduce((acc, arr) => acc + arr.length, 0);
  const detailCasesTotal = Object.values(byFund).reduce(
    (acc, arr) => acc + arr.reduce((s, r) => s + r.cases, 0),
    0,
  );

  console.log('Generated:', OUT_FILE_REL);
  console.log('Generated:', OUT_DETAILS_REL, {
    fundsWithDetails: Object.keys(byFund).length,
    detailRecords: detailRecordTotal,
    detailCasesTotal,
    mappedUnitNames: Object.keys(unitNames).length,
    totalUniqueRawUnits: usedUnitCodes.size,
    sizeBytes: fs.statSync(outDetailsPath).size,
  });
  console.log('Totals:', JSON.stringify(dataset.totals));
  console.log('Delta vs baseline (' + baseline.asOf + '):', JSON.stringify(meta.delta));
  console.log('Provinces:', JSON.stringify(dataset.provinces));
  console.log('Changed funds:', changedFunds.length);
  console.log('Unit mapping:', JSON.stringify({
    baselineUnitPairs: meta.unitMapping.baselineUnitPairs,
    newPairs2025_2027: meta.unitMapping.newPairs2025_2027,
    newPairsMapped: meta.unitMapping.newPairsMapped,
    newPairsUnmapped: meta.unitMapping.newPairsUnmapped,
  }));
  console.log('Inverted date anomalies:', JSON.stringify(parsed.invertedDateAnomalies));
  console.log('Raw total cases:', parsed.totalCases, '| raw cell rows:', parsed.rows.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
