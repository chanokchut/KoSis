import type {
  CarePlanDataset,
  CarePlanFundRow,
  CarePlanStatusCategory,
  CarePlanUnitRow,
  ProvinceSummary,
  StatusSummary,
} from '../types/carePlan';

export const CARE_PLAN_SHEET_ID = '1cyxpSqDc1YfGWeSMO0JRJbnmHnGYsyEluKzuVSpe8kc';
export const CARE_PLAN_SHEET_URL = `https://docs.google.com/spreadsheets/d/${CARE_PLAN_SHEET_ID}`;
export const CARE_PLAN_GIDS = {
  summary: '1853241705',
  funds: '936289140',
  units: '1742916574',
} as const;

export const CARE_PLAN_STATUS_ORDER: CarePlanStatusCategory[] = [
  'approved_2570',
  'approved_2569',
  'ending_2569',
  'inactive_continuous',
  'inactive_2568_2570',
  'other',
];

export function classifyCarePlanStatus(status: string): CarePlanStatusCategory {
  const s = (status || '').trim();
  if (s.includes('2570') && s.includes('อนุมัติ')) return 'approved_2570';
  if (s.includes('2569') && s.includes('อนุมัติ')) return 'approved_2569';
  if (s.includes('สิ้นสุดข้อตกลง')) return 'ending_2569';
  if (s.includes('ขาดการดำเนินการต่อเนื่อง')) return 'inactive_continuous';
  if (s.includes('ขาดการดำเนินการ') && s.includes('2568')) return 'inactive_2568_2570';
  return 'other';
}

export function getStatusShortLabel(category: CarePlanStatusCategory): string {
  switch (category) {
    case 'approved_2570':
      return 'อนุมัติ CP ปี 2570';
    case 'approved_2569':
      return 'อนุมัติ CP ปี 2569';
    case 'ending_2569':
      return 'CP 2568 (สิ้นสุด 2569)';
    case 'inactive_continuous':
      return 'ขาดดำเนินการต่อเนื่อง';
    case 'inactive_2568_2570':
      return 'ขาดดำเนินการ 2568–2570';
    default:
      return 'อื่น ๆ';
  }
}

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function formatThaiDateBE(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return '-';
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}`;
}

export function formatThaiSlashDateBE(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y + 543}`;
}

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      continue;
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

function findHeaderRowIndex(rows: string[][], expectedCol: string): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    if (rows[i].some((c) => c === expectedCol)) return i;
  }
  return -1;
}

function extractAsOf(rows: string[][]): string {
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    for (const cell of rows[i]) {
      if (cell.includes('ข้อมูล')) {
        return cell.replace(/^ข้อมูล\s*@?\s*/, '').trim() || cell.trim();
      }
    }
  }
  return '';
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 10000) / 100;
}

