import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardList, Download, X } from 'lucide-react';
import type {
  CarePlanAgreementRecord,
  CarePlanFundDetailsData,
  CarePlanFundRow,
  CarePlanStatusCategory,
} from '../types/carePlan';
import type { LtcSurveyDataset } from '../types/ltcSurvey';
import { formatThaiDateBE, formatThaiSlashDateBE } from '../lib/carePlanData';

interface CarePlanFundDetailModalProps {
  fund: CarePlanFundRow | null;
  details: CarePlanFundDetailsData | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry?: () => void;
  onNavigate?: (path: string) => void;
  asOf?: string;
  embed?: boolean;
  survey?: LtcSurveyDataset | null;
}

function getFundStatusMeta(category: CarePlanStatusCategory, statusText?: string): { label: string; badgeClass: string } {
  switch (category) {
    case 'approved_2570':
      return { label: 'อนุมัติ CP ปี 2570', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'approved_2569':
      return { label: 'อนุมัติ CP ปี 2569', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'ending_2569': {
      const s = statusText || '';
      const label = s.includes('ปี 2569') && !s.includes('ปี 2568')
        ? 'อนุมัติ CP ปี 2569 (สิ้นสุด ธ.ค. 69)'
        : s.includes('ปี 2568') && s.includes('ธ.ค.')
          ? 'อนุมัติ CP ปี 2568 (สิ้นสุด ธ.ค. 69)'
          : 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
      return { label, badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    case 'inactive_continuous':
      return { label: 'ขาดดำเนินการต่อเนื่อง', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' };
    case 'inactive_2568_2570':
      return { label: 'ขาดดำเนินการ 2568–2570', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' };
    default:
      return { label: 'อื่น ๆ', badgeClass: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

function getAgreementStatusMeta(status: string): { label: string; cls: string } {
  switch (status) {
    case 'APPROVE':
      return { label: 'APPROVE (อนุมัติแล้ว)', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'AGREEMENT':
      return { label: 'AGREEMENT (ทำข้อตกลง)', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'WAIT':
      return { label: 'WAIT (รอพิจารณา)', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    default:
      return { label: status || '-', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysIso(endIso: string, refIso: string): number {
  return Math.floor(
    (Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${refIso}T00:00:00Z`)) / 86400000,
  );
}

function getEndDateClass(iso?: string, isAnomaly?: boolean, cutoffIso = '2026-12-29'): string {
  if (isAnomaly) return 'text-amber-700 font-medium';
  if (!iso) return 'text-stone-400';
  if (iso < cutoffIso) return 'text-stone-500';
  const days = diffDaysIso(iso, getTodayIso());
  if (days < 30) return 'text-rose-700 font-medium';
  if (days < 90) return 'text-amber-700 font-medium';
  return 'text-emerald-700 font-medium';
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface YearSummaryRow {
  year: number;
  yearBE: number;
  agreement: number;
  approve: number;
  wait: number;
  active: number;
  total: number;
  recordsCount: number;
  unitCount: number;
}

export function CarePlanFundDetailModal({
  fund,
  details,
  loading,
  error,
  onClose,
  onRetry,
  onNavigate,
  asOf = '27 ธันวาคม 2569',
  embed = false,
  survey = null,
}: CarePlanFundDetailModalProps) {
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

  useEffect(() => {
    setSelectedYear('all');
  }, [fund?.fundCode]);

  useEffect(() => {
    if (!fund) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fund, onClose]);

  const cutoffIso = details?.cutoffIso || '2026-12-27';

  const records = useMemo<CarePlanAgreementRecord[]>(() => {
    if (!fund || !details) return [];
    return details.byFund[fund.fundCode] || [];
  }, [fund, details]);

  const fundSurveySummary = useMemo(() => {
    if (!fund || !survey) return null;
    return survey.fundSummaries.find((s) => s.fundCode === fund.fundCode) || null;
  }, [fund, survey]);

  const fundSurveyRows = useMemo(() => {
    if (!fund || !survey) return [];
    return survey.rows.filter((r) => r.fundCode === fund.fundCode);
  }, [fund, survey]);

  const yearSummaries = useMemo<YearSummaryRow[]>(() => {
    const map = new Map<
      number,
      {
        year: number;
        agreement: number;
        approve: number;
        wait: number;
        active: number;
        total: number;
        recordsCount: number;
        units: Set<string>;
      }
    >();
    for (const r of records) {
      let row = map.get(r.year);
      if (!row) {
        row = {
          year: r.year,
          agreement: 0,
          approve: 0,
          wait: 0,
          active: 0,
          total: 0,
          recordsCount: 0,
          units: new Set(),
        };
        map.set(r.year, row);
      }
      row.total += r.cases;
      row.recordsCount += 1;
      row.units.add(r.unitCode);
      if (r.status === 'AGREEMENT') row.agreement += r.cases;
      else if (r.status === 'APPROVE') row.approve += r.cases;
      else if (r.status === 'WAIT') row.wait += r.cases;
      if (r.status !== 'WAIT' && !r.dateAnomaly && r.endDate >= cutoffIso) {
        row.active += r.cases;
      }
    }
    return Array.from(map.values())
      .map((row) => ({
        year: row.year,
        yearBE: row.year + 543,
        agreement: row.agreement,
        approve: row.approve,
        wait: row.wait,
        active: row.active,
        total: row.total,
        recordsCount: row.recordsCount,
        unitCount: row.units.size,
      }))
      .sort((a, b) => b.year - a.year);
  }, [records, cutoffIso]);

  const filteredRecords = useMemo(() => {
    if (selectedYear === 'all') return records;
    return records.filter((r) => r.year === selectedYear);
  }, [records, selectedYear]);

  const stats = useMemo(() => {
    const totalCases = records.reduce((sum, r) => sum + r.cases, 0);
    const unitCodes = new Set(records.map((r) => r.unitCode));
    const waitCases = records.filter((r) => r.status === 'WAIT').reduce((sum, r) => sum + r.cases, 0);
    const hasAnomaly = records.some((r) => r.dateAnomaly);
    const years = yearSummaries.map((y) => y.yearBE);
    const yearRange =
      years.length === 0
        ? '-'
        : years.length === 1
          ? `ปี ${years[0]}`
          : `ปี ${Math.min(...years)}–${Math.max(...years)} (${years.length} ปี)`;
    return {
      totalCases,
      unitCount: unitCodes.size,
      waitCases,
      hasAnomaly,
      yearRange,
    };
  }, [records, yearSummaries]);

  if (!fund) return null;

  const statusMeta = getFundStatusMeta(fund.statusCategory, fund.status);
  const wlHref = `/care-plan/watchlist?fund=${encodeURIComponent(fund.fundCode)}`;

  const handleExportFundCsv = () => {
    const headers = [
      'รหัสกองทุน',
      'ชื่อกองทุน',
      'จังหวัด',
      'อำเภอ',
      'ตำบล',
      'ปีเริ่มต้นข้อตกลง (พ.ศ.)',
      'รหัสหน่วยจัดบริการ',
      'ชื่อหน่วยบริการ',
      'สังกัด',
      'วันที่เริ่มต้นข้อตกลง',
      'วันที่สิ้นสุดข้อตกลง',
      'สถานะข้อตกลง',
      'จำนวน Care Plan',
      'หมายเหตุวันที่',
    ];
    const rows = records.map((r) => {
      const unitInfo = details?.unitNames[r.unitCode];
      const statusLabel =
        r.dateAnomaly
          ? 'วันที่สิ้นสุดก่อนวันเริ่มต้น'
          : r.status === 'WAIT'
            ? 'รอพิจารณา (WAIT)'
            : r.endDate >= cutoffIso
              ? 'ยังไม่สิ้นสุดข้อตกลง'
              : 'สิ้นสุดแล้ว';
      return [
        fund.fundCode,
        fund.fundName,
        fund.province,
        fund.district,
        fund.subdistrict,
        String(r.year + 543),
        `="${r.unitCode}"`,
        unitInfo?.name || `ไม่พบชื่อในไฟล์เดิม (รหัส ${r.unitCode})`,
        unitInfo?.affiliation || 'ยังไม่ระบุสังกัด',
        formatThaiSlashDateBE(r.startDate),
        formatThaiSlashDateBE(r.endDate),
        r.status,
        String(r.cases),
        statusLabel,
      ];
    });
    const lines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ltc-care-plan-${fund.fundCode}-all-years.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderTrackingBadge = (r: CarePlanAgreementRecord) => {
    if (r.dateAnomaly) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border bg-amber-50 text-amber-800 border-amber-200 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          วันที่ผิดปกติ
        </span>
      );
    }
    if (r.status === 'WAIT') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border bg-amber-50 text-amber-800 border-amber-200 whitespace-nowrap">
          รอพิจารณา (WAIT)
        </span>
      );
    }
    if (r.endDate && r.endDate >= cutoffIso) {
      const days = diffDaysIso(r.endDate, getTodayIso());
      if (days < 0) {
        return (
          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border bg-rose-50 text-rose-800 border-rose-200 whitespace-nowrap">
            เลยกำหนด {Math.abs(days)} วัน
          </span>
        );
      }
      if (days < 30) {
        return (
          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border bg-rose-50 text-rose-800 border-rose-200 whitespace-nowrap">
            น้อยกว่า 30 วัน ({days} วัน)
          </span>
        );
      }
      if (days < 90) {
        return (
          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border bg-amber-50 text-amber-800 border-amber-200 whitespace-nowrap">
            น้อยกว่า 90 วัน ({days} วัน)
          </span>
        );
      }
      return (
        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border bg-emerald-50 text-emerald-800 border-emerald-200 whitespace-nowrap">
          มากกว่า 90 วัน ({days} วัน)
        </span>
      );
    }
    return <span className="text-[11px] text-stone-500 whitespace-nowrap">สิ้นสุดแล้ว</span>;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fund-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-900/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4 bg-stone-50/70">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-stone-900 text-white">
                {fund.fundCode}
              </span>
              <span className={`text-xs font-medium px-2 py-0.5 rounded border ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
            <h2 id="fund-detail-title" className="text-lg sm:text-xl font-bold text-stone-900 leading-snug">
              {fund.fundName}
            </h2>
            <p className="text-xs text-stone-600">
              จังหวัด{fund.province} · อำเภอ{fund.district} · ตำบล{fund.subdistrict} · ข้อมูล ณ {asOf}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างรายละเอียด"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {loading ? (
            <div className="space-y-4 py-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-20 bg-stone-100 rounded-xl animate-pulse" />
                ))}
              </div>
              <div className="h-52 bg-stone-100 rounded-xl animate-pulse" />
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-rose-700 font-medium">{error}</p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  ลองโหลดอีกครั้ง
                </button>
              )}
            </div>
          ) : (
            <>
              {/* KPI Summary Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-stone-500">รวม Care Plan ทุกปี</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                    {stats.totalCases.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-1">{stats.yearRange}</p>
                </div>

                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-stone-500">หน่วยจัดบริการ</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                    {stats.unitCount.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-1">
                    {records.length.toLocaleString()} รายการข้อตกลง
                  </p>
                </div>

                <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-emerald-800 font-medium">CP อนุมัติ (2569–2570)</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-0.5">
                    {(fund.activeCpTotal ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-stone-600 mt-1 tabular-nums">
                    2569: {(fund.activeCp2569 ?? 0).toLocaleString()} · 2570: {(fund.activeCp2570 ?? 0).toLocaleString()}
                  </p>
                </div>

                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-stone-500">สิ้นสุดข้อตกลงเร็วที่สุด</p>
                  <p
                    className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                      fund.earliestEndDate ? getEndDateClass(fund.earliestEndDate, false, cutoffIso) : 'text-stone-400'
                    }`}
                  >
                    {formatThaiDateBE(fund.earliestEndDate)}
                  </p>
                  <p className="text-[11px] text-stone-500 mt-1">
                    {fund.earliestEndDate ? 'เฉพาะข้อตกลงปี 2569–2570' : 'ไม่มีข้อตกลงที่ยังไม่สิ้นสุด'}
                  </p>
                </div>
              </div>

              {fundSurveySummary && (
                <div className="bg-sky-50/40 border border-sky-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-semibold text-sky-900">
                      ผู้มีภาวะพึ่งพิงที่หน่วยสำรวจ (ณ {survey?.asOf})
                    </h3>
                    <span className="text-xs font-mono tabular-nums font-semibold text-sky-800">
                      ครอบคลุม {fundSurveySummary.coveragePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div className="bg-white border border-sky-100 rounded-lg px-3 py-2">
                      <span className="block text-[11px] text-stone-500">ทั้งหมด</span>
                      <strong className="font-mono text-stone-900 text-sm">
                        {fundSurveySummary.totalDependents.toLocaleString()}
                      </strong>
                    </div>
                    <div className="bg-white border border-sky-100 rounded-lg px-3 py-2">
                      <span className="block text-[11px] text-stone-500">ได้รับบริการตาม CP</span>
                      <strong className="font-mono text-emerald-700 text-sm">
                        {fundSurveySummary.carePlanCount.toLocaleString()}
                      </strong>
                    </div>
                    <div className="bg-white border border-sky-100 rounded-lg px-3 py-2">
                      <span className="block text-[11px] text-stone-500">ยังไม่ได้จัดทำ CP</span>
                      <strong className={`font-mono text-sm ${fundSurveySummary.gapCount > 0 ? 'text-rose-700' : 'text-stone-400'}`}>
                        {fundSurveySummary.gapCount.toLocaleString()}
                      </strong>
                    </div>
                  </div>
                  {fundSurveyRows.length > 0 && (
                    <div className="overflow-x-auto border border-sky-100 rounded-lg bg-white">
                      <table className="w-full text-[11px] border-collapse min-w-[420px]">
                        <thead>
                          <tr className="bg-sky-50/60 border-b border-sky-100 text-stone-600">
                            <th scope="col" className="text-left font-medium px-2.5 py-1.5">หน่วยสำรวจ</th>
                            <th scope="col" className="text-right font-medium px-2 py-1.5 whitespace-nowrap">ทั้งหมด</th>
                            <th scope="col" className="text-right font-medium px-2 py-1.5 whitespace-nowrap">ได้รับบริการตาม CP</th>
                            <th scope="col" className="text-right font-medium px-2 py-1.5 whitespace-nowrap">ยังไม่ได้จัดทำ CP</th>
                            <th scope="col" className="text-right font-medium px-2.5 py-1.5 whitespace-nowrap">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {fundSurveyRows.map((sr) => (
                            <tr key={sr.unitCode} className="border-b border-stone-100 last:border-b-0">
                              <td className="px-2.5 py-1.5 text-stone-800">
                                <a
                                  href={`https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=${encodeURIComponent(sr.unitCode)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono font-semibold text-blue-700 hover:text-blue-900 hover:underline mr-1"
                                  title={`ดูข้อมูลหน่วยบริการ ${sr.unitCode} ที่ระบบทะเบียนหน่วยบริการ สปสช.`}
                                >
                                  {sr.unitCode}
                                </a>
                                {sr.unitNameMatched ? sr.unitName : 'ยังไม่พบชื่อในฐานข้อมูลหน่วยบริการ'}
                              </td>
                              <td className="px-2 py-1.5 text-right font-mono tabular-nums text-stone-900 font-medium">
                                {sr.totalDependents.toLocaleString()}
                              </td>
                              <td className="px-2 py-1.5 text-right font-mono tabular-nums text-emerald-700">
                                {sr.carePlanCount.toLocaleString()}
                              </td>
                              <td className={`px-2 py-1.5 text-right font-mono tabular-nums ${sr.gapCount > 0 ? 'text-rose-700 font-medium' : 'text-stone-400'}`}>
                                {sr.gapCount > 0 ? sr.gapCount.toLocaleString() : '-'}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-medium text-stone-700">
                                {sr.coveragePct.toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {records.length === 0 ? (
                <div className="bg-stone-50 border border-stone-200 rounded-xl px-5 py-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-stone-800">
                    ไม่พบข้อมูลการจัดทำ Care Plan ในไฟล์ข้อมูลดิบ (ปี 2566–2570)
                  </p>
                  <p className="text-xs text-stone-500">
                    กองทุนนี้อยู่ในฐานข้อมูลเดิม ({fund.status}) แต่ยังไม่มีรายการ Care Plan ในช่วงปี 2566–2570
                  </p>
                </div>
              ) : (
                <>
                  {/* Alerts if anomalies or WAIT */}
                  {(stats.hasAnomaly || stats.waitCases > 0) && (
                    <div className="space-y-2">
                      {stats.waitCases > 0 && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          มี Care Plan สถานะ WAIT (รอพิจารณา) รวม {stats.waitCases.toLocaleString()} ราย — ไม่ถูกนำมานับรวมในยอด CP ที่อนุมัติแล้ว
                        </p>
                      )}
                      {stats.hasAnomaly && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          พบรายการที่วันที่สิ้นสุดก่อนวันที่เริ่มต้นในไฟล์ดิบ ระบบแสดงไว้เพื่อตรวจสอบและไม่นำไปคำนวณวันสิ้นสุดข้อตกลง
                        </p>
                      )}
                    </div>
                  )}

                  {/* Year Selector Tabs */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-stone-600 mr-1">เลือกปีที่มีข้อมูล:</span>
                    <button
                      type="button"
                      onClick={() => setSelectedYear('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedYear === 'all'
                          ? 'bg-stone-900 border-stone-900 text-white'
                          : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      ทุกปี ({stats.totalCases.toLocaleString()})
                    </button>
                    {yearSummaries.map((y) => {
                      const active = selectedYear === y.year;
                      return (
                        <button
                          key={y.year}
                          type="button"
                          onClick={() => setSelectedYear(active ? 'all' : y.year)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                            active
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          ปี {y.yearBE} ({y.total.toLocaleString()})
                        </button>
                      );
                    })}
                  </div>

                  {/* Yearly Summary Table (shown when viewing all years) */}
                  {selectedYear === 'all' && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-stone-800">
                        สรุปจำนวน Care Plan แยกรายปี (คลิกแถวเพื่อดูเฉพาะปีนั้น)
                      </h3>
                      <div className="overflow-x-auto border border-stone-200 rounded-xl">
                        <table className="w-full text-xs border-collapse min-w-[540px]">
                          <thead>
                            <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                              <th scope="col" className="text-left font-semibold px-3.5 py-2.5">ปีเริ่มต้นข้อตกลง (พ.ศ.)</th>
                              <th scope="col" className="text-right font-semibold px-3 py-2.5">หน่วยจัดบริการ</th>
                              <th scope="col" className="text-right font-semibold px-3 py-2.5">AGREEMENT</th>
                              <th scope="col" className="text-right font-semibold px-3 py-2.5">APPROVE</th>
                              <th scope="col" className="text-right font-semibold px-3 py-2.5">WAIT</th>
                              <th scope="col" className="text-right font-semibold px-3 py-2.5">ยังไม่สิ้นสุด</th>
                              <th scope="col" className="text-right font-semibold px-3.5 py-2.5">รวม Care Plan</th>
                            </tr>
                          </thead>
                          <tbody>
                            {yearSummaries.map((y) => (
                              <tr
                                key={y.year}
                                onClick={() => setSelectedYear(y.year)}
                                className="border-b border-stone-100 last:border-b-0 hover:bg-blue-50/50 cursor-pointer transition-colors"
                              >
                                <td className="px-3.5 py-2.5 font-semibold text-blue-700 whitespace-nowrap">
                                  ปี {y.yearBE}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-700">
                                  {y.unitCount.toLocaleString()}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-800">
                                  {y.agreement > 0 ? y.agreement.toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-800">
                                  {y.approve > 0 ? y.approve.toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                                  {y.wait > 0 ? y.wait.toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-emerald-700">
                                  {y.active > 0 ? y.active.toLocaleString() : '-'}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-stone-900">
                                  {y.total.toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Detailed Agreement Records Table */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-stone-800">
                        รายละเอียดข้อตกลง Care Plan{' '}
                        {selectedYear === 'all' ? 'ทุกปีที่มีข้อมูล' : `ปี ${selectedYear + 543}`} (
                        {filteredRecords.length.toLocaleString()} รายการ)
                      </h3>
                    </div>
                    <div className="overflow-x-auto border border-stone-200 rounded-xl">
                      <table className="w-full text-xs border-collapse min-w-[780px]">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                            <th scope="col" className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">ปี (พ.ศ.)</th>
                            <th scope="col" className="text-left font-semibold px-3 py-2.5">หน่วยจัดบริการ</th>
                            <th scope="col" className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">วันที่เริ่มต้น</th>
                            <th scope="col" className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">วันที่สิ้นสุด</th>
                            <th scope="col" className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">สถานะข้อตกลง</th>
                            <th scope="col" className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">จำนวน CP</th>
                            <th scope="col" className="text-left font-semibold px-3 py-2.5 whitespace-nowrap">สถานะ Care Plan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRecords.map((r, idx) => {
                            const unitInfo = details?.unitNames[r.unitCode];
                            const agMeta = getAgreementStatusMeta(r.status);
                            return (
                              <tr
                                key={`${r.year}-${r.unitCode}-${r.startDate}-${r.endDate}-${r.status}-${idx}`}
                                className="border-b border-stone-100 last:border-b-0 hover:bg-stone-50/70"
                              >
                                <td className="px-3 py-2.5 font-mono tabular-nums font-semibold text-stone-800 whitespace-nowrap">
                                  {r.year + 543}
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="flex flex-wrap items-baseline gap-1.5">
                                    <a
                                      href={`https://reghosp.nhso.go.th/hospital_search/information/detail.xhtml?hcode=${encodeURIComponent(r.unitCode)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-mono text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                                      title={`ดูข้อมูลหน่วยบริการ ${r.unitCode} ที่ระบบทะเบียนหน่วยบริการ สปสช.`}
                                    >
                                      {r.unitCode}
                                    </a>
                                    <span className="text-stone-800">
                                      {unitInfo ? unitInfo.name : `ไม่พบชื่อในไฟล์เดิม (รหัส ${r.unitCode})`}
                                    </span>
                                  </div>
                                  {unitInfo?.affiliation && (
                                    <span className="block text-[11px] text-stone-500 mt-0.5">
                                      {unitInfo.affiliation}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 font-mono tabular-nums text-stone-700 whitespace-nowrap">
                                  {formatThaiDateBE(r.startDate)}
                                </td>
                                <td
                                  className={`px-3 py-2.5 font-mono tabular-nums whitespace-nowrap ${getEndDateClass(
                                    r.endDate,
                                    r.dateAnomaly,
                                    cutoffIso,
                                  )}`}
                                  title={r.endDate || ''}
                                >
                                  {formatThaiDateBE(r.endDate)}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${agMeta.cls}`}
                                  >
                                    {agMeta.label}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-stone-900 whitespace-nowrap">
                                  {r.cases.toLocaleString()}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">{renderTrackingBadge(r)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-stone-50 border-t border-stone-200 font-semibold">
                            <td colSpan={5} className="px-3 py-2.5 text-right text-stone-700">
                              รวม{selectedYear === 'all' ? 'ทุกปี' : `ปี ${selectedYear + 543}`}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-stone-900">
                              {filteredRecords.reduce((s, r) => s + r.cases, 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-stone-500 font-normal">ราย</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {!embed && (
              <a
                href={wlHref}
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onClose();
                    onNavigate(wlHref);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                บันทึกเร่งรัด (Watchlist)
              </a>
            )}
            {records.length > 0 && (
              <button
                type="button"
                onClick={handleExportFundCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                ส่งออก CSV กองทุนนี้
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
