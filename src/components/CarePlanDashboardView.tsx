import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  CarePlanDataset,
  CarePlanFundDetailsData,
  CarePlanFundRow,
  CarePlanStatusCategory,
  CarePlanUnitRow,
} from '../types/carePlan';
import type { LtcSurveyDataset } from '../types/ltcSurvey';
import { formatThaiDateBE, formatThaiSlashDateBE } from '../lib/carePlanData';
import { CarePlanMap } from './CarePlanMap';
import { CarePlanFundDetailModal } from './CarePlanFundDetailModal';

type ActiveTab = 'funds' | 'units';
type ExpiryGroup = '' | 'lt30' | 'lt90' | 'gt90';
type FundSortKey = 'endDate' | 'fundCode' | 'cp69' | 'cp70' | 'cpTotal';
type SortDir = 'asc' | 'desc';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysUntil(endIso: string, todayIso: string): number {
  return Math.floor(
    (Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400000,
  );
}

function formatDaysTooltip(endIso: string, todayIso: string): string {
  const days = getDaysUntil(endIso, todayIso);
  if (days < 0) return `เลยกำหนดแล้ว ${Math.abs(days).toLocaleString()} วัน (${endIso})`;
  if (days === 0) return `สิ้นสุดวันนี้ (${endIso})`;
  return `เหลือ ${days.toLocaleString()} วัน (${endIso})`;
}

function getExpiryGroup(iso: string | undefined, todayIso: string): ExpiryGroup {
  if (!iso) return '';
  const days = getDaysUntil(iso, todayIso);
  if (days < 30) return 'lt30';
  if (days < 90) return 'lt90';
  return 'gt90';
}

const PAGE_SIZE = 20;

function getStatusColor(category: CarePlanStatusCategory, statusText?: string): {
  bar: string;
  text: string;
  dot: string;
  short: string;
} {
  switch (category) {
    case 'approved_2570':
      return {
        bar: 'bg-sky-600',
        text: 'text-sky-800',
        dot: 'bg-sky-600',
        short: 'อนุมัติ CP ปี 2570',
      };
    case 'approved_2569':
      return {
        bar: 'bg-emerald-600',
        text: 'text-emerald-800',
        dot: 'bg-emerald-600',
        short: 'อนุมัติ CP ปี 2569',
      };
    case 'ending_2569': {
      const s = statusText || '';
      const short = s.includes('ปี 2569') && !s.includes('ปี 2568')
        ? 'อนุมัติ CP ปี 2569 (สิ้นสุด ธ.ค. 69)'
        : s.includes('ปี 2568') && s.includes('ธ.ค.')
          ? 'อนุมัติ CP ปี 2568 (สิ้นสุด ธ.ค. 69)'
          : 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
      return {
        bar: 'bg-amber-500',
        text: 'text-amber-800',
        dot: 'bg-amber-500',
        short,
      };
    }
    case 'inactive_continuous':
      return {
        bar: 'bg-orange-600',
        text: 'text-orange-800',
        dot: 'bg-orange-600',
        short: 'ขาดดำเนินการต่อเนื่อง',
      };
    case 'inactive_2568_2570':
      return {
        bar: 'bg-rose-600',
        text: 'text-rose-800',
        dot: 'bg-rose-600',
        short: 'ขาดดำเนินการ 2568–2570',
      };
    default:
      return {
        bar: 'bg-stone-400',
        text: 'text-stone-700',
        dot: 'bg-stone-400',
        short: 'อื่น ๆ',
      };
  }
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, headers: string[], rows: string[][]) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(escapeCsvCell).join(','));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface CarePlanDashboardViewProps {
  onNavigate?: (path: string) => void;
  datasetOverride?: CarePlanDataset | null;
  pageTitle?: string;
  documentTitle?: string;
  subtitle?: string;
  csvPrefix?: string;
  csvDateStamp?: string;
  headerExtra?: ReactNode;
  headerControls?: ReactNode;
  afterKpiContent?: ReactNode;
  loadFundDetails?: () => Promise<CarePlanFundDetailsData>;
  surveyData?: LtcSurveyDataset | null;
  renderBottomContent?: (openFund: (fundCode: string) => void) => ReactNode;
  embed?: boolean;
}