async function fetchSheetCsv(gid: string): Promise<string> {
  const url = `https://docs.google.com/spreadsheets/d/${CARE_PLAN_SHEET_ID}/export?format=csv&gid=${gid}`;
  const res = await fetch(url, {
    headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Sheet tab gid=${gid} (HTTP ${res.status})`);
  }
  return res.text();
}

export async function fetchCarePlanDataset(): Promise<CarePlanDataset> {
  const [summaryCsv, fundsCsv, unitsCsv] = await Promise.all([
    fetchSheetCsv(CARE_PLAN_GIDS.summary),
    fetchSheetCsv(CARE_PLAN_GIDS.funds),
    fetchSheetCsv(CARE_PLAN_GIDS.units),
  ]);

  const summaryRows = parseCsv(summaryCsv);
  const fundRowsRaw = parseCsv(fundsCsv);
  const unitRowsRaw = parseCsv(unitsCsv);

  const asOf = extractAsOf(summaryRows) || extractAsOf(fundRowsRaw) || extractAsOf(unitRowsRaw);

  const fundHeaderIdx = findHeaderRowIndex(fundRowsRaw, 'รหัสกองทุน');
  const funds: CarePlanFundRow[] = [];
  if (fundHeaderIdx >= 0) {
    const h = fundRowsRaw[fundHeaderIdx];
    const col = (name: string) => h.findIndex((c) => c === name);
    const iProv = col('จังหวัด');
    const iDist = col('อำเภอ');
    const iSub = col('ตำบล');
    const iCode = col('รหัสกองทุน');
    const iName = col('ชื่อกองทุน');
    const iStatus = col('สรุปการดำเนินการ');
    const i2570 = h.findIndex((c) => c.includes('2570'));
    const i2569 = h.findIndex((c) => c.includes('2569'));
    const i2568 = h.findIndex((c) => c.includes('2568'));

    for (let i = fundHeaderIdx + 1; i < fundRowsRaw.length; i++) {
      const r = fundRowsRaw[i];
      const fundCode = (iCode >= 0 ? r[iCode] : '') || '';
      const province = (iProv >= 0 ? r[iProv] : '') || '';
      if (!fundCode || !province) continue;
      const status = (iStatus >= 0 ? r[iStatus] : '') || '';
      funds.push({
        province,
        district: (iDist >= 0 ? r[iDist] : '') || '',
        subdistrict: (iSub >= 0 ? r[iSub] : '') || '',
        fundCode,
        fundName: (iName >= 0 ? r[iName] : '') || '',
        status,
        statusCategory: classifyCarePlanStatus(status),
        cp2570: (i2570 >= 0 ? r[i2570] : '') || '',
        cp2569: (i2569 >= 0 ? r[i2569] : '') || '',
        cp2568: (i2568 >= 0 ? r[i2568] : '') || '',
      });
    }
  }

  const unitHeaderIdx = findHeaderRowIndex(unitRowsRaw, 'หน่วยจัดบริการ');
  const units: CarePlanUnitRow[] = [];
  if (unitHeaderIdx >= 0) {
    const h = unitRowsRaw[unitHeaderIdx];
    const col = (name: string) => h.findIndex((c) => c === name);
    const iProv = col('จังหวัด');
    const iDist = col('อำเภอ');
    const iSub = col('ตำบล');
    const iFundCode = col('รหัสกองทุน');
    const iFundName = col('ชื่อกองทุน');
    const iUnitCode = col('หน่วยจัดบริการ');
    const iUnitName = col('ชื่อหน่วยบริการ');
    const iAff = col('สังกัด');
    const iStatus = col('สรุปการดำเนินการ');

    for (let i = unitHeaderIdx + 1; i < unitRowsRaw.length; i++) {
      const r = unitRowsRaw[i];
      const unitCode = (iUnitCode >= 0 ? r[iUnitCode] : '') || '';
      const province = (iProv >= 0 ? r[iProv] : '') || '';
      if (!unitCode || !province) continue;
      const status = (iStatus >= 0 ? r[iStatus] : '') || '';
      units.push({
        province,
        district: (iDist >= 0 ? r[iDist] : '') || '',
        subdistrict: (iSub >= 0 ? r[iSub] : '') || '',
        fundCode: (iFundCode >= 0 ? r[iFundCode] : '') || '',
        fundName: (iFundName >= 0 ? r[iFundName] : '') || '',
        unitCode,
        unitName: (iUnitName >= 0 ? r[iUnitName] : '') || '',
        affiliation: (iAff >= 0 ? r[iAff] : '') || '',
        status,
        statusCategory: classifyCarePlanStatus(status),
      });
    }
  }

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
    const aff = u.affiliation || 'ไม่ระบุสังกัด';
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

  return {
    title: 'การดำเนินการ Care Plan กองทุน LTC เขต 9 นครราชสีมา',
    asOf,
    fetchedAt: new Date().toISOString(),
    sourceSheetId: CARE_PLAN_SHEET_ID,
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
    },
    provinces,
    statuses,
    affiliations,
    funds,
    units,
  };
}

export interface CarePlanQueryOptions {
  q?: string;
  province?: string;
  district?: string;
  status?: string;
  limit?: number;
}

export function queryCarePlan(dataset: CarePlanDataset, opts: CarePlanQueryOptions) {
  const q = (opts.q || '').trim().toLowerCase();
  const province = (opts.province || '').trim();
  const district = (opts.district || '').trim();
  const status = (opts.status || '').trim();
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);

  const matchFund = (f: CarePlanFundRow) => {
    if (province && f.province !== province) return false;
    if (district && f.district !== district) return false;
    if (status && f.status !== status && f.statusCategory !== status) return false;
    if (!q) return true;
    return (
      f.fundCode.toLowerCase().includes(q) ||
      f.fundName.toLowerCase().includes(q) ||
      f.province.toLowerCase().includes(q) ||
      f.district.toLowerCase().includes(q) ||
      f.subdistrict.toLowerCase().includes(q) ||
      f.status.toLowerCase().includes(q)
    );
  };

  const matchUnit = (u: CarePlanUnitRow) => {
    if (province && u.province !== province) return false;
    if (district && u.district !== district) return false;
    if (status && u.status !== status && u.statusCategory !== status) return false;
    if (!q) return true;
    return (
      u.unitCode.toLowerCase().includes(q) ||
      u.unitName.toLowerCase().includes(q) ||
      u.fundCode.toLowerCase().includes(q) ||
      u.fundName.toLowerCase().includes(q) ||
      u.affiliation.toLowerCase().includes(q) ||
      u.province.toLowerCase().includes(q) ||
      u.district.toLowerCase().includes(q) ||
      u.subdistrict.toLowerCase().includes(q)
    );
  };

  const matchedFunds = dataset.funds.filter(matchFund);
  const matchedUnits = dataset.units.filter(matchUnit);

  return {
    query: q,
    asOf: dataset.asOf,
    totalMatchedFunds: matchedFunds.length,
    totalMatchedUnits: matchedUnits.length,
    funds: matchedFunds.slice(0, limit),
    units: matchedUnits.slice(0, limit),
  };
}
