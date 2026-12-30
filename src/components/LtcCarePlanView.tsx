import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Printer } from 'lucide-react';
import type { CarePlanDataset, CarePlanStatusCategory } from '../types/carePlan';
import type { LtcSurveyDataset } from '../types/ltcSurvey';
import type { LtcCarePlanComparisonMeta } from '../data/ltcCarePlanCurrent';
import { CarePlanDashboardView } from './CarePlanDashboardView';
import { LtcSurveySection } from './LtcSurveySection';

interface LtcCarePlanViewProps {
  onNavigate?: (path: string) => void;
  embed?: boolean;
}

function toBeDateStamp(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${Number(m[1]) + 543}-${m[2]}-${m[3]}`;
}

function formatSigned(n: number, suffix = ''): string {
  if (n > 0) return `+${n}${suffix}`;
  return `${n}${suffix}`;
}

function statusShort(category: CarePlanStatusCategory, statusText?: string): string {
  switch (category) {
    case 'approved_2570':
      return 'อนุมัติ CP ปี 2570';
    case 'approved_2569':
      return 'อนุมัติ CP ปี 2569';
    case 'ending_2569': {
      const s = statusText || '';
      if (s.includes('ปี 2569') && !s.includes('ปี 2568')) return 'CP ปี 2569 (สิ้นสุด ธ.ค. 69)';
      if (s.includes('ปี 2568') && s.includes('ธ.ค.')) return 'CP ปี 2568 (สิ้นสุด ธ.ค. 69)';
      return 'จะสิ้นสุดข้อตกลง ธ.ค. 2569';
    }
    case 'inactive_continuous':
      return 'ขาดดำเนินการต่อเนื่อง';
    case 'inactive_2568_2570':
      return 'ขาดดำเนินการ 2568–2570';
    default:
      return 'อื่น ๆ';
  }
}

const FONT_SCALE_KEY = 'ltc-care-plan-font-scale';
const FONT_SCALE_STEPS = [0.9, 1, 1.1, 1.2, 1.3, 1.4];

function readSavedFontScale(): number {
  try {
    const raw = window.localStorage.getItem(FONT_SCALE_KEY);
    const num = raw ? Number(raw) : 1;
    return FONT_SCALE_STEPS.includes(num) ? num : 1;
  } catch {
    return 1;
  }
}

export function LtcCarePlanView({ onNavigate, embed = false }: LtcCarePlanViewProps) {
  const [bundle, setBundle] = useState<{
    dataset: CarePlanDataset;
    meta: LtcCarePlanComparisonMeta;
    survey: LtcSurveyDataset;
  } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [fontScale, setFontScale] = useState<number>(() =>
    typeof window !== 'undefined' ? readSavedFontScale() : 1,
  );

  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round(fontScale * 100)}%`;
    try {
      window.localStorage.setItem(FONT_SCALE_KEY, String(fontScale));
    } catch {
      // ignore storage errors in restricted contexts
    }
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [fontScale]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      import('../data/ltcCarePlanCurrent'),
      import('../data/ltcSurveyCurrent'),
    ]).then(([mod, surveyMod]) => {
      if (!cancelled) {
        const nextMeta = mod.LTC_CARE_PLAN_CURRENT_META;
        document.title = `LTC Care Plan เขต 9 (ณ ${nextMeta.asOf}) — NHSO9 Knowledge`;
        setBundle({
          dataset: mod.LTC_CARE_PLAN_CURRENT,
          meta: nextMeta,
          survey: surveyMod.LTC_SURVEY_CURRENT,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!bundle) {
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

  const { dataset, meta, survey } = bundle;

  const afterKpiContent = (
    <section
      aria-label="สรุปผลวิเคราะห์เทียบข้อมูลเดิม"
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
            หน่วยจัดบริการเพิ่ม{' '}
            <strong className="text-stone-900 font-mono">
              {formatSigned(meta.delta.units)}
            </strong>{' '}
            แห่ง ({meta.baselineTotals.units.toLocaleString()} → {dataset.totals.units.toLocaleString()})
            <br />
            CP อนุมัติที่ยังไม่สิ้นสุดข้อตกลง (ณ {meta.asOf}):{' '}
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
            {meta.changedFunds.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-lg px-3.5 py-3 text-xs text-stone-600">
                ไม่มีกองทุนที่เปลี่ยนสถานะจากข้อมูลวันที่ {meta.baselineAsOf}
              </div>
            ) : (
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
                          {statusShort(cf.previousCategory, cf.previousStatus)} →{' '}
                          <strong className="text-emerald-700">{statusShort(cf.newCategory, cf.newStatus)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {meta.unitMapping.unmappedUnitCodes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-amber-800">
                รหัสหน่วยจัดบริการใหม่ที่ยังไม่พบชื่อในฐานข้อมูล ({meta.unitMapping.unmappedUnitCodes.length} รหัส)
              </h3>
              <div className="bg-amber-50/70 border border-amber-200 rounded-lg divide-y divide-amber-200/70">
                {meta.unitMapping.unmappedUnitCodes.map((u) => (
                  <div
                    key={`${u.fundCode}-${u.unitCode}`}
                    className="px-3.5 py-2 text-xs text-amber-950 flex flex-wrap items-center gap-x-2 gap-y-0.5"
                  >
                    <span className="font-mono font-semibold">{u.unitCode}</span>
                    <span>· กองทุน <span className="font-mono">{u.fundCode}</span></span>
                    <span>· {u.province} · {u.district} ({u.subdistrict})</span>
                    <span className="text-amber-800 tabular-nums">
                      · {u.cases.toLocaleString()} ราย (ปี {u.years.map((y) => y + 543).join(', ')})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );

  const scaleIdx = Math.max(0, FONT_SCALE_STEPS.indexOf(fontScale));
  const canDecreaseFont = scaleIdx > 0;
  const canIncreaseFont = scaleIdx < FONT_SCALE_STEPS.length - 1;

  const fontSizeControls = (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <div
        role="group"
        aria-label="ปรับขนาดตัวอักษร"
        className="inline-flex items-center rounded-lg border border-stone-300 bg-white overflow-hidden min-h-[38px]"
      >
        <button
          type="button"
          onClick={() => canDecreaseFont && setFontScale(FONT_SCALE_STEPS[scaleIdx - 1])}
          disabled={!canDecreaseFont}
          title="ลดขนาดตัวอักษร"
          aria-label="ลดขนาดตัวอักษร"
          className="px-2.5 py-1.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          ก−
        </button>
        <button
          type="button"
          onClick={() => setFontScale(1)}
          title="รีเซ็ตขนาดตัวอักษรเป็น 100%"
          aria-label={`ขนาดตัวอักษร ${Math.round(fontScale * 100)}% คลิกเพื่อรีเซ็ต`}
          className="px-2.5 py-1.5 text-xs font-mono font-semibold text-stone-600 border-x border-stone-200 hover:bg-stone-50 transition-colors cursor-pointer tabular-nums"
        >
          {Math.round(fontScale * 100)}%
        </button>
        <button
          type="button"
          onClick={() => canIncreaseFont && setFontScale(FONT_SCALE_STEPS[scaleIdx + 1])}
          disabled={!canIncreaseFont}
          title="เพิ่มขนาดตัวอักษร"
          aria-label="เพิ่มขนาดตัวอักษร"
          className="px-2.5 py-1.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          ก+
        </button>
      </div>
      <button
        type="button"
        onClick={() => window.print()}
        title="พิมพ์หรือบันทึกเป็น PDF"
        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Printer className="w-4 h-4 shrink-0" />
        พิมพ์ / PDF
      </button>
    </div>
  );

  return (
    <CarePlanDashboardView
      onNavigate={onNavigate}
      datasetOverride={dataset}
      pageTitle="LTC Care Plan เขต 9"
      documentTitle={`LTC Care Plan เขต 9 (ณ ${meta.asOf}) — NHSO9 Knowledge`}
      subtitle={`${dataset.totals.funds.toLocaleString()} กองทุน · ${dataset.totals.units.toLocaleString()} หน่วยจัดบริการ`}
      csvPrefix="ltc-care-plan-region9"
      csvDateStamp={toBeDateStamp(meta.cutoffIso)}
      embed={embed}
      headerControls={fontSizeControls}
      headerExtra={
        embed ? undefined : (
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
        )
      }
      afterKpiContent={afterKpiContent}
      surveyData={survey}
      renderBottomContent={(openFund) => (
        <LtcSurveySection survey={survey} onOpenFund={openFund} />
      )}
      loadFundDetails={() =>
        import('../data/ltcCarePlanCurrentDetails').then((mod) => mod.LTC_CARE_PLAN_CURRENT_DETAILS)
      }
    />
  );
}
