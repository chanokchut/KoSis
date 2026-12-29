import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, RotateCcw, Search } from 'lucide-react';
import type { LtcSurveyDataset, LtcSurveyFundSummary, LtcSurveyRow } from '../types/ltcSurvey';

type SurveyViewMode = 'funds' | 'units';
type GapFilter = '' | 'has_gap' | 'full' | 'cp_gt_app';
type SortMode = 'area' | 'gap_desc' | 'cov_asc' | 'dep_desc';

const PAGE_SIZE = 50;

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

function coverageColor(pct: number): string {
  if (pct >= 90) return 'text-emerald-700';
  if (pct >= 75) return 'text-sky-700';
  if (pct >= 50) return 'text-amber-700';
  return 'text-rose-700';
}

function coverageBarColor(pct: number): string {
  if (pct >= 90) return 'bg-emerald-600';
  if (pct >= 75) return 'bg-sky-600';
  if (pct >= 50) return 'bg-amber-500';
  return 'bg-rose-600';
}

function formatSigned(n: number, suffix = ''): string {
  if (n > 0) return `+${n.toLocaleString()}${suffix}`;
  return `${n.toLocaleString()}${suffix}`;
}

interface LtcSurveySectionProps {
  survey: LtcSurveyDataset;
  onOpenFund?: (fundCode: string) => void;
}

