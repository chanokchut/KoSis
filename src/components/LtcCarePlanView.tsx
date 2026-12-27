import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CarePlanDataset, CarePlanStatusCategory } from '../types/carePlan';
import type { LtcCarePlanComparisonMeta } from '../data/ltcCarePlan25691227';
import { CarePlanDashboardView } from './CarePlanDashboardView';

interface LtcCarePlanViewProps {
  onNavigate?: (path: string) => void;
}

function formatSigned(n: number, suffix = ''): string {
  if (n > 0) return `+${n}${suffix}`;
  return `${n}${suffix}`;
}

function statusShort(category: CarePlanStatusCategory): string {
  switch (category) {
    case 'approved_2570':
      return 'อนุมัติ CP ปี 2570';
    case 'approved_2569':
      return 'อนุมัติ CP ปี 2569';
    case 'ending_2569':
      return 'CP ปี 2568 (สิ้นสุด 2569)';
    case 'inactive_continuous':
      return 'ขาดดำเนินการต่อเนื่อง';
    case 'inactive_2568_2570':
      return 'ขาดดำเนินการ 2568–2570';
    default:
      return 'อื่น ๆ';
  }
}

export function LtcCarePlanView({ onNavigate }: LtcCarePlanViewProps) {
  const [bundle, setBundle] = useState<{
    dataset: CarePlanDataset;
    meta: LtcCarePlanComparisonMeta;
  } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    document.title = 'LTC Care Plan เขต 9 (ณ 27 ธันวาคม 2569) — NHSO9 Knowledge';
    let cancelled = false;
    import('../data/ltcCarePlan25691227').then((mod) => {
      if (!cancelled) {
        setBundle({
          dataset: mod.LTC_CARE_PLAN_25691227,
          meta: mod.LTC_CARE_PLAN_25691227_META,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!bundle) {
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

  const { dataset, meta } = bundle;
  const totalMapped = dataset.totals.units - meta.unitMapping.newPairsUnmapped;
  const mappedPct =
    dataset.totals.units > 0 ? ((totalMapped / dataset.totals.units) * 100).toFixed(1) : '0.0';

  const afterKpiContent = (
    <section
      aria-label="สรุปผลวิเคราะห์และจับคู่หน่วยบริการเทียบไฟล์เดิม"
      className="bg-white border border-stone-200 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-stone-900">
            สรุปผลวิเคราะห์เทียบข้อมูลเดิม ({meta.baselineAsOf} → {meta.asOf})
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed tabular-nums">
            อนุมัติปี 2569–2570{' '}
            <strong className="text-emerald-700">
              {formatSigned(meta.delta.activeFunds)} กองทุน ({formatSigned(meta.delta.activeRatePct, '%p')})
            </strong>{' '}
            · ปี 2570 <strong className="text-sky-700">{formatSigned(meta.delta.approved2570)}</strong> ·
            ใกล้สิ้นสุด 2569 <strong className="text-amber-700">{formatSigned(meta.delta.ending2569)}</strong> ·
            ขาดดำเนินการ <strong className="text-rose-700">{formatSigned(meta.delta.inactiveTotal)}</strong> ·
            จับคู่ชื่อหน่วยบริการได้{' '}
            <strong className="text-stone-900">
              {totalMapped.toLocaleString()} / {dataset.totals.units.toLocaleString()} ({mappedPct}%)
            </strong>{' '}
            {meta.unitMapping.newPairsUnmapped > 0
              ? ` (ยังไม่พบชื่อในไฟล์เดิม ${meta.unitMapping.newPairsUnmapped} รหัส)`
              : ' (ครบ 100%)'}{' '}
            · CP อนุมัติที่ยังไม่สิ้นสุดข้อตกลง (ณ 27 ธ.ค. 69):{' '}
            <strong className="text-stone-900 font-mono">
              {meta.activeCpTotal.toLocaleString()}
            </strong>{' '}
            ราย (ปี 2569: <span className="font-mono">{meta.activeCp2569.toLocaleString()}</span> · ปี 2570:{' '}
            <span className="font-mono">{meta.activeCp2570.toLocaleString()}</span>
            {meta.waitExcluded2026_2027 > 0 ? ` · ไม่รวมสถานะ WAIT ${meta.waitExcluded2026_2027.toLocaleString()} ราย` : ''})
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-center"
        >
          {detailsOpen
            ? 'ซ่อนรายละเอียดวิเคราะห์'
            : meta.unitMapping.newPairsUnmapped > 0
              ? `ดูรายละเอียด (${meta.changedFunds.length} กองทุนเปลี่ยน / ${meta.unitMapping.newPairsUnmapped} รหัสใหม่)`
              : `ดูรายละเอียด (${meta.changedFunds.length} กองทุนเปลี่ยน)`}
          {detailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {detailsOpen && (
        <div className="border-t border-stone-200 px-5 py-5 bg-stone-50/60 space-y-4">
          {/* Changed funds table */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-stone-800">
              กองทุนที่สถานะเปลี่ยนแปลงจากวันที่ {meta.baselineAsOf} ({meta.changedFunds.length} กองทุน)
            </h3>
            <div className="overflow-x-auto bg-white border border-stone-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                    <th scope="col" className="text-left font-medium px-3 py-2 whitespace-nowrap">รหัส</th>
                    <th scope="col" className="text-left font-medium px-3 py-2">ชื่อกองทุน</th>
                    <th scope="col" className="text-left font-medium px-3 py-2 whitespace-nowrap">จังหวัด / อำเภอ</th>
                    <th scope="col" className="text-left font-medium px-3 py-2 whitespace-nowrap">สถานะเดิม → ล่าสุด</th>
                  </tr>
                </thead>
                <tbody>
                  {meta.changedFunds.map((cf) => (
                    <tr key={cf.fundCode} className="border-b border-stone-100 last:border-b-0">
                      <td className="px-3 py-2 font-mono font-medium text-stone-900 whitespace-nowrap">
                        {cf.fundCode}
                      </td>
                      <td className="px-3 py-2 text-stone-800">{cf.fundName}</td>
                      <td className="px-3 py-2 text-stone-700 whitespace-nowrap">
                        {cf.province} · {cf.district}
                      </td>
                      <td className="px-3 py-2 text-stone-600 whitespace-nowrap">
                        {statusShort(cf.previousCategory)} →{' '}
                        <strong className="text-emerald-700">{statusShort(cf.newCategory)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {meta.invertedDateAnomalies.length > 0 && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              พบข้อมูลวันที่ผิดปกติในไฟล์ดิบ {meta.invertedDateAnomalies.length} แถว:{' '}
              {meta.invertedDateAnomalies
                .map((a) => `${a.fundCode}/${a.unitCode} (${a.startDate} → ${a.endDate})`)
                .join(', ')}{' '}
              ระบบใช้วันที่ข้อตกลงที่ถูกต้องถัดไปในการประมวลผลแล้ว
            </p>
          )}
        </div>
      )}
    </section>
  );

  return (
    <CarePlanDashboardView
      onNavigate={onNavigate}
      datasetOverride={dataset}
      pageTitle="LTC Care Plan เขต 9"
      documentTitle="LTC Care Plan เขต 9 (ณ 27 ธันวาคม 2569) — NHSO9 Knowledge"
      subtitle={`วิเคราะห์จากไฟล์ ${meta.rawFileName} จับคู่ชื่อหน่วยบริการกับไฟล์ Care Plan เดิม · ${dataset.totals.funds.toLocaleString()} กองทุน · ${dataset.totals.units.toLocaleString()} หน่วยจัดบริการ`}
      csvPrefix="ltc-care-plan-region9"
      csvDateStamp="2569-12-27"
      headerExtra={
        <a
          href="/care-plan"
          onClick={(e) => {
            if (onNavigate) {
              e.preventDefault();
              onNavigate('/care-plan');
            }
          }}
          className="inline-flex items-center px-3.5 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
        >
          ดูข้อมูลเดิม (06 ธ.ค. 69)
        </a>
      }
      afterKpiContent={afterKpiContent}
      loadFundDetails={() =>
        import('../data/ltcCarePlan25691227Details').then((mod) => mod.LTC_CARE_PLAN_25691227_DETAILS)
      }
    />
  );
}
