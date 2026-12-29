/**
 * Reusable updater for LTC dependent population survey CSV/TSV files
 * (e.g. LTCจำนวนผู้มีภาวะพึ่งพิง_YYYYMMDD.csv).
 *
 * Usage:
 *   npx tsx scripts/update-ltc-survey.ts <path-to-csv> [--as-of=YYYY-MM-DD] [--prev=YYYYMMDD]
 *
 * Features:
 * - Auto-detects UTF-16LE (BOM/no-BOM), UTF-16BE, UTF-8-BOM, or UTF-8
 * - Auto-detects TAB vs comma delimiter and handles quoted CSV fields
 * - Parses Buddhist-era (25691229) or CE (20261229) date from filename
 * - Normalizes 1–4 digit numeric unit codes with leading zeros (padStart(5, '0'))
 * - Joins fund metadata from src/data/ltcFundMaster.json and unit names from src/data/ltcUnitMaster.json
 * - Preserves raw values faithfully (does NOT clamp carePlanCount > approvedProject)
 * - Auto-compares against the latest prior snapshot in src/data/ltcSurveySnapshots/
 * - Writes dated TS module, snapshot JSON, and updates src/data/ltcSurveyCurrent.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import type {
  LtcSurveyDataset,
  LtcSurveyDelta,
  LtcSurveyFundSummary,
  LtcSurveyMissingFund,
  LtcSurveyProvinceSummary,
  LtcSurveyRow,
  LtcSurveySnapshot,
} from '../src/types/ltcSurvey.ts';

const FUND_MASTER_REL = 'src/data/ltcFundMaster.json';
const UNIT_MASTER_REL = 'src/data/ltcUnitMaster.json';
const SNAPSHOTS_DIR_REL = 'src/data/ltcSurveySnapshots';
const CURRENT_REL = 'src/data/ltcSurveyCurrent.ts';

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

const PROVINCE_ORDER = ['ชัยภูมิ', 'นครราชสีมา', 'บุรีรัมย์', 'สุรินทร์'];

interface FundMasterFile {
  funds: Array<{
    fundCode: string;
    fundName: string;
    province: string;
    district: string;
    subdistrict: string;
  }>;
}

interface UnitMasterFile {
  units: Record<string, { unitName: string; affiliation: string }>;
}

function decodeText(buf: Buffer): { text: string; encoding: string } {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: buf.subarray(2).toString('utf16le'), encoding: 'utf16le-bom' };
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.from(buf.subarray(2));
    swapped.swap16();
    return { text: swapped.toString('utf16le'), encoding: 'utf16be-bom' };
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: buf.subarray(3).toString('utf8'), encoding: 'utf8-bom' };
  }
  const sampleLen = Math.min(buf.length, 200);
  let zeroCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) zeroCount++;
  }
  if (sampleLen > 20 && zeroCount > sampleLen * 0.15) {
    return { text: buf.toString('utf16le'), encoding: 'utf16le' };
  }
  return { text: buf.toString('utf8'), encoding: 'utf8' };
}

function parseDelimitedLine(line: string, delim: '\t' | ','): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeUnitCode(raw: string): string {
  const t = String(raw || '').trim();
  if (/^\d{1,4}$/.test(t)) return t.padStart(5, '0');
  return t;
}

function parseIntSafe(raw: string): number {
  const cleaned = String(raw || '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function roundPct(num: number, den: number): number {
  if (den <= 0) return 0;
  return Math.round((num / den) * 10000) / 100;
}

function formatThaiDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const yearBE = Number(m[1]) + 543;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${day} ${MONTHS_TH[monthIdx] || m[2]} ${yearBE}`;
}

function inferDateFromFilename(fileName: string): { cutoffIso: string; dateStamp: string } | null {
  const matches = fileName.match(/(25\d{2}|20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/g);
  if (!matches || matches.length === 0) return null;
  const token = matches[matches.length - 1];
  const rawYear = Number(token.slice(0, 4));
  const mm = token.slice(4, 6);
  const dd = token.slice(6, 8);
  const ceYear = rawYear >= 2400 ? rawYear - 543 : rawYear;
  const beYear = ceYear + 543;
  return {
    cutoffIso: `${ceYear}-${mm}-${dd}`,
    dateStamp: `${beYear}${mm}${dd}`,
  };
}

function findColumnIndex(headers: string[], patterns: RegExp[], fallback: number): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx !== -1) return idx;
  }
  return fallback;
}

function parseArgs(argv: string[]) {
  let filePath = '';
  let asOfOverride = '';
  let prevStamp = '';
  for (const arg of argv) {
    if (arg.startsWith('--as-of=')) {
      asOfOverride = arg.slice('--as-of='.length).trim();
    } else if (arg.startsWith('--prev=')) {
      prevStamp = arg.slice('--prev='.length).trim();
    } else if (!arg.startsWith('--') && !filePath) {
      filePath = arg;
    }
  }
  return { filePath, asOfOverride, prevStamp };
}

function main() {
  const { filePath, asOfOverride, prevStamp } = parseArgs(process.argv.slice(2));
  if (!filePath) {
    console.error('Usage: npx tsx scripts/update-ltc-survey.ts <path-to-csv> [--as-of=YYYY-MM-DD] [--prev=YYYYMMDD]');
    process.exit(1);
  }
  const absInput = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absInput)) {
    console.error(`File not found: ${absInput}`);
    process.exit(1);
  }

  const rawFileName = path.basename(absInput);
  let cutoffIso = '';
  let dateStamp = '';
  if (asOfOverride) {
    const m = asOfOverride.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
      console.error(`Invalid --as-of value (expected YYYY-MM-DD): ${asOfOverride}`);
      process.exit(1);
    }
    const y = Number(m[1]);
    const ceYear = y >= 2400 ? y - 543 : y;
    cutoffIso = `${ceYear}-${m[2]}-${m[3]}`;
    dateStamp = `${ceYear + 543}${m[2]}${m[3]}`;
  } else {
    const inferred = inferDateFromFilename(rawFileName);
    if (!inferred) {
      console.error(`Could not infer date from filename "${rawFileName}". Pass --as-of=YYYY-MM-DD.`);
      process.exit(1);
    }
    cutoffIso = inferred.cutoffIso;
    dateStamp = inferred.dateStamp;
  }
  const asOf = formatThaiDate(cutoffIso);

  const buf = fs.readFileSync(absInput);
  const { text, encoding } = decodeText(buf);
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    console.error('Input file has fewer than 2 non-empty lines.');
    process.exit(1);
  }
  const delim: '\t' | ',' = rawLines[0].includes('\t') ? '\t' : ',';
  const delimiterLabel = delim === '\t' ? 'tab' : 'comma';
  const headers = parseDelimitedLine(rawLines[0], delim).map((h) => h.replace(/^\uFEFF/, '').trim());

  const idxProvince = findColumnIndex(headers, [/^จังหวัด/], 0);
  const idxFundCode = findColumnIndex(headers, [/รหัสกองทุน/], 1);
  const idxUnitCode = findColumnIndex(headers, [/หน่วยสำรวจ|รหัสหน่วย/], 2);
  const idxDistrict = findColumnIndex(headers, [/^อำเภอ/], 3);
  const idxApproved = findColumnIndex(headers, [/อนุมัติโครงการ/], 4);
  const idxCp = findColumnIndex(headers, [/Care\s*Plan|ได้รับการจัดทำ/i], 5);
  const idxDep = findColumnIndex(headers, [/ผู้มีภาวะพึ่งพิงทั้งหมด|ภาวะพึ่งพิง/], 6);

  const fundMaster = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), FUND_MASTER_REL), 'utf8'),
  ) as FundMasterFile;
  const unitMaster = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), UNIT_MASTER_REL), 'utf8'),
  ) as UnitMasterFile;

  const fundByCode = new Map(fundMaster.funds.map((f) => [f.fundCode, f]));

  const seenFundSet = new Set<string>();
  const seenUnitSet = new Set<string>();
  const unmatchedFundsSet = new Set<string>();
  const unmatchedUnitsSet = new Set<string>();
  const byPair: Record<string, [number, number, number]> = {};
  const rows: LtcSurveyRow[] = [];

  let sumApproved = 0;
  let sumCp = 0;
  let sumDep = 0;
  let cpExceedsApprovedRows = 0;

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseDelimitedLine(rawLines[i], delim);
    if (cols.length < 7) continue;
    const provinceRaw = (cols[idxProvince] || '').trim();
    const fundCode = (cols[idxFundCode] || '').trim();
    const unitCode = normalizeUnitCode(cols[idxUnitCode] || '');
    const districtRaw = (cols[idxDistrict] || '').trim();
    if (!fundCode || !unitCode) continue;

    const approvedProject = parseIntSafe(cols[idxApproved]);
    const carePlanCount = parseIntSafe(cols[idxCp]);
    const totalDependents = parseIntSafe(cols[idxDep]);
    const gapCount = totalDependents - carePlanCount;
    const coveragePct = roundPct(carePlanCount, totalDependents);

    const fMeta = fundByCode.get(fundCode);
    const uMeta = unitMaster.units[unitCode];

    if (!fMeta) unmatchedFundsSet.add(fundCode);
    if (!uMeta) unmatchedUnitsSet.add(unitCode);
    seenFundSet.add(fundCode);
    seenUnitSet.add(unitCode);

    sumApproved += approvedProject;
    sumCp += carePlanCount;
    sumDep += totalDependents;
    if (carePlanCount > approvedProject) cpExceedsApprovedRows++;

    const pairKey = `${fundCode}::${unitCode}`;
    byPair[pairKey] = [approvedProject, carePlanCount, totalDependents];

    rows.push({
      province: provinceRaw || fMeta?.province || '',
      district: districtRaw || fMeta?.district || '',
      fundCode,
      fundName: fMeta?.fundName || fundCode,
      subdistrict: fMeta?.subdistrict || '',
      unitCode,
      unitName: uMeta?.unitName || `รหัส ${unitCode}`,
      affiliation: uMeta?.affiliation || '',
      approvedProject,
      carePlanCount,
      totalDependents,
      gapCount,
      coveragePct,
      unitNameMatched: Boolean(uMeta),
    });
  }

  // Sort deterministically by province order -> district -> fundCode -> unitCode
  rows.sort((a, b) => {
    const pa = PROVINCE_ORDER.indexOf(a.province);
    const pb = PROVINCE_ORDER.indexOf(b.province);
    const po = (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
    if (po !== 0) return po;
    const dd = a.district.localeCompare(b.district, 'th');
    if (dd !== 0) return dd;
    const fc = a.fundCode.localeCompare(b.fundCode);
    if (fc !== 0) return fc;
    return a.unitCode.localeCompare(b.unitCode);
  });

  // Aggregate provinces
  const provMap = new Map<
    string,
    {
      rows: number;
      funds: Set<string>;
      units: Set<string>;
      approvedProject: number;
      carePlanCount: number;
      totalDependents: number;
    }
  >();
  // Aggregate funds
  const fundAggMap = new Map<
    string,
    {
      province: string;
      district: string;
      subdistrict: string;
      fundCode: string;
      fundName: string;
      units: Set<string>;
      approvedProject: number;
      carePlanCount: number;
      totalDependents: number;
    }
  >();

  for (const r of rows) {
    let p = provMap.get(r.province);
    if (!p) {
      p = { rows: 0, funds: new Set(), units: new Set(), approvedProject: 0, carePlanCount: 0, totalDependents: 0 };
      provMap.set(r.province, p);
    }
    p.rows++;
    p.funds.add(r.fundCode);
    p.units.add(r.unitCode);
    p.approvedProject += r.approvedProject;
    p.carePlanCount += r.carePlanCount;
    p.totalDependents += r.totalDependents;

    let f = fundAggMap.get(r.fundCode);
    if (!f) {
      f = {
        province: r.province,
        district: r.district,
        subdistrict: r.subdistrict,
        fundCode: r.fundCode,
        fundName: r.fundName,
        units: new Set(),
        approvedProject: 0,
        carePlanCount: 0,
        totalDependents: 0,
      };
      fundAggMap.set(r.fundCode, f);
    }
    f.units.add(r.unitCode);
    f.approvedProject += r.approvedProject;
    f.carePlanCount += r.carePlanCount;
    f.totalDependents += r.totalDependents;
  }

  const provinces: LtcSurveyProvinceSummary[] = Array.from(provMap.entries())
    .sort(([a], [b]) => {
      const ia = PROVINCE_ORDER.indexOf(a);
      const ib = PROVINCE_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([province, v]) => ({
      province,
      rows: v.rows,
      funds: v.funds.size,
      units: v.units.size,
      approvedProject: v.approvedProject,
      carePlanCount: v.carePlanCount,
      totalDependents: v.totalDependents,
      gapCount: v.totalDependents - v.carePlanCount,
      coveragePct: roundPct(v.carePlanCount, v.totalDependents),
    }));

  const fundSummaries: LtcSurveyFundSummary[] = Array.from(fundAggMap.values())
    .sort((a, b) => {
      const pa = PROVINCE_ORDER.indexOf(a.province);
      const pb = PROVINCE_ORDER.indexOf(b.province);
      const po = (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
      if (po !== 0) return po;
      const dd = a.district.localeCompare(b.district, 'th');
      if (dd !== 0) return dd;
      return a.fundCode.localeCompare(b.fundCode);
    })
    .map((f) => ({
      province: f.province,
      district: f.district,
      subdistrict: f.subdistrict,
      fundCode: f.fundCode,
      fundName: f.fundName,
      unitCount: f.units.size,
      approvedProject: f.approvedProject,
      carePlanCount: f.carePlanCount,
      totalDependents: f.totalDependents,
      gapCount: f.totalDependents - f.carePlanCount,
      coveragePct: roundPct(f.carePlanCount, f.totalDependents),
    }));

  const missingLtcFunds: LtcSurveyMissingFund[] = fundMaster.funds
    .filter((f) => !seenFundSet.has(f.fundCode))
    .map((f) => ({
      fundCode: f.fundCode,
      fundName: f.fundName,
      province: f.province,
      district: f.district,
      subdistrict: f.subdistrict,
    }));

  const totals: LtcSurveyDataset['totals'] = {
    rows: rows.length,
    funds: seenFundSet.size,
    units: seenUnitSet.size,
    approvedProject: sumApproved,
    carePlanCount: sumCp,
    totalDependents: sumDep,
    gapCount: sumDep - sumCp,
    gapApprovedCount: sumDep - sumApproved,
    coverageCpPct: roundPct(sumCp, sumDep),
    coverageApprovedPct: roundPct(sumApproved, sumDep),
    cpExceedsApprovedRows,
    unmatchedFundsCount: unmatchedFundsSet.size,
    unmatchedUnitsCount: unmatchedUnitsSet.size,
    missingLtcFundsCount: missingLtcFunds.length,
  };

  // Look up previous snapshot for delta comparison
  const snapshotsDir = path.resolve(process.cwd(), SNAPSHOTS_DIR_REL);
  fs.mkdirSync(snapshotsDir, { recursive: true });
  let delta: LtcSurveyDelta | null = null;
  const availableSnaps = fs
    .readdirSync(snapshotsDir)
    .filter((f) => /^\d{8}\.json$/.test(f))
    .map((f) => f.replace(/\.json$/, ''))
    .filter((s) => s !== dateStamp)
    .sort();
  const chosenPrev = prevStamp && availableSnaps.includes(prevStamp)
    ? prevStamp
    : availableSnaps.filter((s) => s < dateStamp).pop() || '';
  if (chosenPrev) {
    const prevSnap = JSON.parse(
      fs.readFileSync(path.join(snapshotsDir, `${chosenPrev}.json`), 'utf8'),
    ) as LtcSurveySnapshot;
    delta = {
      previousAsOf: prevSnap.asOf,
      previousDateStamp: prevSnap.dateStamp,
      rows: totals.rows - prevSnap.totals.rows,
      funds: totals.funds - prevSnap.totals.funds,
      units: totals.units - prevSnap.totals.units,
      approvedProject: totals.approvedProject - prevSnap.totals.approvedProject,
      carePlanCount: totals.carePlanCount - prevSnap.totals.carePlanCount,
      totalDependents: totals.totalDependents - prevSnap.totals.totalDependents,
      gapCount: totals.gapCount - prevSnap.totals.gapCount,
      coveragePct: Math.round((totals.coverageCpPct - prevSnap.totals.coverageCpPct) * 100) / 100,
    };
  }

  const dataset: LtcSurveyDataset = {
    title: 'ข้อมูลผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ เขต 9',
    asOf,
    cutoffIso,
    dateStamp,
    rawFileName,
    encoding,
    delimiter: delimiterLabel,
    totals,
    provinces,
    fundSummaries,
    missingLtcFunds,
    unmatchedUnitCodes: Array.from(unmatchedUnitsSet).sort(),
    rows,
    delta,
  };

  const snapshot: LtcSurveySnapshot = {
    dateStamp,
    cutoffIso,
    asOf,
    rawFileName,
    totals,
    provinces,
    byPair,
  };

  // Write snapshot JSON
  const snapPath = path.join(snapshotsDir, `${dateStamp}.json`);
  fs.writeFileSync(snapPath, JSON.stringify(snapshot, null, 2), 'utf8');

  // Write dated TS module
  const exportName = `LTC_SURVEY_${dateStamp}`;
  const datedRel = `src/data/ltcSurvey${dateStamp}.ts`;
  const datedPath = path.resolve(process.cwd(), datedRel);
  const tsContent = `/* Auto-generated by scripts/update-ltc-survey.ts from ${rawFileName} */
import type { LtcSurveyDataset } from '../types/ltcSurvey.ts';

export const ${exportName}: LtcSurveyDataset = ${JSON.stringify(dataset, null, 2)};
`;
  fs.writeFileSync(datedPath, tsContent, 'utf8');

  // Update current barrel pointer
  const currentPath = path.resolve(process.cwd(), CURRENT_REL);
  const currentContent = `/* Auto-updated by scripts/update-ltc-survey.ts — points to the latest dependent survey snapshot */
export { ${exportName} as LTC_SURVEY_CURRENT } from './ltcSurvey${dateStamp}.ts';
`;
  fs.writeFileSync(currentPath, currentContent, 'utf8');

  console.log(
    JSON.stringify(
      {
        status: 'ok',
        asOf,
        dateStamp,
        rawFileName,
        encoding,
        delimiter: delimiterLabel,
        outputs: [
          `${SNAPSHOTS_DIR_REL}/${dateStamp}.json`,
          datedRel,
          CURRENT_REL,
        ],
        totals,
        delta,
      },
      null,
      2,
    ),
  );
}

main();