export function CarePlanDashboardView({
  onNavigate,
  datasetOverride,
  pageTitle,
  documentTitle,
  subtitle,
  csvPrefix = 'care-plan-ltc',
  csvDateStamp,
  headerExtra,
  headerControls,
  afterKpiContent,
  loadFundDetails,
  surveyData = null,
  renderBottomContent,
  embed = false,
}: CarePlanDashboardViewProps = {}) {
  const [data, setData] = useState<CarePlanDataset | null>(datasetOverride ?? null);
  const [loading, setLoading] = useState(!datasetOverride);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<ActiveTab>('funds');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [statusCategory, setStatusCategory] = useState('');
  const [expiryGroup, setExpiryGroup] = useState<ExpiryGroup>('');
  const [affiliation, setAffiliation] = useState('');
  const [search, setSearch] = useState('');
  const [fundSort, setFundSort] = useState<{ key: FundSortKey; dir: SortDir }>({ key: 'endDate', dir: 'asc' });
  const [page, setPage] = useState(1);

  const [selectedFund, setSelectedFund] = useState<CarePlanFundRow | null>(null);
  const [fundDetails, setFundDetails] = useState<CarePlanFundDetailsData | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const ensureFundDetailsLoaded = useCallback(async () => {
    if (!loadFundDetails || fundDetails) return;
    setDetailsLoading(true);
    setDetailsError(null);
    try {
      const loaded = await loadFundDetails();
      setFundDetails(loaded);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'ไม่สามารถโหลดรายละเอียด Care Plan รายกองทุนได้');
    } finally {
      setDetailsLoading(false);
    }
  }, [loadFundDetails, fundDetails]);

  const openFundDetail = useCallback(
    (fundCode: string) => {
      if (!loadFundDetails || !data) return;
      const found = data.funds.find((f) => f.fundCode === fundCode);
      if (!found) return;
      setSelectedFund(found);
      if (!fundDetails) {
        void ensureFundDetailsLoaded();
      }
    },
    [loadFundDetails, data, fundDetails, ensureFundDetailsLoaded],
  );

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const url = forceRefresh ? '/api/care-plan?refresh=1' : '/api/care-plan';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`โหลดข้อมูลไม่สำเร็จ (HTTP ${res.status})`);
      }
      const json = (await res.json()) as CarePlanDataset;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถดึงข้อมูลจากแหล่งข้อมูลได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = documentTitle || 'แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge';
    if (datasetOverride) {
      setData(datasetOverride);
      setLoading(false);
      setError(null);
      return;
    }
    loadData(false);
  }, [datasetOverride, documentTitle, loadData]);

  useEffect(() => {
    setPage(1);
  }, [tab, province, district, statusCategory, expiryGroup, affiliation, search, fundSort]);

  const refIso = useMemo(() => getTodayIso(), []);

  const fundExpiryMap = useMemo(() => {
    const map = new Map<string, ExpiryGroup>();
    if (!data) return map;
    for (const f of data.funds) {
      map.set(f.fundCode, getExpiryGroup(f.earliestEndDate, refIso));
    }
    return map;
  }, [data, refIso]);

  const expiryCounts = useMemo(() => {
    const counts = { lt30: 0, lt90: 0, gt90: 0 };
    if (!data) return counts;
    for (const f of data.funds) {
      const g = getExpiryGroup(f.earliestEndDate, refIso);
      if (g === 'lt30') counts.lt30++;
      else if (g === 'lt90') counts.lt90++;
      else if (g === 'gt90') counts.gt90++;
    }
    return counts;
  }, [data, refIso]);

  const districtOptions = useMemo(() => {
    if (!data) return [];
    const source = tab === 'units' ? data.units : data.funds;
    const set = new Set<string>();
    for (const row of source) {
      if (!province || row.province === province) {
        if (row.district) set.add(row.district);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [data, tab, province]);

  const hasTrackingMetrics = useMemo(
    () => Boolean(data?.funds.some((f) => f.activeCpTotal !== undefined || Boolean(f.earliestEndDate))),
    [data],
  );

  const filteredFunds = useMemo<CarePlanFundRow[]>(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const list = data.funds.filter((f) => {
      if (province && f.province !== province) return false;
      if (district && f.district !== district) return false;
      if (statusCategory && f.statusCategory !== statusCategory) return false;
      if (expiryGroup && getExpiryGroup(f.earliestEndDate, refIso) !== expiryGroup) return false;
      if (!q) return true;
      return (
        f.fundCode.toLowerCase().includes(q) ||
        f.fundName.toLowerCase().includes(q) ||
        f.province.toLowerCase().includes(q) ||
        f.district.toLowerCase().includes(q) ||
        f.subdistrict.toLowerCase().includes(q) ||
        f.status.toLowerCase().includes(q)
      );
    });
    if (!hasTrackingMetrics && fundSort.key !== 'fundCode') return list;
    const mul = fundSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (fundSort.key === 'fundCode') {
        return a.fundCode.localeCompare(b.fundCode) * mul;
      }
      if (fundSort.key === 'cp69') {
        const diff = (a.activeCp2569 ?? 0) - (b.activeCp2569 ?? 0);
        if (diff !== 0) return diff * mul;
      } else if (fundSort.key === 'cp70') {
        const diff = (a.activeCp2570 ?? 0) - (b.activeCp2570 ?? 0);
        if (diff !== 0) return diff * mul;
      } else if (fundSort.key === 'cpTotal') {
        const diff = (a.activeCpTotal ?? 0) - (b.activeCpTotal ?? 0);
        if (diff !== 0) return diff * mul;
      } else {
        const ae = a.earliestEndDate || '';
        const be = b.earliestEndDate || '';
        if (ae && be && ae !== be) return ae.localeCompare(be) * mul;
        if (ae && !be) return -1;
        if (!ae && be) return 1;
      }
      const pv = a.province.localeCompare(b.province, 'th');
      if (pv !== 0) return pv;
      const dt = a.district.localeCompare(b.district, 'th');
      if (dt !== 0) return dt;
      return a.fundCode.localeCompare(b.fundCode);
    });
  }, [data, province, district, statusCategory, expiryGroup, search, hasTrackingMetrics, refIso, fundSort]);

  const toggleFundSort = (key: FundSortKey) => {
    setFundSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const defaultDir: SortDir = key === 'endDate' || key === 'fundCode' ? 'asc' : 'desc';
      return { key, dir: defaultDir };
    });
  };

  const sortIndicator = (key: FundSortKey) => {
    if (fundSort.key !== key) return <span className="ml-1 text-stone-300" aria-hidden="true">↕</span>;
    return <span className="ml-1 text-blue-700" aria-hidden="true">{fundSort.dir === 'asc' ? '▲' : '▼'}</span>;
  };

  const ariaSortAttr = (key: FundSortKey): 'ascending' | 'descending' | 'none' => {
    if (fundSort.key !== key) return 'none';
    return fundSort.dir === 'asc' ? 'ascending' : 'descending';
  };

  const filteredUnits = useMemo<CarePlanUnitRow[]>(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.units.filter((u) => {
      if (province && u.province !== province) return false;
      if (district && u.district !== district) return false;
      if (statusCategory && u.statusCategory !== statusCategory) return false;
      if (expiryGroup && fundExpiryMap.get(u.fundCode) !== expiryGroup) return false;
      if (affiliation && u.affiliation !== affiliation) return false;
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
    });
  }, [data, province, district, statusCategory, expiryGroup, fundExpiryMap, affiliation, search]);

  const activeRowsCount = tab === 'units' ? filteredUnits.length : filteredFunds.length;
  const totalPages = Math.max(1, Math.ceil(activeRowsCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pageFunds = filteredFunds.slice(startIdx, startIdx + PAGE_SIZE);
  const pageUnits = filteredUnits.slice(startIdx, startIdx + PAGE_SIZE);

  const handleResetFilters = () => {
    setProvince('');
    setDistrict('');
    setStatusCategory('');
    setExpiryGroup('');
    setAffiliation('');
    setSearch('');
  };

  const handleProvinceClick = (name: string) => {
    setProvince((prev) => (prev === name ? '' : name));
    setDistrict('');
  };

  const handleStatusClick = (cat: CarePlanStatusCategory) => {
    setStatusCategory((prev) => (prev === cat ? '' : cat));
  };

  const endDateColorClass = (iso?: string): string => {
    if (!iso) return 'text-stone-400';
    const g = getExpiryGroup(iso, refIso);
    if (g === 'lt30') return 'text-rose-700 font-medium';
    if (g === 'lt90') return 'text-amber-700 font-medium';
    return 'text-emerald-700 font-medium';
  };

  const handleExportCsv = () => {
    if (!data) return;
    const dateStamp = csvDateStamp || new Date().toISOString().slice(0, 10);
    if (tab === 'units') {
      triggerCsvDownload(
        `${csvPrefix}-units-${dateStamp}.csv`,
        ['จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสกองทุน', 'ชื่อกองทุน', 'รหัสหน่วยจัดบริการ', 'ชื่อหน่วยบริการ', 'สังกัด', 'สรุปการดำเนินการ'],
        filteredUnits.map((u) => [
          u.province,
          u.district,
          u.subdistrict,
          u.fundCode,
          u.fundName,
          `="${u.unitCode}"`,
          u.unitName,
          u.affiliation,
          u.status,
        ]),
      );
    } else {
      const baseHeaders = ['จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสกองทุน', 'ชื่อกองทุน', 'สรุปการดำเนินการ', 'CP ปี2570', 'CP ปี2569', 'CP ปี2568'];
      const headers = hasTrackingMetrics
        ? [
            ...baseHeaders,
            'จำนวน CP 2569 (ยังไม่สิ้นสุด)',
            'จำนวน CP 2570 (ยังไม่สิ้นสุด)',
            'รวม CP ที่อนุมัติ (2569–2570)',
            'วันที่สิ้นสุดข้อตกลงเร็วที่สุด (ISO)',
            'วันที่สิ้นสุดข้อตกลงเร็วที่สุด (พ.ศ.)',
          ]
        : baseHeaders;
      triggerCsvDownload(
        `${csvPrefix}-funds-${dateStamp}.csv`,
        headers,
        filteredFunds.map((f) => {
          const baseRow = [
            f.province,
            f.district,
            f.subdistrict,
            f.fundCode,
            f.fundName,
            f.status,
            f.cp2570,
            f.cp2569,
            f.cp2568,
          ];
          return hasTrackingMetrics
            ? [
                ...baseRow,
                String(f.activeCp2569 ?? 0),
                String(f.activeCp2570 ?? 0),
                String(f.activeCpTotal ?? 0),
                f.earliestEndDate || '',
                formatThaiSlashDateBE(f.earliestEndDate),
              ]
            : baseRow;
        }),
      );
    }
  };

  const hasFilters = Boolean(province || district || statusCategory || expiryGroup || affiliation || search.trim());

  if (loading) {
    return (
      <div className={`w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 ${embed ? 'py-4' : 'py-8'} space-y-6`}>
        <div className="h-9 w-80 bg-stone-200 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-stone-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-80 bg-white border border-stone-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white border border-stone-200 rounded-xl p-8 max-w-xl">
          <h1 className="text-xl font-semibold text-stone-900">โหลดข้อมูล Care Plan เขต 9 ไม่สำเร็จ</h1>
          <p className="text-sm text-stone-600 mt-2">{error || 'ไม่พบข้อมูลจากต้นทาง'}</p>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            ลองดึงข้อมูลใหม่
          </button>
        </div>
      </div>
    );
  }

  const maxProvinceFunds = Math.max(...data.provinces.map((p) => p.totalFunds), 1);
  const statusFilterOptions = (() => {
    const map = new Map<CarePlanStatusCategory, number>();
    for (const s of data.statuses) {
      map.set(s.category, (map.get(s.category) || 0) + s.count);
    }
    return Array.from(map.entries()).map(([category, count]) => ({ category, count }));
  })();
  const endingFrom2569 = data.statuses
    .filter((s) => s.category === 'ending_2569' && s.status.includes('ปี 2569') && !s.status.includes('ปี 2568'))
    .reduce((sum, s) => sum + s.count, 0);
  const endingFrom2568 = data.statuses
    .filter((s) => s.category === 'ending_2569' && s.status.includes('ปี 2568') && s.status.includes('ธ.ค.'))
    .reduce((sum, s) => sum + s.count, 0);

  return (
    <div className={`w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 ${embed ? 'py-4' : 'py-8'} space-y-6`}>
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-2 min-w-0">
          <p className="text-xs text-stone-500">
            สปสช. เขต 9 นครราชสีมา
            <span className="mx-2" aria-hidden="true">·</span>
            <span>ข้อมูล ณ {data.asOf || 'ล่าสุด'}</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
            {pageTitle || 'การดำเนินการ Care Plan กองทุน LTC เขต 9'}
          </h1>
          <p className="text-sm text-stone-600">
            {subtitle || `ติดตามสถานะการจัดทำ Care Plan รายจังหวัด รายกองทุน (${data.totals.funds.toLocaleString()} กองทุน) และหน่วยจัดบริการ (${data.totals.units.toLocaleString()} หน่วยจัดบริการ)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {headerControls}
          {!embed && headerExtra}
          {!embed && (
            <a
              href="/care-plan/watchlist"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/care-plan/watchlist');
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 border border-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-4 h-4" />
              บัญชีเร่งรัด (Watchlist)
            </a>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            ส่งออก CSV
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <section aria-label="สรุปตัวชี้วัดหลัก" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-stone-500">กองทุน LTC ทั้งหมด</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.funds.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            ครอบคลุม {data.provinces.length} จังหวัด · {data.totals.units.toLocaleString()} หน่วยจัดบริการ
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-emerald-800 font-medium">อนุมัติ Care Plan ปี 2569–2570</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.activeFunds.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.activeRatePct.toFixed(2)}% (ปี 2569: {data.totals.approved2569} · ปี 2570: {data.totals.approved2570})
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-amber-800 font-medium">จะสิ้นสุดข้อตกลง ธ.ค. 2569</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.ending2569.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.endingRatePct.toFixed(2)}%
            {endingFrom2569 > 0 || endingFrom2568 > 0
              ? ` (CP 2569: ${endingFrom2569} · CP 2568: ${endingFrom2568})`
              : ' · ควรติดตามต่ออายุ'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-rose-800 font-medium">ขาดการดำเนินการ (ต่อเนื่อง/68–70)</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.inactiveTotal.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.inactiveRatePct.toFixed(2)}% (ต่อเนื่อง: {data.totals.inactiveContinuous} · 68–70: {data.totals.inactive2568_2570})
          </p>
        </div>
      </section>

      {afterKpiContent}

      {/* Geographic Choropleth Map (4 Provinces / 88 Districts) */}
      <CarePlanMap
        dataset={data}
        survey={surveyData}
        selectedProvince={province}
        selectedDistrict={district}
        onSelectProvince={handleProvinceClick}
        onSelectDistrict={(prov, dist) => {
          if (province === prov && district === dist) {
            setDistrict('');
          } else {
            setProvince(prov);
            setDistrict(dist);
          }
        }}
        onClearSelection={() => {
          setProvince('');
          setDistrict('');
        }}
      />

      {/* 2-Column Visual Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Province Stacked Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-stone-900">สัดส่วนการดำเนินการแยกตามจังหวัด</h2>
              <p className="text-xs text-stone-500 mt-0.5">คลิกที่ชื่อจังหวัดเพื่อกรองตารางด้านล่าง</p>
            </div>
            {province && (
              <button
                type="button"
                onClick={() => {
                  setProvince('');
                  setDistrict('');
                }}
                className="text-xs text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                แสดงทุกจังหวัด
              </button>
            )}
          </div>

          <div className="space-y-4 flex-1">
            {data.provinces.map((p) => {
              const isSelected = province === p.province;
              const widthScale = (p.totalFunds / maxProvinceFunds) * 100;
              const segments = [
                { key: 'approved_2570', value: p.approved2570, cls: 'bg-sky-600', label: 'อนุมัติ CP ปี 2570' },
                { key: 'approved_2569', value: p.approved2569, cls: 'bg-emerald-600', label: 'อนุมัติ CP ปี 2569' },
                { key: 'ending_2569', value: p.ending2569, cls: 'bg-amber-500', label: 'จะสิ้นสุดข้อตกลง ธ.ค. 2569' },
                { key: 'inactive_continuous', value: p.inactiveContinuous, cls: 'bg-orange-600', label: 'ขาดดำเนินการต่อเนื่อง' },
                { key: 'inactive_2568_2570', value: p.inactive2568_2570, cls: 'bg-rose-600', label: 'ขาดดำเนินการ 2568–2570' },
              ];
              return (
                <button
                  key={p.province}
                  type="button"
                  onClick={() => handleProvinceClick(p.province)}
                  className={`w-full text-left p-2 -mx-2 rounded-lg transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm mb-1.5">
                    <span className="inline-flex items-baseline gap-2">
                      <span className={`font-semibold ${isSelected ? 'text-blue-800' : 'text-stone-900'}`}>
                        {p.province}
                      </span>
                      <span className="text-xs text-stone-500 tabular-nums font-mono">
                        กองทุนทั้งหมด {p.totalFunds.toLocaleString()}
                      </span>
                    </span>
                    <span className="text-xs text-stone-600 tabular-nums font-mono">
                      อนุมัติแล้ว {(p.approved2569 + p.approved2570).toLocaleString()} กองทุน ({p.activeRatePct.toFixed(1)}%) · {p.totalUnits.toLocaleString()} หน่วยจัดบริการ
                    </span>
                  </div>
                  <div className="w-full h-5 bg-stone-100 rounded overflow-hidden">
                    <div
                      className="h-full flex"
                      style={{ width: `${Math.max(widthScale, 6)}%` }}
                    >
                      {segments.map((seg) =>
                        seg.value > 0 ? (
                          <div
                            key={seg.key}
                            title={`${p.province} — ${seg.label}: ${seg.value} กองทุน`}
                            className={`h-full ${seg.cls} transition-opacity`}
                            style={{ width: `${(seg.value / p.totalFunds) * 100}%` }}
                          />
                        ) : null,
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap gap-x-4 gap-y-2 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-600" aria-hidden="true" />
              อนุมัติปี 2570
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
              อนุมัติปี 2569
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
              จะสิ้นสุด ธ.ค. 2569
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-orange-600" aria-hidden="true" />
              ขาดต่อเนื่อง
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-600" aria-hidden="true" />
              ขาด 2568–2570
            </span>
          </div>
        </div>

        {/* Status Summary Table */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900">สรุปตามสถานะการดำเนินการ</h2>
              <p className="text-xs text-stone-500 mt-0.5">คลิกแถวเพื่อกรองรายการตามสถานะนั้น</p>
            </div>
            {statusCategory && (
              <button
                type="button"
                onClick={() => setStatusCategory('')}
                className="text-xs text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-xs text-stone-500">
                  <th scope="col" className="text-left font-medium py-2 pr-3">สถานะ</th>
                  <th scope="col" className="text-right font-medium py-2 px-2">กองทุน</th>
                  <th scope="col" className="text-right font-medium py-2 pl-2">ร้อยละ</th>
                </tr>
              </thead>
              <tbody>
                {data.statuses.map((s) => {
                  const style = getStatusColor(s.category, s.status);
                  const active = statusCategory === s.category;
                  return (
                    <tr
                      key={s.status}
                      onClick={() => handleStatusClick(s.category)}
                      className={`border-b border-stone-100 last:border-b-0 cursor-pointer transition-colors ${
                        active ? 'bg-blue-50' : 'hover:bg-stone-50'
                      }`}
                    >
                      <td className="py-2.5 pr-3 text-stone-800">
                        <span className={`font-medium ${active ? 'text-blue-800' : style.text}`}>
                          {style.short}
                        </span>
                        <span className="block text-xs text-stone-500 mt-0.5">{s.status}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-stone-900 whitespace-nowrap">
                        {s.count.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-stone-600 whitespace-nowrap">
                        {s.pct.toFixed(2)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-stone-200 bg-stone-50/70">
                  <td className="py-2.5 pr-3 font-semibold text-stone-900">รวมทั้งหมด</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-stone-900">
                    {data.totals.funds.toLocaleString()}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-stone-700">100.00%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      {/* Main Interactive Explorer */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        {/* Segmented Tab Bar */}
        <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-stone-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div
            role="tablist"
            aria-label="เลือกมุมมองข้อมูล Care Plan"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg self-start max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'funds'}
              onClick={() => setTab('funds')}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'funds'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              รายกองทุน LTC ({data.totals.funds.toLocaleString()})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'units'}
              onClick={() => setTab('units')}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'units'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              หน่วยจัดบริการ ({data.totals.units.toLocaleString()})
            </button>
          </div>

          <p className="text-xs text-stone-500 tabular-nums">
            พบ <strong className="text-stone-900">{activeRowsCount.toLocaleString()}</strong> รายการ
            {hasFilters ? ' จากตัวกรองที่เลือก' : ''}
          </p>
        </div>

        {/* Filters */}
            <div className="px-4 sm:px-6 py-4 bg-stone-50/70 border-b border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 print:hidden">
              <div className="lg:col-span-4 relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === 'units'
                      ? 'ค้นหารหัสหน่วย (เช่น 03968), ชื่อ รพ.สต., กองทุน...'
                      : 'ค้นหารหัสกองทุน (เช่น J0971), ชื่อกองทุน, ตำบล...'
                  }
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
              </div>

              <select
                aria-label="กรองตามจังหวัด"
                value={province}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setDistrict('');
                }}
                className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
              >
                <option value="">ทุกจังหวัด</option>
                {data.provinces.map((p) => (
                  <option key={p.province} value={p.province}>
                    {p.province}
                  </option>
                ))}
              </select>

              <select
                aria-label="กรองตามอำเภอ"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
              >
                <option value="">ทุกอำเภอ</option>
                {districtOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="กรองตามสถานะ"
                value={statusCategory}
                onChange={(e) => setStatusCategory(e.target.value)}
                className={
                  tab === 'units'
                    ? 'lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600'
                    : 'lg:col-span-3 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600'
                }
              >
                <option value="">ทุกสถานะ</option>
                {statusFilterOptions.map((opt) => (
                  <option key={opt.category} value={opt.category}>
                    {getStatusColor(opt.category).short} ({opt.count})
                  </option>
                ))}
              </select>

              {tab === 'units' && (
                <select
                  aria-label="กรองตามสังกัด"
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                >
                  <option value="">ทุกสังกัด</option>
                  {data.affiliations.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name} ({a.count})
                    </option>
                  ))}
                </select>
              )}

              {tab === 'funds' && (
                <div className="lg:col-span-1 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    disabled={!hasFilters}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-stone-600 hover:text-stone-900 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    ล้าง
                  </button>
                </div>
              )}
            </div>

            {hasTrackingMetrics && (
              <div
                role="group"
                aria-label="กรองตามกลุ่มวันสิ้นสุดข้อตกลงเร็วที่สุด"
                className="px-4 sm:px-6 py-3 bg-white border-b border-stone-200 flex flex-wrap items-center gap-2 print:hidden"
              >
                <span className="text-xs font-medium text-stone-600 mr-1 whitespace-nowrap">
                  วันสิ้นสุดข้อตกลงเร็วที่สุด:
                </span>
                <button
                  type="button"
                  aria-pressed={expiryGroup === ''}
                  onClick={() => setExpiryGroup('')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    expiryGroup === ''
                      ? 'bg-stone-900 border-stone-900 text-white'
                      : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  ทั้งหมด
                </button>
                <button
                  type="button"
                  aria-pressed={expiryGroup === 'lt30'}
                  onClick={() => setExpiryGroup((prev) => (prev === 'lt30' ? '' : 'lt30'))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    expiryGroup === 'lt30'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-rose-50/70 border-rose-200 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  น้อยกว่า 30 วัน ({expiryCounts.lt30})
                </button>
                <button
                  type="button"
                  title="30–89 วัน"
                  aria-pressed={expiryGroup === 'lt90'}
                  onClick={() => setExpiryGroup((prev) => (prev === 'lt90' ? '' : 'lt90'))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    expiryGroup === 'lt90'
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : 'bg-amber-50/70 border-amber-200 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  น้อยกว่า 90 วัน ({expiryCounts.lt90})
                </button>
                <button
                  type="button"
                  title="90 วันขึ้นไป"
                  aria-pressed={expiryGroup === 'gt90'}
                  onClick={() => setExpiryGroup((prev) => (prev === 'gt90' ? '' : 'gt90'))}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    expiryGroup === 'gt90'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  มากกว่า 90 วัน ({expiryCounts.gt90})
                </button>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              {tab === 'funds' ? (
                <table className={`w-full text-sm border-collapse ${hasTrackingMetrics ? 'min-w-[1220px]' : 'min-w-[920px]'}`}>
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                      <th scope="col" aria-sort={ariaSortAttr('fundCode')} className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                        <button type="button" onClick={() => toggleFundSort('fundCode')} className="inline-flex items-center hover:text-stone-900 cursor-pointer">
                          รหัสกองทุน{sortIndicator('fundCode')}
                        </button>
                      </th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">ชื่อกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">จังหวัด / อำเภอ</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">สรุปการดำเนินการ</th>
                      {hasTrackingMetrics ? (
                        <>
                          <th scope="col" aria-sort={ariaSortAttr('cp69')} className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                            <button type="button" onClick={() => toggleFundSort('cp69')} className="inline-flex items-center justify-end hover:text-stone-900 cursor-pointer">
                              <span>CP 2569<span className="block text-[10px] font-normal text-stone-500">ยังไม่สิ้นสุด</span></span>{sortIndicator('cp69')}
                            </button>
                          </th>
                          <th scope="col" aria-sort={ariaSortAttr('cp70')} className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                            <button type="button" onClick={() => toggleFundSort('cp70')} className="inline-flex items-center justify-end hover:text-stone-900 cursor-pointer">
                              <span>CP 2570<span className="block text-[10px] font-normal text-stone-500">ยังไม่สิ้นสุด</span></span>{sortIndicator('cp70')}
                            </button>
                          </th>
                          <th scope="col" aria-sort={ariaSortAttr('cpTotal')} className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                            <button type="button" onClick={() => toggleFundSort('cpTotal')} className="inline-flex items-center justify-end hover:text-stone-900 cursor-pointer">
                              <span>รวม CP<span className="block text-[10px] font-normal text-stone-500">69–70</span></span>{sortIndicator('cpTotal')}
                            </button>
                          </th>
                          <th scope="col" aria-sort={ariaSortAttr('endDate')} className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                            <button type="button" onClick={() => toggleFundSort('endDate')} className="inline-flex items-center hover:text-stone-900 cursor-pointer">
                              สิ้นสุดข้อตกลงเร็วที่สุด{sortIndicator('endDate')}
                            </button>
                          </th>
                        </>
                      ) : (
                        <>
                          <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">CP ปี 2569</th>
                          <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">CP ปี 2570</th>
                        </>
                      )}
                      {(!embed || loadFundDetails) && (
                        <th scope="col" className="text-right font-semibold px-4 py-3 whitespace-nowrap print:hidden">
                          {embed ? 'รายละเอียด' : 'ติดตาม'}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {pageFunds.length === 0 ? (
                      <tr>
                        <td colSpan={(hasTrackingMetrics ? 9 : 7) - (embed && !loadFundDetails ? 1 : 0)} className="px-4 py-12 text-center text-stone-500">
                          ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="block mx-auto mt-3 text-sm text-blue-700 hover:underline cursor-pointer"
                          >
                            ล้างตัวกรองทั้งหมด
                          </button>
                        </td>
                      </tr>
                    ) : (
                      pageFunds.map((f) => {
                        const style = getStatusColor(f.statusCategory, f.status);
                        const wlHref = `/care-plan/watchlist?fund=${encodeURIComponent(f.fundCode)}`;
                        return (
                          <tr
                            key={`${f.fundCode}-${f.province}`}
                            onClick={loadFundDetails ? () => openFundDetail(f.fundCode) : undefined}
                            className={`border-b border-stone-100 transition-colors ${
                              loadFundDetails ? 'hover:bg-blue-50/40 cursor-pointer' : 'hover:bg-stone-50/70'
                            }`}
                          >
                            <td className="px-4 py-2.5 font-mono tabular-nums font-medium whitespace-nowrap">
                              {loadFundDetails ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openFundDetail(f.fundCode);
                                  }}
                                  className="text-blue-700 hover:text-blue-900 hover:underline font-semibold cursor-pointer"
                                  title="คลิกดูรายละเอียด Care Plan ทุกปีที่มีข้อมูล"
                                >
                                  {f.fundCode}
                                </button>
                              ) : (
                                <span className="text-stone-900">{f.fundCode}</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-stone-800">{f.fundName}</td>
                            <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                              {f.province} · {f.district}
                            </td>
                            <td className={`px-4 py-2.5 font-medium ${style.text}`}>{style.short}</td>
                            {hasTrackingMetrics ? (
                              <>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-800 whitespace-nowrap">
                                  {(f.activeCp2569 ?? 0) > 0 ? (f.activeCp2569 ?? 0).toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-800 whitespace-nowrap">
                                  {(f.activeCp2570 ?? 0) > 0 ? (f.activeCp2570 ?? 0).toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-stone-900 whitespace-nowrap">
                                  {(f.activeCpTotal ?? 0) > 0 ? (f.activeCpTotal ?? 0).toLocaleString() : '-'}
                                </td>
                                <td
                                  className={`px-4 py-2.5 text-xs font-mono tabular-nums whitespace-nowrap ${endDateColorClass(f.earliestEndDate)}`}
                                  title={
                                    f.earliestEndDate
                                      ? formatDaysTooltip(f.earliestEndDate, refIso)
                                      : 'ไม่มีข้อตกลงปี 2569–2570 ที่ยังไม่สิ้นสุด'
                                  }
                                >
                                  {formatThaiDateBE(f.earliestEndDate)}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-4 py-2.5 text-xs text-stone-600 max-w-[220px]">
                                  {f.cp2569 || '-'}
                                </td>
                                <td className="px-4 py-2.5 text-xs text-stone-600 max-w-[220px]">
                                  {f.cp2570 || '-'}
                                </td>
                              </>
                            )}
                            {(!embed || loadFundDetails) && (
                              <td className="px-4 py-2.5 text-right whitespace-nowrap print:hidden">
                                <div className="inline-flex items-center gap-1.5">
                                  {loadFundDetails && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openFundDetail(f.fundCode);
                                      }}
                                      className="inline-flex items-center px-2.5 py-1 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition-colors cursor-pointer"
                                    >
                                      รายละเอียด
                                    </button>
                                  )}
                                  {!embed && (
                                    <a
                                      href={wlHref}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onNavigate) {
                                          e.preventDefault();
                                          onNavigate(wlHref);
                                        }
                                      }}
                                      className="inline-flex items-center px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                                    >
                                      เร่งรัด
                                    </a>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-sm border-collapse min-w-[1120px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">รหัสหน่วย</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">ชื่อหน่วยบริการ</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">สังกัด</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">รหัสกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">ชื่อกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">จังหวัด / อำเภอ</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">สถานะกองทุน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageUnits.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-stone-500">
                          ไม่พบหน่วยจัดบริการที่ตรงกับเงื่อนไขการค้นหา
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="block mx-auto mt-3 text-sm text-blue-700 hover:underline cursor-pointer"
                          >
                            ล้างตัวกรองทั้งหมด
                          </button>
                        </td>
                      </tr>
                    ) : (
                      pageUnits.map((u, idx) => {
                        const style = getStatusColor(u.statusCategory, u.status);
                        return (
                          <tr
                            key={`${u.unitCode}-${u.fundCode}-${idx}`}
                            className="border-b border-stone-100 hover:bg-stone-50/70 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-mono tabular-nums text-stone-900 font-medium whitespace-nowrap">
                              <a
                                href={`https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=${encodeURIComponent(u.unitCode)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-700 hover:text-blue-900 hover:underline"
                                title={`ดูข้อมูลหน่วยบริการ ${u.unitCode} ที่ระบบทะเบียนหน่วยบริการ สปสช.`}
                              >
                                {u.unitCode}
                              </a>
                            </td>
                            <td className="px-4 py-2.5 text-stone-800">{u.unitName}</td>
                            <td className="px-4 py-2.5 text-xs text-stone-600 whitespace-nowrap">
                              {u.affiliation}
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums whitespace-nowrap">
                              {loadFundDetails ? (
                                <button
                                  type="button"
                                  onClick={() => openFundDetail(u.fundCode)}
                                  className="text-blue-700 hover:text-blue-900 hover:underline font-medium cursor-pointer"
                                  title="คลิกดูรายละเอียด Care Plan ของกองทุนนี้ทุกปี"
                                >
                                  {u.fundCode}
                                </button>
                              ) : (
                                <span className="text-stone-700">{u.fundCode}</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-stone-700">{u.fundName || '-'}</td>
                            <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                              {u.province} · {u.district}
                            </td>
                            <td className={`px-4 py-2.5 font-medium ${style.text}`}>{style.short}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination */}
            {activeRowsCount > PAGE_SIZE && (
              <div className="px-4 sm:px-6 py-3.5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600 print:hidden">
                <span className="tabular-nums">
                  แสดง {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, activeRowsCount)} จาก {activeRowsCount.toLocaleString()} รายการ
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-stone-300 rounded-md hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    ก่อนหน้า
                  </button>
                  <span className="font-mono tabular-nums px-1">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-stone-300 rounded-md hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
      </section>

      {renderBottomContent ? renderBottomContent(openFundDetail) : null}

      {loadFundDetails && (
        <CarePlanFundDetailModal
          fund={selectedFund}
          details={fundDetails}
          loading={detailsLoading}
          error={detailsError}
          onClose={() => setSelectedFund(null)}
          onRetry={ensureFundDetailsLoaded}
          onNavigate={onNavigate}
          asOf={data.asOf}
          embed={embed}
          survey={surveyData}
        />
      )}
    </div>
  );
}
