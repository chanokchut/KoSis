import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  CarePlanDataset,
  CarePlanFundRow,
  CarePlanStatusCategory,
  CarePlanUnitRow,
} from '../types/carePlan';

type ActiveTab = 'funds' | 'units' | 'integration';

const PAGE_SIZE = 50;
const GH_PAGES_BASE = 'https://chanokchut.github.io/KoSis';

function getStatusColor(category: CarePlanStatusCategory): {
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
    case 'ending_2569':
      return {
        bar: 'bg-amber-500',
        text: 'text-amber-800',
        dot: 'bg-amber-500',
        short: 'CP ปี 2568 (สิ้นสุด 2569)',
      };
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
  origin: string;
}

export function CarePlanDashboardView({ origin }: CarePlanDashboardViewProps) {
  const [data, setData] = useState<CarePlanDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<ActiveTab>('funds');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [statusCategory, setStatusCategory] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [lineQuery, setLineQuery] = useState('03968');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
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
      setError(err instanceof Error ? err.message : 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'แดชบอร์ด Care Plan กองทุน LTC เขต 9 — ShortKB';
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [tab, province, district, statusCategory, affiliation, search]);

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

  const filteredFunds = useMemo<CarePlanFundRow[]>(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.funds.filter((f) => {
      if (province && f.province !== province) return false;
      if (district && f.district !== district) return false;
      if (statusCategory && f.statusCategory !== statusCategory) return false;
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
  }, [data, province, district, statusCategory, search]);

  const filteredUnits = useMemo<CarePlanUnitRow[]>(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.units.filter((u) => {
      if (province && u.province !== province) return false;
      if (district && u.district !== district) return false;
      if (statusCategory && u.statusCategory !== statusCategory) return false;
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
  }, [data, province, district, statusCategory, affiliation, search]);

  const activeRowsCount = tab === 'units' ? filteredUnits.length : filteredFunds.length;
  const totalPages = Math.max(1, Math.ceil(activeRowsCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pageFunds = filteredFunds.slice(startIdx, startIdx + PAGE_SIZE);
  const pageUnits = filteredUnits.slice(startIdx, startIdx + PAGE_SIZE);

  const linePreview = useMemo(() => {
    if (!data) return { funds: [] as CarePlanFundRow[], units: [] as CarePlanUnitRow[] };
    const q = lineQuery.trim().toLowerCase();
    if (!q) return { funds: [], units: [] };
    const funds = data.funds
      .filter(
        (f) =>
          f.fundCode.toLowerCase().includes(q) ||
          f.fundName.toLowerCase().includes(q) ||
          f.district.toLowerCase().includes(q) ||
          f.subdistrict.toLowerCase().includes(q),
      )
      .slice(0, 3);
    const units = data.units
      .filter(
        (u) =>
          u.unitCode.toLowerCase().includes(q) ||
          u.unitName.toLowerCase().includes(q) ||
          u.fundCode.toLowerCase().includes(q),
      )
      .slice(0, 3);
    return { funds, units };
  }, [data, lineQuery]);

  const handleResetFilters = () => {
    setProvince('');
    setDistrict('');
    setStatusCategory('');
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

  const handleExportCsv = () => {
    if (!data) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (tab === 'units') {
      triggerCsvDownload(
        `care-plan-ltc-units-${dateStamp}.csv`,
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
      triggerCsvDownload(
        `care-plan-ltc-funds-${dateStamp}.csv`,
        ['จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสกองทุน', 'ชื่อกองทุน', 'สรุปการดำเนินการ', 'CP ปี2570', 'CP ปี2569', 'CP ปี2568'],
        filteredFunds.map((f) => [
          f.province,
          f.district,
          f.subdistrict,
          f.fundCode,
          f.fundName,
          f.status,
          f.cp2570,
          f.cp2569,
          f.cp2568,
        ]),
      );
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const hasFilters = Boolean(province || district || statusCategory || affiliation || search.trim());

  if (loading) {
    return (
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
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

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-2">
          <p className="text-xs text-stone-500">
            สปสช. เขต 9 นครราชสีมา
            <span className="mx-2" aria-hidden="true">·</span>
            <span>ข้อมูล ณ {data.asOf || 'ล่าสุด'}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>ซิงก์สดจาก Google Sheets</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
            การดำเนินการ Care Plan กองทุน LTC เขต 9
          </h1>
          <p className="text-sm text-stone-600 max-w-2xl">
            ติดตามสถานะการจัดทำ Care Plan รายจังหวัด รายกองทุน ({data.totals.funds.toLocaleString()} กองทุน) และหน่วยจัดบริการ ({data.totals.units.toLocaleString()} หน่วย) พร้อมเปิดให้ AI Agent และ LINE OA เรียกใช้ข้อมูลได้
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'กำลังอัปเดต...' : 'อัปเดตข้อมูลล่าสุด'}
          </button>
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
      <section aria-label="สรุปตัวชี้วัดหลัก" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">กองทุน LTC ทั้งหมด</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.funds.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            ครอบคลุม {data.provinces.length} จังหวัด · {data.totals.units.toLocaleString()} หน่วยจัดบริการ
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-emerald-800 font-medium">อนุมัติ Care Plan ปี 2569–2570</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.activeFunds.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.activeRatePct.toFixed(2)}% (ปี 2569: {data.totals.approved2569} · ปี 2570: {data.totals.approved2570})
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-amber-800 font-medium">CP ปี 2568 สิ้นสุดข้อตกลงปี 2569</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.ending2569.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.endingRatePct.toFixed(2)}% · ควรติดตามต่ออายุ
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-rose-800 font-medium">ขาดการดำเนินการ (ต่อเนื่อง/68–70)</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {data.totals.inactiveTotal.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2 tabular-nums">
            คิดเป็น {data.totals.inactiveRatePct.toFixed(2)}% (ต่อเนื่อง: {data.totals.inactiveContinuous} · 68–70: {data.totals.inactive2568_2570})
          </p>
        </div>
      </section>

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
                { key: 'ending_2569', value: p.ending2569, cls: 'bg-amber-500', label: 'CP 2568 สิ้นสุดปี 2569' },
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
                  <div className="flex items-baseline justify-between gap-2 text-sm mb-1.5">
                    <span className={`font-semibold ${isSelected ? 'text-blue-800' : 'text-stone-900'}`}>
                      {p.province}
                    </span>
                    <span className="text-xs text-stone-600 tabular-nums font-mono">
                      อนุมัติแล้ว {p.activeRatePct.toFixed(1)}% · {p.totalFunds} กองทุน · {p.totalUnits} หน่วย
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
              CP 2568 สิ้นสุดปี 2569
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
                  const style = getStatusColor(s.category);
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
        <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-stone-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="เลือกมุมมองข้อมูล Care Plan"
            className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg self-start overflow-x-auto max-w-full"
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
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'integration'}
              onClick={() => setTab('integration')}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'integration'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              เชื่อม AI Agent & LINE OA
            </button>
          </div>

          {tab !== 'integration' && (
            <p className="text-xs text-stone-500 tabular-nums">
              พบ <strong className="text-stone-900">{activeRowsCount.toLocaleString()}</strong> รายการ
              {hasFilters ? ' จากตัวกรองที่เลือก' : ''}
            </p>
          )}
        </div>

        {tab !== 'integration' ? (
          <>
            {/* Filters */}
            <div className="px-4 sm:px-6 py-4 bg-stone-50/70 border-b border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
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
                {data.statuses.map((s) => (
                  <option key={s.category} value={s.category}>
                    {getStatusColor(s.category).short} ({s.count})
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

            {/* Table */}
            <div className="overflow-x-auto">
              {tab === 'funds' ? (
                <table className="w-full text-sm border-collapse min-w-[920px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">รหัสกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">ชื่อกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">จังหวัด / อำเภอ / ตำบล</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">สรุปการดำเนินการ</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">CP ปี 2569</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">CP ปี 2570</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageFunds.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-stone-500">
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
                        const style = getStatusColor(f.statusCategory);
                        return (
                          <tr
                            key={`${f.fundCode}-${f.province}`}
                            className="border-b border-stone-100 hover:bg-stone-50/70 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-mono tabular-nums text-stone-900 font-medium whitespace-nowrap">
                              {f.fundCode}
                            </td>
                            <td className="px-4 py-2.5 text-stone-800">{f.fundName}</td>
                            <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                              {f.province} · {f.district} · {f.subdistrict}
                            </td>
                            <td className={`px-4 py-2.5 font-medium ${style.text}`}>{style.short}</td>
                            <td className="px-4 py-2.5 text-xs text-stone-600 max-w-[220px]">
                              {f.cp2569 || '-'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-stone-600 max-w-[220px]">
                              {f.cp2570 || '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-sm border-collapse min-w-[960px]">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">รหัสหน่วย</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">ชื่อหน่วยบริการ</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">สังกัด</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">รหัสกองทุน</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">จังหวัด / อำเภอ / ตำบล</th>
                      <th scope="col" className="text-left font-semibold px-4 py-3">สถานะกองทุน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageUnits.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-stone-500">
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
                        const style = getStatusColor(u.statusCategory);
                        return (
                          <tr
                            key={`${u.unitCode}-${u.fundCode}-${idx}`}
                            className="border-b border-stone-100 hover:bg-stone-50/70 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-mono tabular-nums text-stone-900 font-medium whitespace-nowrap">
                              {u.unitCode}
                            </td>
                            <td className="px-4 py-2.5 text-stone-800">{u.unitName}</td>
                            <td className="px-4 py-2.5 text-xs text-stone-600 whitespace-nowrap">
                              {u.affiliation}
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums text-stone-700 whitespace-nowrap">
                              {u.fundCode}
                            </td>
                            <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                              {u.province} · {u.district} · {u.subdistrict}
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
              <div className="px-4 sm:px-6 py-3.5 border-t border-stone-200 flex items-center justify-between gap-4 text-xs text-stone-600">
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
          </>
        ) : (
          /* Integration Tab: AI Agent + LINE OA */
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-stone-900">URL พร้อมเชื่อมต่อ AI Agent และ LINE OA</h2>
                <p className="text-sm text-stone-600">
                  ข้อมูลทั้งหมดซิงก์ตรงจาก Google Sheets ต้นทาง และสร้างไฟล์แบบ 2 ระดับบน GitHub Pages อัตโนมัติทุกวันเวลา 08:00 น.
                </p>

                <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
                  {[
                    {
                      key: 'gh-dashboard',
                      label: 'แดชบอร์ด & หน้า HTML สำหรับ Microsoft 365 AI Agent (2 ระดับ)',
                      url: `${GH_PAGES_BASE}/care-plan/`,
                    },
                    {
                      key: 'gh-json',
                      label: 'JSON API สาธารณะสำหรับ LINE OA / Power Automate',
                      url: `${GH_PAGES_BASE}/care-plan-api.json`,
                    },
                    {
                      key: 'live-api',
                      label: 'Live Query API (ค้นหาแบบ ?q=03968 หรือ ?q=J0971)',
                      url: `${origin}/api/care-plan?q=03968`,
                    },
                    {
                      key: 'gh-funds-txt',
                      label: 'ไฟล์ข้อความสรุปกองทุน LTC (Plain Text)',
                      url: `${GH_PAGES_BASE}/care-plan-funds.txt`,
                    },
                    {
                      key: 'gh-units-txt',
                      label: 'ไฟล์ข้อความหน่วยจัดบริการ (Plain Text)',
                      url: `${GH_PAGES_BASE}/care-plan-units.txt`,
                    },
                  ].map((item) => (
                    <div key={item.key} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-stone-700">{item.label}</p>
                        <p className="text-xs font-mono text-blue-700 truncate mt-0.5">{item.url}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(item.key, item.url)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md cursor-pointer"
                        >
                          {copiedKey === item.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedKey === item.key ? 'คัดลอกแล้ว' : 'คัดลอก'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <a
                  href={data.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-stone-600 hover:text-blue-700 hover:underline"
                >
                  เปิดไฟล์ต้นทาง Google Sheets
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Interactive LINE OA Preview */}
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-stone-900">ทดสอบคำตอบสำหรับ LINE OA Bot</h2>
                <p className="text-sm text-stone-600">
                  พิมพ์รหัสหน่วยบริการ (เช่น <code className="font-mono">03968</code>), รหัสกองทุน (เช่น <code className="font-mono">J0971</code>) หรือชื่อตำบล/อำเภอ เพื่อดูตัวอย่างข้อความที่บอทจะตอบกลับ
                </p>
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={lineQuery}
                    onChange={(e) => setLineQuery(e.target.value)}
                    placeholder="เช่น 03968, J0971, กุดเลาะ"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>

                <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3 min-h-[200px]">
                  {linePreview.funds.length === 0 && linePreview.units.length === 0 ? (
                    <p className="text-sm text-stone-500">ไม่พบข้อมูลสำหรับคำค้น “{lineQuery}”</p>
                  ) : (
                    <>
                      {linePreview.units.map((u, i) => (
                        <div key={`${u.unitCode}-${i}`} className="bg-white border border-stone-200 rounded-lg p-3 text-sm space-y-1">
                          <p className="font-semibold text-stone-900">
                            หน่วยจัดบริการ <span className="font-mono">{u.unitCode}</span> {u.unitName}
                          </p>
                          <p className="text-xs text-stone-600">
                            สังกัด: {u.affiliation} · กองทุน {u.fundCode} ({u.subdistrict}, {u.district}, {u.province})
                          </p>
                          <p className={`text-xs font-medium ${getStatusColor(u.statusCategory).text}`}>
                            สถานะ Care Plan: {u.status}
                          </p>
                        </div>
                      ))}
                      {linePreview.funds.map((f) => (
                        <div key={f.fundCode} className="bg-white border border-stone-200 rounded-lg p-3 text-sm space-y-1">
                          <p className="font-semibold text-stone-900">
                            กองทุน <span className="font-mono">{f.fundCode}</span> · {f.fundName}
                          </p>
                          <p className="text-xs text-stone-600">
                            พื้นที่: ต.{f.subdistrict} อ.{f.district} จ.{f.province}
                          </p>
                          <p className={`text-xs font-medium ${getStatusColor(f.statusCategory).text}`}>
                            สถานะ: {f.status}
                          </p>
                          <p className="text-xs text-stone-500">
                            ข้อมูล ณ {data.asOf}
                          </p>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