export function LtcSurveySection({ survey, onOpenFund }: LtcSurveySectionProps) {
  const [viewMode, setViewMode] = useState<SurveyViewMode>('funds');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [gapFilter, setGapFilter] = useState<GapFilter>('');
  const [sortMode, setSortMode] = useState<SortMode>('gap_desc');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const districts = useMemo(() => {
    const set = new Set<string>();
    for (const r of survey.rows) {
      if (province && r.province !== province) continue;
      if (r.district) set.add(r.district);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [survey.rows, province]);

  const filteredFunds = useMemo<LtcSurveyFundSummary[]>(() => {
    const q = search.trim().toLowerCase();
    const list = survey.fundSummaries.filter((f) => {
      if (province && f.province !== province) return false;
      if (district && f.district !== district) return false;
      if (gapFilter === 'has_gap' && f.gapCount <= 0) return false;
      if (gapFilter === 'full' && f.gapCount > 0) return false;
      if (gapFilter === 'cp_gt_app' && f.carePlanCount <= f.approvedProject) return false;
      if (!q) return true;
      return (
        f.fundCode.toLowerCase().includes(q) ||
        f.fundName.toLowerCase().includes(q) ||
        f.province.toLowerCase().includes(q) ||
        f.district.toLowerCase().includes(q) ||
        f.subdistrict.toLowerCase().includes(q)
      );
    });
    if (sortMode === 'gap_desc') {
      return [...list].sort((a, b) => b.gapCount - a.gapCount || a.coveragePct - b.coveragePct);
    }
    if (sortMode === 'cov_asc') {
      return [...list].sort((a, b) => a.coveragePct - b.coveragePct || b.gapCount - a.gapCount);
    }
    if (sortMode === 'dep_desc') {
      return [...list].sort((a, b) => b.totalDependents - a.totalDependents);
    }
    return list;
  }, [survey.fundSummaries, province, district, gapFilter, sortMode, search]);

  const filteredUnits = useMemo<LtcSurveyRow[]>(() => {
    const q = search.trim().toLowerCase();
    const list = survey.rows.filter((r) => {
      if (province && r.province !== province) return false;
      if (district && r.district !== district) return false;
      if (gapFilter === 'has_gap' && r.gapCount <= 0) return false;
      if (gapFilter === 'full' && r.gapCount > 0) return false;
      if (gapFilter === 'cp_gt_app' && r.carePlanCount <= r.approvedProject) return false;
      if (!q) return true;
      return (
        r.unitCode.toLowerCase().includes(q) ||
        r.unitName.toLowerCase().includes(q) ||
        r.fundCode.toLowerCase().includes(q) ||
        r.fundName.toLowerCase().includes(q) ||
        r.province.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.subdistrict.toLowerCase().includes(q)
      );
    });
    if (sortMode === 'gap_desc') {
      return [...list].sort((a, b) => b.gapCount - a.gapCount || a.coveragePct - b.coveragePct);
    }
    if (sortMode === 'cov_asc') {
      return [...list].sort((a, b) => a.coveragePct - b.coveragePct || b.gapCount - a.gapCount);
    }
    if (sortMode === 'dep_desc') {
      return [...list].sort((a, b) => b.totalDependents - a.totalDependents);
    }
    return list;
  }, [survey.rows, province, district, gapFilter, sortMode, search]);

  const activeRowsCount = viewMode === 'units' ? filteredUnits.length : filteredFunds.length;
  const totalPages = Math.max(1, Math.ceil(activeRowsCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pageFunds = filteredFunds.slice(startIdx, startIdx + PAGE_SIZE);
  const pageUnits = filteredUnits.slice(startIdx, startIdx + PAGE_SIZE);

  const hasFilters = Boolean(province || district || gapFilter || search.trim());

  const handleReset = () => {
    setProvince('');
    setDistrict('');
    setGapFilter('');
    setSearch('');
    setPage(1);
  };

  const handleProvinceClick = (prov: string) => {
    setProvince((prev) => (prev === prov ? '' : prov));
    setDistrict('');
    setPage(1);
  };

  const handleExportCsv = () => {
    if (viewMode === 'units') {
      triggerCsvDownload(
        `ltc-dependent-survey-units-${survey.dateStamp}.csv`,
        [
          'จังหวัด',
          'อำเภอ',
          'ตำบล',
          'รหัสกองทุน',
          'ชื่อกองทุน',
          'รหัสหน่วยสำรวจ',
          'ชื่อหน่วยบริการ',
          'สังกัด',
          'อนุมัติโครงการ (ราย)',
          'ได้รับการจัดทำ Care Plan (ราย)',
          'จำนวนผู้มีภาวะพึ่งพิงทั้งหมด',
          'ยังไม่ได้รับ CP (ราย)',
          'ร้อยละครอบคลุม CP',
        ],
        filteredUnits.map((r) => [
          r.province,
          r.district,
          r.subdistrict,
          r.fundCode,
          r.fundName,
          `="${r.unitCode}"`,
          r.unitName,
          r.affiliation,
          String(r.approvedProject),
          String(r.carePlanCount),
          String(r.totalDependents),
          String(r.gapCount),
          r.coveragePct.toFixed(2),
        ]),
      );
    } else {
      triggerCsvDownload(
        `ltc-dependent-survey-funds-${survey.dateStamp}.csv`,
        [
          'จังหวัด',
          'อำเภอ',
          'ตำบล',
          'รหัสกองทุน',
          'ชื่อกองทุน',
          'จำนวนหน่วยสำรวจ',
          'อนุมัติโครงการ (ราย)',
          'ได้รับการจัดทำ Care Plan (ราย)',
          'จำนวนผู้มีภาวะพึ่งพิงทั้งหมด',
          'ยังไม่ได้รับ CP (ราย)',
          'ร้อยละครอบคลุม CP',
        ],
        filteredFunds.map((f) => [
          f.province,
          f.district,
          f.subdistrict,
          f.fundCode,
          f.fundName,
          String(f.unitCount),
          String(f.approvedProject),
          String(f.carePlanCount),
          String(f.totalDependents),
          String(f.gapCount),
          f.coveragePct.toFixed(2),
        ]),
      );
    }
  };

  return (
    <section
      id="dependent-survey"
      aria-label="ข้อมูลผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ"
      className="space-y-4 pt-2"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-3">
        <div>
          <p className="text-xs font-medium text-stone-500">
            ฐานข้อมูลผู้มีภาวะพึ่งพิง (หน่วยจัดบริการสำรวจ) · ข้อมูล ณ {survey.asOf}
          </p>
          <h2 className="text-xl font-bold text-stone-900 mt-0.5">
            ผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ (เขต 9)
          </h2>
          <p className="text-xs text-stone-600 mt-1 tabular-nums">
            {survey.totals.funds.toLocaleString()} กองทุน · {survey.totals.units.toLocaleString()} หน่วยสำรวจ ·{' '}
            {survey.totals.rows.toLocaleString()} รายการคู่กองทุน–หน่วย
            {survey.totals.missingLtcFundsCount > 0
              ? ` · ไม่พบในไฟล์สำรวจ ${survey.totals.missingLtcFundsCount} กองทุน`
              : ''}
            {survey.totals.cpExceedsApprovedRows > 0
              ? ` · ค่าดิบ CP > อนุมัติโครงการ ${survey.totals.cpExceedsApprovedRows} แถว`
              : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          ส่งออก CSV ({viewMode === 'units' ? 'รายหน่วย' : 'รายกองทุน'})
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-stone-500">ผู้มีภาวะพึ่งพิงทั้งหมด</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900 mt-1">
            {survey.totals.totalDependents.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">
            จาก {survey.totals.units.toLocaleString()} หน่วยสำรวจ
            {survey.delta ? ` (${formatSigned(survey.delta.totalDependents)})` : ''}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-sky-700">อนุมัติโครงการ</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900 mt-1">
            {survey.totals.approvedProject.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">
            {survey.totals.coverageApprovedPct.toFixed(2)}% ของทั้งหมด
            {survey.delta ? ` (${formatSigned(survey.delta.approvedProject)})` : ''}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-emerald-700">ได้รับการจัดทำ Care Plan</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900 mt-1">
            {survey.totals.carePlanCount.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">
            ครอบคลุม {survey.totals.coverageCpPct.toFixed(2)}%
            {survey.delta ? ` (${formatSigned(survey.delta.carePlanCount)} / ${formatSigned(survey.delta.coveragePct, '%p')})` : ''}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs font-medium text-rose-700">ยังไม่ได้รับ Care Plan</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900 mt-1">
            {survey.totals.gapCount.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-1 tabular-nums">
            {(100 - survey.totals.coverageCpPct).toFixed(2)}% ของทั้งหมด
            {survey.delta ? ` (${formatSigned(survey.delta.gapCount)})` : ''}
          </p>
        </div>
      </div>

      {/* Province Coverage Strip */}
      <div className="bg-white border border-stone-200 rounded-xl p-5">
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">ความครอบคลุม Care Plan เทียบจำนวนผู้มีภาวะพึ่งพิงรายจังหวัด</h3>
            <p className="text-xs text-stone-500 mt-0.5">คลิกจังหวัดเพื่อกรองตารางด้านล่าง</p>
          </div>
          {province && (
            <button
              type="button"
              onClick={() => {
                setProvince('');
                setDistrict('');
                setPage(1);
              }}
              className="text-xs text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              แสดงทุกจังหวัด
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {survey.provinces.map((p) => {
            const selected = province === p.province;
            return (
              <button
                key={p.province}
                type="button"
                onClick={() => handleProvinceClick(p.province)}
                className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-200'
                    : 'bg-stone-50/70 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-semibold ${selected ? 'text-blue-800' : 'text-stone-900'}`}>
                    {p.province}
                  </span>
                  <span className={`text-sm font-bold font-mono tabular-nums ${coverageColor(p.coveragePct)}`}>
                    {p.coveragePct.toFixed(2)}%
                  </span>
                </div>
                <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full ${coverageBarColor(p.coveragePct)}`}
                    style={{ width: `${Math.min(100, Math.max(2, p.coveragePct))}%` }}
                  />
                </div>
                <div className="mt-2.5 space-y-0.5 text-[11px] text-stone-600 tabular-nums">
                  <p>
                    ได้รับ CP <strong className="font-mono text-stone-900">{p.carePlanCount.toLocaleString()}</strong> /{' '}
                    <span className="font-mono">{p.totalDependents.toLocaleString()}</span> ราย
                  </p>
                  <p>
                    ยังไม่ได้รับ <strong className="font-mono text-rose-700">{p.gapCount.toLocaleString()}</strong> ·{' '}
                    {p.funds} กองทุน · {p.units} หน่วย
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-stone-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="เลือกมุมมองข้อมูลผู้มีภาวะพึ่งพิง"
            className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'funds'}
              onClick={() => {
                setViewMode('funds');
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'funds' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              รวมรายกองทุน ({survey.totals.funds.toLocaleString()})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'units'}
              onClick={() => {
                setViewMode('units');
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'units' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              รายหน่วยสำรวจ ({survey.totals.rows.toLocaleString()})
            </button>
          </div>
          <p className="text-xs text-stone-500 tabular-nums">
            พบ <strong className="text-stone-900">{activeRowsCount.toLocaleString()}</strong> รายการ
            {hasFilters ? ' จากตัวกรองที่เลือก' : ''}
          </p>
        </div>

        {/* Filters */}
        <div className="px-4 sm:px-6 py-3.5 bg-stone-50/70 border-b border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหารหัส/ชื่อกองทุน, รหัส/ชื่อหน่วย, อำเภอ..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              value={province}
              onChange={(e) => {
                setProvince(e.target.value);
                setDistrict('');
                setPage(1);
              }}
              aria-label="กรองตามจังหวัด"
              className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="">ทุกจังหวัด</option>
              {survey.provinces.map((p) => (
                <option key={p.province} value={p.province}>
                  {p.province}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setPage(1);
              }}
              aria-label="กรองตามอำเภอ"
              className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="">ทุกอำเภอ</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              value={gapFilter}
              onChange={(e) => {
                setGapFilter(e.target.value as GapFilter);
                setPage(1);
              }}
              aria-label="กรองสถานะความครอบคลุม"
              className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="">ทุกความครอบคลุม</option>
              <option value="has_gap">ยังมีผู้ที่ไม่ได้รับ CP</option>
              <option value="full">ครอบคลุมครบ 100%</option>
              <option value="cp_gt_app">CP มากกว่าอนุมัติโครงการ</option>
            </select>
          </div>
          <div className="lg:col-span-2 flex gap-1.5">
            <select
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as SortMode);
                setPage(1);
              }}
              aria-label="เรียงลำดับ"
              className="flex-1 min-w-0 px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="gap_desc">ขาดมากสุดก่อน</option>
              <option value="cov_asc">ครอบคลุมต่ำสุดก่อน</option>
              <option value="dep_desc">ผู้พึ่งพิงมากสุดก่อน</option>
              <option value="area">ตามจังหวัด/อำเภอ</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={handleReset}
                title="ล้างตัวกรอง"
                className="px-2.5 py-2 text-stone-600 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {viewMode === 'funds' ? (
            <table className="w-full text-xs border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <th scope="col" className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">รหัส</th>
                  <th scope="col" className="text-left font-semibold px-4 py-2.5">ชื่อกองทุน</th>
                  <th scope="col" className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">จังหวัด / อำเภอ</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">หน่วย</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">อนุมัติโครงการ</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ได้รับ CP</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ทั้งหมด</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ขาด CP</th>
                  <th scope="col" className="text-right font-semibold px-4 py-2.5 whitespace-nowrap">% ครอบคลุม</th>
                </tr>
              </thead>
              <tbody>
                {pageFunds.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-stone-500">
                      ไม่พบข้อมูลที่ตรงกับตัวกรอง
                    </td>
                  </tr>
                ) : (
                  pageFunds.map((f) => (
                    <tr key={f.fundCode} className="border-b border-stone-100 last:border-b-0 hover:bg-stone-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold whitespace-nowrap">
                        {onOpenFund ? (
                          <button
                            type="button"
                            onClick={() => onOpenFund(f.fundCode)}
                            className="text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                            title="คลิกดูรายละเอียดกองทุนนี้"
                          >
                            {f.fundCode}
                          </button>
                        ) : (
                          f.fundCode
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-stone-800">{f.fundName}</td>
                      <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                        {f.province} · {f.district}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-600">
                        {f.unitCount.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-800">
                        {f.approvedProject.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-800 font-medium">
                        {f.carePlanCount.toLocaleString()}
                        {f.carePlanCount > f.approvedProject && (
                          <span className="ml-1 text-[10px] text-amber-700" title="ได้รับ CP มากกว่าจำนวนอนุมัติโครงการ">
                            *
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-900 font-semibold">
                        {f.totalDependents.toLocaleString()}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${f.gapCount > 0 ? 'text-rose-700 font-semibold' : 'text-stone-400'}`}>
                        {f.gapCount > 0 ? f.gapCount.toLocaleString() : '-'}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${coverageColor(f.coveragePct)}`}>
                        {f.coveragePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <th scope="col" className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">หน่วยสำรวจ</th>
                  <th scope="col" className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">กองทุน</th>
                  <th scope="col" className="text-left font-semibold px-4 py-2.5 whitespace-nowrap">จังหวัด / อำเภอ</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">อนุมัติโครงการ</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ได้รับ CP</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ทั้งหมด</th>
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">ขาด CP</th>
                  <th scope="col" className="text-right font-semibold px-4 py-2.5 whitespace-nowrap">% ครอบคลุม</th>
                </tr>
              </thead>
              <tbody>
                {pageUnits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-stone-500">
                      ไม่พบข้อมูลที่ตรงกับตัวกรอง
                    </td>
                  </tr>
                ) : (
                  pageUnits.map((r) => (
                    <tr
                      key={`${r.fundCode}-${r.unitCode}`}
                      className="border-b border-stone-100 last:border-b-0 hover:bg-stone-50/70"
                    >
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-semibold text-stone-900 mr-1.5">{r.unitCode}</span>
                        <span className={r.unitNameMatched ? 'text-stone-800' : 'text-stone-500'}>
                          {r.unitNameMatched ? r.unitName : 'ยังไม่พบชื่อในฐานข้อมูลหน่วยบริการ'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-baseline gap-1.5">
                          {onOpenFund ? (
                            <button
                              type="button"
                              onClick={() => onOpenFund(r.fundCode)}
                              className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer shrink-0"
                            >
                              {r.fundCode}
                            </button>
                          ) : (
                            <span className="font-mono font-semibold text-stone-700 shrink-0">{r.fundCode}</span>
                          )}
                          <span className="text-stone-600 truncate max-w-[220px]" title={r.fundName}>
                            {r.fundName}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                        {r.province} · {r.district}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-800">
                        {r.approvedProject.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-800 font-medium">
                        {r.carePlanCount.toLocaleString()}
                        {r.carePlanCount > r.approvedProject && (
                          <span className="ml-1 text-[10px] text-amber-700" title="ได้รับ CP มากกว่าจำนวนอนุมัติโครงการ">
                            *
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-900 font-semibold">
                        {r.totalDependents.toLocaleString()}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${r.gapCount > 0 ? 'text-rose-700 font-semibold' : 'text-stone-400'}`}>
                        {r.gapCount > 0 ? r.gapCount.toLocaleString() : '-'}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${coverageColor(r.coveragePct)}`}>
                        {r.coveragePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {activeRowsCount > PAGE_SIZE && (
          <div className="px-4 sm:px-6 py-3 border-t border-stone-200 flex items-center justify-between gap-4 text-xs text-stone-600">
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

        <div className="px-4 sm:px-6 py-2.5 bg-stone-50/70 border-t border-stone-100 text-[11px] text-stone-500">
          หมายเหตุ: ค่าที่มีเครื่องหมาย * คือรายการที่ไฟล์ดิบรายงานจำนวนได้รับการจัดทำ Care Plan มากกว่าจำนวนอนุมัติโครงการ ระบบแสดงตามค่าจริงโดยไม่ตัดทอน
        </div>
      </div>

      {/* Missing LTC funds note */}
      {survey.missingLtcFunds.length > 0 && (
        <details className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <summary className="px-5 py-3 text-xs font-medium text-stone-700 cursor-pointer hover:bg-stone-50 flex items-center justify-between gap-2">
            <span>
              กองทุน LTC ที่ยังไม่ปรากฏในไฟล์สำรวจผู้มีภาวะพึ่งพิง ({survey.missingLtcFunds.length} กองทุน)
            </span>
            <span className="text-blue-700">ดูรายชื่อ</span>
          </summary>
          <div className="border-t border-stone-200 px-5 py-3 bg-stone-50/50">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {survey.missingLtcFunds.map((mf) => (
                <div key={mf.fundCode} className="bg-white border border-stone-200 rounded-lg px-3 py-2">
                  <div className="flex items-baseline gap-1.5">
                    {onOpenFund ? (
                      <button
                        type="button"
                        onClick={() => onOpenFund(mf.fundCode)}
                        className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        {mf.fundCode}
                      </button>
                    ) : (
                      <span className="font-mono font-semibold text-stone-900">{mf.fundCode}</span>
                    )}
                    <span className="text-stone-500 text-[11px]">
                      {mf.province} · {mf.district}
                    </span>
                  </div>
                  <p className="text-stone-700 mt-0.5 text-[11px]">{mf.fundName}</p>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
