import { useMemo, useState } from 'react';
import {
  REGION9_DISTRICTS,
  REGION9_MAP_VIEWBOX,
  REGION9_PROVINCES,
} from '../data/region9Map';
import type { CarePlanDataset } from '../types/carePlan';
import type { LtcSurveyDataset } from '../types/ltcSurvey';

export type MapLevel = 'district' | 'province';
export type MapMetric = 'active_rate' | 'inactive_count' | 'expiring_30' | 'coverage';

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function diffDaysFromToday(endIso: string | undefined, todayIso: string): number | null {
  if (!endIso) return null;
  return Math.floor(
    (Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400000,
  );
}

interface AreaStats {
  key: string;
  province: string;
  district?: string;
  totalFunds: number;
  totalUnits: number;
  activeFunds: number;
  ending2569: number;
  expiringLt30: number;
  inactiveContinuous: number;
  inactive2568_2570: number;
  inactiveTotal: number;
  activeRatePct: number;
  surveyApproved: number;
  surveyCp: number;
  surveyDependents: number;
  surveyGap: number;
  coveragePct: number;
}

function normalizeDistrict(name: string): string {
  return name.replace('อำเภอ', '').replace('กิ่งอำเภอ', '').replace(/\s+/g, '').trim();
}

function getFillColor(stats: AreaStats | undefined, metric: MapMetric): string {
  if (!stats || stats.totalFunds === 0) return '#E7E5E4';
  if (metric === 'active_rate') {
    const r = stats.activeRatePct;
    if (r >= 90) return '#047857';
    if (r >= 75) return '#10B981';
    if (r >= 60) return '#6EE7B7';
    if (r >= 40) return '#FCD34D';
    return '#F87171';
  }
  if (metric === 'expiring_30') {
    const n = stats.expiringLt30;
    if (n === 0) return '#D1FAE5';
    if (n === 1) return '#FDE68A';
    if (n <= 3) return '#FDBA74';
    if (n <= 5) return '#F87171';
    return '#DC2626';
  }
  if (metric === 'coverage') {
    if (stats.surveyDependents <= 0) return '#E7E5E4';
    const c = stats.coveragePct;
    if (c >= 90) return '#0369A1';
    if (c >= 80) return '#0EA5E9';
    if (c >= 70) return '#7DD3FC';
    if (c >= 50) return '#FCD34D';
    return '#F87171';
  }
  const n = stats.inactiveTotal;
  if (n === 0) return '#A7F3D0';
  if (n <= 2) return '#FDE68A';
  if (n <= 5) return '#FBBF24';
  if (n <= 9) return '#F97316';
  return '#DC2626';
}

interface CarePlanMapProps {
  dataset: CarePlanDataset;
  survey?: LtcSurveyDataset | null;
  selectedProvince: string;
  selectedDistrict: string;
  onSelectProvince: (province: string) => void;
  onSelectDistrict: (province: string, district: string) => void;
  onClearSelection: () => void;
}

export function CarePlanMap({
  dataset,
  survey = null,
  selectedProvince,
  selectedDistrict,
  onSelectProvince,
  onSelectDistrict,
  onClearSelection,
}: CarePlanMapProps) {
  const [level, setLevel] = useState<MapLevel>('district');
  const [metric, setMetric] = useState<MapMetric>('active_rate');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const hasExpiryTracking = useMemo(
    () => dataset.funds.some((f) => Boolean(f.earliestEndDate)),
    [dataset],
  );

  const { provinceStats, districtStats } = useMemo(() => {
    const todayIso = getTodayIso();
    const pMap = new Map<string, AreaStats>();
    const dMap = new Map<string, AreaStats>();

    for (const f of dataset.funds) {
      const daysLeft = diffDaysFromToday(f.earliestEndDate, todayIso);
      const isLt30 = daysLeft !== null && daysLeft < 30;
      let ps = pMap.get(f.province);
      if (!ps) {
        ps = {
          key: f.province,
          province: f.province,
          totalFunds: 0,
          totalUnits: 0,
          activeFunds: 0,
          ending2569: 0,
          expiringLt30: 0,
          inactiveContinuous: 0,
          inactive2568_2570: 0,
          inactiveTotal: 0,
          activeRatePct: 0,
          surveyApproved: 0,
          surveyCp: 0,
          surveyDependents: 0,
          surveyGap: 0,
          coveragePct: 0,
        };
        pMap.set(f.province, ps);
      }
      ps.totalFunds++;
      if (isLt30) ps.expiringLt30++;
      if (f.statusCategory === 'approved_2569' || f.statusCategory === 'approved_2570') ps.activeFunds++;
      else if (f.statusCategory === 'ending_2569') ps.ending2569++;
      else if (f.statusCategory === 'inactive_continuous') {
        ps.inactiveContinuous++;
        ps.inactiveTotal++;
      } else if (f.statusCategory === 'inactive_2568_2570') {
        ps.inactive2568_2570++;
        ps.inactiveTotal++;
      }

      const dKey = `${f.province}::${normalizeDistrict(f.district)}`;
      let ds = dMap.get(dKey);
      if (!ds) {
        ds = {
          key: dKey,
          province: f.province,
          district: f.district,
          totalFunds: 0,
          totalUnits: 0,
          activeFunds: 0,
          ending2569: 0,
          expiringLt30: 0,
          inactiveContinuous: 0,
          inactive2568_2570: 0,
          inactiveTotal: 0,
          activeRatePct: 0,
          surveyApproved: 0,
          surveyCp: 0,
          surveyDependents: 0,
          surveyGap: 0,
          coveragePct: 0,
        };
        dMap.set(dKey, ds);
      }
      ds.totalFunds++;
      if (isLt30) ds.expiringLt30++;
      if (f.statusCategory === 'approved_2569' || f.statusCategory === 'approved_2570') ds.activeFunds++;
      else if (f.statusCategory === 'ending_2569') ds.ending2569++;
      else if (f.statusCategory === 'inactive_continuous') {
        ds.inactiveContinuous++;
        ds.inactiveTotal++;
      } else if (f.statusCategory === 'inactive_2568_2570') {
        ds.inactive2568_2570++;
        ds.inactiveTotal++;
      }
    }

    for (const u of dataset.units) {
      const ps = pMap.get(u.province);
      if (ps) ps.totalUnits++;
      const dKey = `${u.province}::${normalizeDistrict(u.district)}`;
      const ds = dMap.get(dKey);
      if (ds) ds.totalUnits++;
    }

    if (survey) {
      for (const r of survey.rows) {
        const ps = pMap.get(r.province);
        if (ps) {
          ps.surveyApproved += r.approvedProject;
          ps.surveyCp += r.carePlanCount;
          ps.surveyDependents += r.totalDependents;
        }
        const dKey = `${r.province}::${normalizeDistrict(r.district)}`;
        const ds = dMap.get(dKey);
        if (ds) {
          ds.surveyApproved += r.approvedProject;
          ds.surveyCp += r.carePlanCount;
          ds.surveyDependents += r.totalDependents;
        }
      }
    }

    for (const s of pMap.values()) {
      s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;
      s.surveyGap = s.surveyDependents - s.surveyCp;
      s.coveragePct = s.surveyDependents > 0 ? Math.round((s.surveyCp / s.surveyDependents) * 1000) / 10 : 0;
    }
    for (const s of dMap.values()) {
      s.activeRatePct = s.totalFunds > 0 ? Math.round((s.activeFunds / s.totalFunds) * 1000) / 10 : 0;
      s.surveyGap = s.surveyDependents - s.surveyCp;
      s.coveragePct = s.surveyDependents > 0 ? Math.round((s.surveyCp / s.surveyDependents) * 1000) / 10 : 0;
    }

    return { provinceStats: pMap, districtStats: dMap };
  }, [dataset, survey]);

  const activeStats = useMemo<AreaStats | null>(() => {
    if (hoveredKey) {
      return level === 'province'
        ? provinceStats.get(hoveredKey) || null
        : districtStats.get(hoveredKey) || null;
    }
    if (selectedProvince && selectedDistrict) {
      return districtStats.get(`${selectedProvince}::${normalizeDistrict(selectedDistrict)}`) || null;
    }
    if (selectedProvince) {
      return provinceStats.get(selectedProvince) || null;
    }
    return null;
  }, [hoveredKey, level, provinceStats, districtStats, selectedProvince, selectedDistrict]);

  const spotlightDistricts = useMemo(() => {
    const list = Array.from(districtStats.values()).filter(
      (s) => !selectedProvince || s.province === selectedProvince,
    );
    if (metric === 'inactive_count') {
      return list
        .sort((a, b) => b.inactiveTotal - a.inactiveTotal || a.activeRatePct - b.activeRatePct)
        .slice(0, 10);
    }
    if (metric === 'expiring_30') {
      return list
        .sort((a, b) => b.expiringLt30 - a.expiringLt30 || b.inactiveTotal - a.inactiveTotal)
        .slice(0, 10);
    }
    if (metric === 'coverage') {
      return list
        .sort((a, b) => a.coveragePct - b.coveragePct || b.surveyGap - a.surveyGap)
        .slice(0, 10);
    }
    return list
      .sort((a, b) => a.activeRatePct - b.activeRatePct || b.inactiveTotal - a.inactiveTotal)
      .slice(0, 10);
  }, [districtStats, selectedProvince, metric]);

  const legendItems =
    metric === 'active_rate'
      ? [
          { color: '#F87171', label: '< 40%' },
          { color: '#FCD34D', label: '40–59%' },
          { color: '#6EE7B7', label: '60–74%' },
          { color: '#10B981', label: '75–89%' },
          { color: '#047857', label: '90–100%' },
        ]
      : metric === 'expiring_30'
        ? [
            { color: '#D1FAE5', label: '0 กองทุน' },
            { color: '#FDE68A', label: '1 กองทุน' },
            { color: '#FDBA74', label: '2–3 กองทุน' },
            { color: '#F87171', label: '4–5 กองทุน' },
            { color: '#DC2626', label: '6+ กองทุน' },
          ]
        : metric === 'coverage'
          ? [
              { color: '#F87171', label: '< 50%' },
              { color: '#FCD34D', label: '50–69%' },
              { color: '#7DD3FC', label: '70–79%' },
              { color: '#0EA5E9', label: '80–89%' },
              { color: '#0369A1', label: '90–100%' },
            ]
          : [
              { color: '#A7F3D0', label: '0 แห่ง' },
              { color: '#FDE68A', label: '1–2 แห่ง' },
              { color: '#FBBF24', label: '3–5 แห่ง' },
              { color: '#F97316', label: '6–9 แห่ง' },
              { color: '#DC2626', label: '10+ แห่ง' },
            ];

  const hasSelection = Boolean(selectedProvince || selectedDistrict);

  return (
    <section
      aria-label="แผนที่พื้นที่ Care Plan กองทุน LTC เขต 9"
      className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Map Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-stone-900">
            แผนที่สถานะ Care Plan รายพื้นที่ (เขต 9 นครราชสีมา)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            ขอบเขตจริง 4 จังหวัด 88 อำเภอ · ชี้เมาส์เพื่อดูรายละเอียด หรือคลิกพื้นที่เพื่อกรองตารางด้านล่าง
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="เลือกระดับแผนที่"
            className="inline-flex items-center gap-1 p-1 bg-stone-100 border border-stone-200 rounded-lg"
          >
            <button
              type="button"
              onClick={() => {
                setLevel('district');
                setHoveredKey(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                level === 'district'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-blue-800 hover:bg-white/80'
              }`}
            >
              ระดับอำเภอ (88)
            </button>
            <button
              type="button"
              onClick={() => {
                setLevel('province');
                setHoveredKey(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                level === 'province'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-blue-800 hover:bg-white/80'
              }`}
            >
              ระดับจังหวัด (4)
            </button>
          </div>

          <span className="hidden sm:block w-px h-6 bg-stone-200" aria-hidden="true" />

          <div
            role="group"
            aria-label="เลือกตัวชี้วัดสีแผนที่"
            className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 border border-stone-200 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setMetric('active_rate')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === 'active_rate'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-emerald-800 hover:bg-white/80'
              }`}
            >
              % อนุมัติปี 69–70
            </button>
            <button
              type="button"
              onClick={() => setMetric('inactive_count')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === 'inactive_count'
                  ? 'bg-rose-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-rose-800 hover:bg-white/80'
              }`}
            >
              จำนวนขาดดำเนินการ
            </button>
            {hasExpiryTracking && (
              <button
                type="button"
                onClick={() => setMetric('expiring_30')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  metric === 'expiring_30'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:text-orange-800 hover:bg-white/80'
                }`}
              >
                สิ้นสุดใน 30 วัน
              </button>
            )}
            {survey && (
              <button
                type="button"
                onClick={() => setMetric('coverage')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  metric === 'coverage'
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'text-stone-600 hover:text-sky-800 hover:bg-white/80'
                }`}
              >
                % ความครอบคลุม
              </button>
            )}
          </div>

          {hasSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              ล้างพื้นที่ที่เลือก
            </button>
          )}
        </div>
      </div>

      {/* Map + Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* SVG Map Canvas */}
        <div className="lg:col-span-8 bg-[#FAF9F6] border border-stone-200 rounded-lg p-3 sm:p-4 flex flex-col justify-between">
          <div className="w-full overflow-hidden">
            <svg
              viewBox={REGION9_MAP_VIEWBOX}
              role="img"
              aria-label="แผนที่ขอบเขต 4 จังหวัด และ 88 อำเภอ ในเขต 9 นครราชสีมา"
              className="w-full h-auto max-h-[520px] block select-none"
              onMouseLeave={() => setHoveredKey(null)}
            >
              {level === 'district' ? (
                <g>
                  {REGION9_DISTRICTS.map((dist) => {
                    const key = `${dist.province}::${normalizeDistrict(dist.district)}`;
                    const st = districtStats.get(key);
                    const isSelected =
                      selectedProvince === dist.province &&
                      normalizeDistrict(selectedDistrict) === normalizeDistrict(dist.district);
                    const isHovered = hoveredKey === key;
                    const dimmed =
                      Boolean(selectedProvince) && selectedProvince !== dist.province && !isHovered;
                    return (
                      <path
                        key={dist.code}
                        d={dist.d}
                        fill={getFillColor(st, metric)}
                        fillOpacity={dimmed ? 0.3 : 1}
                        stroke={isSelected ? '#1D4ED8' : isHovered ? '#0C0A09' : '#FFFFFF'}
                        strokeWidth={isSelected ? 2.2 : isHovered ? 1.6 : 0.7}
                        className="cursor-pointer transition-opacity duration-150"
                        onMouseEnter={() => setHoveredKey(key)}
                        onClick={() => onSelectDistrict(dist.province, dist.district)}
                      >
                        <title>
                          {`อ.${dist.district} จ.${dist.province} — กองทุน ${st?.totalFunds ?? 0}, อนุมัติ ${st?.activeRatePct.toFixed(1) ?? '0.0'}%, ขาดดำเนินการ ${st?.inactiveTotal ?? 0}${survey && st && st.surveyDependents > 0 ? `, ครอบคลุม ${st.coveragePct.toFixed(1)}% (${st.surveyCp.toLocaleString()}/${st.surveyDependents.toLocaleString()})` : ''}`}
                        </title>
                      </path>
                    );
                  })}
                  {/* Crisp outer province boundaries */}
                  {REGION9_PROVINCES.map((prov) => (
                    <path
                      key={`outline-${prov.code}`}
                      d={prov.d}
                      fill="none"
                      stroke={selectedProvince === prov.name ? '#1D4ED8' : '#1C1917'}
                      strokeWidth={selectedProvince === prov.name ? 2.2 : 1.3}
                      strokeOpacity={selectedProvince && selectedProvince !== prov.name ? 0.45 : 0.85}
                      pointerEvents="none"
                    />
                  ))}
                </g>
              ) : (
                <g>
                  {REGION9_PROVINCES.map((prov) => {
                    const st = provinceStats.get(prov.name);
                    const isSelected = selectedProvince === prov.name && !selectedDistrict;
                    const isHovered = hoveredKey === prov.name;
                    return (
                      <path
                        key={prov.code}
                        d={prov.d}
                        fill={getFillColor(st, metric)}
                        stroke={isSelected ? '#1D4ED8' : isHovered ? '#0C0A09' : '#FFFFFF'}
                        strokeWidth={isSelected ? 2.8 : isHovered ? 2.2 : 1.4}
                        className="cursor-pointer transition-opacity duration-150"
                        onMouseEnter={() => setHoveredKey(prov.name)}
                        onClick={() => onSelectProvince(prov.name)}
                      >
                        <title>
                          {`จ.${prov.name} — กองทุน ${st?.totalFunds ?? 0}, อนุมัติ ${st?.activeRatePct.toFixed(1) ?? '0.0'}%, ขาดดำเนินการ ${st?.inactiveTotal ?? 0}${survey && st && st.surveyDependents > 0 ? `, ครอบคลุม ${st.coveragePct.toFixed(1)}% (${st.surveyCp.toLocaleString()}/${st.surveyDependents.toLocaleString()})` : ''}`}
                        </title>
                      </path>
                    );
                  })}
                </g>
              )}

              {/* Province Labels */}
              <g pointerEvents="none">
                {REGION9_PROVINCES.map((prov) => {
                  const st = provinceStats.get(prov.name);
                  return (
                    <g key={`lbl-${prov.code}`} transform={`translate(${prov.labelX}, ${prov.labelY})`}>
                      <text
                        textAnchor="middle"
                        className="font-semibold"
                        fontSize="14"
                        fill="#0C0A09"
                        stroke="#FFFFFF"
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                        paintOrder="stroke"
                      >
                        {prov.name}
                      </text>
                      {level === 'province' && st && (
                        <text
                          y="17"
                          textAnchor="middle"
                          fontSize="12"
                          fill="#1C1917"
                          stroke="#FFFFFF"
                          strokeWidth="3"
                          strokeLinejoin="round"
                          paintOrder="stroke"
                          className="font-mono"
                        >
                          {metric === 'active_rate'
                            ? `${st.activeRatePct.toFixed(1)}% (${st.totalFunds})`
                            : metric === 'expiring_30'
                              ? `<30 วัน: ${st.expiringLt30} กองทุน`
                              : metric === 'coverage'
                                ? `${st.coveragePct.toFixed(1)}% (${st.surveyCp.toLocaleString()}/${st.surveyDependents.toLocaleString()})`
                                : `ขาด ${st.inactiveTotal} / ${st.totalFunds}`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Color Legend */}
          <div className="mt-3 pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <span className="font-medium text-stone-700">
              {metric === 'active_rate'
                ? 'ร้อยละกองทุนอนุมัติ CP ปี 2569–2570:'
                : metric === 'expiring_30'
                  ? 'กองทุนที่สิ้นสุดข้อตกลงน้อยกว่า 30 วัน (เทียบวันนี้):'
                  : metric === 'coverage'
                    ? 'ความครอบคลุม Care Plan (เทียบผู้มีภาวะพึ่งพิงที่สำรวจ):'
                    : 'จำนวนกองทุนขาดดำเนินการ (ต่อเนื่อง/68–70):'}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {legendItems.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className="w-3 h-3 rounded-xs border border-black/10"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  {item.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Side Inspector + Hotspot Priority List */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="border border-stone-200 rounded-lg p-4 bg-stone-50/60">
            {activeStats ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-stone-500">
                    {activeStats.district ? `จังหวัด${activeStats.province}` : 'ภาพรวมระดับจังหวัด'}
                  </p>
                  <h3 className="text-lg font-bold text-stone-900">
                    {activeStats.district ? `อ.${activeStats.district}` : `จ.${activeStats.province}`}
                  </h3>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm border-t border-stone-200 pt-3">
                  <div>
                    <dt className="text-xs text-stone-500">กองทุนทั้งหมด</dt>
                    <dd className="font-mono tabular-nums font-bold text-stone-900">
                      {activeStats.totalFunds.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">หน่วยจัดบริการ</dt>
                    <dd className="font-mono tabular-nums font-bold text-stone-900">
                      {activeStats.totalUnits.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-emerald-800">อนุมัติปี 69–70</dt>
                    <dd className="font-mono tabular-nums font-semibold text-emerald-800">
                      {activeStats.activeFunds} ({activeStats.activeRatePct.toFixed(1)}%)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-amber-800">จะสิ้นสุด ธ.ค. 69</dt>
                    <dd className="font-mono tabular-nums font-semibold text-amber-800">
                      {activeStats.ending2569}
                    </dd>
                  </div>
                  {hasExpiryTracking && (
                    <div className="col-span-2 pt-1 border-t border-orange-200 flex items-baseline justify-between">
                      <dt className="text-xs text-orange-800">สิ้นสุดข้อตกลง &lt; 30 วัน</dt>
                      <dd className="font-mono tabular-nums font-bold text-orange-800">
                        {activeStats.expiringLt30} กองทุน
                      </dd>
                    </div>
                  )}
                  <div className="col-span-2 pt-1 border-t border-stone-200 flex items-baseline justify-between">
                    <dt className="text-xs text-rose-800">ขาดการดำเนินการรวม</dt>
                    <dd className="font-mono tabular-nums font-bold text-rose-800">
                      {activeStats.inactiveTotal}{' '}
                      <span className="text-xs font-normal text-stone-500">
                        (ต่อเนื่อง {activeStats.inactiveContinuous} · 68–70: {activeStats.inactive2568_2570})
                      </span>
                    </dd>
                  </div>
                  {survey && activeStats.surveyDependents > 0 && (
                    <div className="col-span-2 pt-2 border-t border-sky-200 space-y-1">
                      <div className="flex items-baseline justify-between">
                        <dt className="text-xs font-medium text-sky-900">ความครอบคลุม Care Plan</dt>
                        <dd className="font-mono tabular-nums font-bold text-sky-800">
                          {activeStats.coveragePct.toFixed(1)}%
                        </dd>
                      </div>
                      <p className="text-xs text-stone-600 tabular-nums">
                        ได้รับ CP <strong className="font-mono text-stone-900">{activeStats.surveyCp.toLocaleString()}</strong> /{' '}
                        <span className="font-mono">{activeStats.surveyDependents.toLocaleString()}</span> ราย · ขาด{' '}
                        <strong className="font-mono text-rose-700">{activeStats.surveyGap.toLocaleString()}</strong> ราย
                      </p>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <div className="space-y-1.5 py-2">
                <p className="text-sm font-semibold text-stone-900">ภาพรวมเขต 9 นครราชสีมา</p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  ชี้เมาส์หรือคลิกบนอำเภอ/จังหวัดในแผนที่เพื่อดูรายละเอียดรายพื้นที่ และกรองตารางรายชื่อกองทุนหรือหน่วยจัดบริการด้านล่างอัตโนมัติ
                </p>
              </div>
            )}
          </div>

          <div className="border border-stone-200 rounded-lg p-4 flex-1 flex flex-col">
            <h3 className="text-sm font-semibold text-stone-900">
              {selectedProvince ? `10 อำเภอควรติดตาม (จ.${selectedProvince})` : '10 อำเภอควรติดตามให้เกิดการดูแลต่อเนื่อง'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 mb-2.5">
              {metric === 'inactive_count'
                ? 'เรียงตามจำนวนกองทุนขาดดำเนินการมากที่สุด'
                : metric === 'expiring_30'
                  ? 'เรียงตามจำนวนกองทุนใกล้สิ้นสุดใน 30 วันมากที่สุด'
                  : metric === 'coverage'
                    ? 'เรียงตามความครอบคลุม Care Plan ต่ำที่สุด'
                    : 'เรียงตามร้อยละการอนุมัติต่ำที่สุด'}
            </p>
            <ul className="divide-y divide-stone-100 flex-1">
              {spotlightDistricts.map((d) => {
                const isSelected =
                  selectedProvince === d.province &&
                  normalizeDistrict(selectedDistrict) === normalizeDistrict(d.district || '');
                return (
                  <li key={d.key}>
                    <button
                      type="button"
                      onClick={() => onSelectDistrict(d.province, d.district || '')}
                      onMouseEnter={() => {
                        if (level === 'district') setHoveredKey(d.key);
                      }}
                      onMouseLeave={() => setHoveredKey(null)}
                      className={`w-full text-left py-1.5 px-2 -mx-2 rounded-md flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-stone-50 text-stone-800'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-medium">อ.{d.district}</span>
                        <span className="text-xs text-stone-500 ml-1.5">{d.province}</span>
                      </span>
                      {metric === 'coverage' ? (
                        <span className="font-mono tabular-nums text-xs whitespace-nowrap shrink-0">
                          <span className="text-sky-800 font-semibold">{d.coveragePct.toFixed(1)}%</span>
                          <span className="text-stone-400 mx-1">·</span>
                          <span className="text-rose-700">ขาด {d.surveyGap.toLocaleString()}</span>
                        </span>
                      ) : metric === 'expiring_30' ? (
                        <span className="font-mono tabular-nums text-xs whitespace-nowrap shrink-0">
                          <span className="text-orange-700 font-semibold">&lt;30 วัน {d.expiringLt30}</span>
                          <span className="text-stone-400 mx-1">/</span>
                          <span className="text-stone-700">{d.totalFunds}</span>
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-xs whitespace-nowrap shrink-0">
                          <span className="text-rose-800 font-semibold">ขาด {d.inactiveTotal}</span>
                          <span className="text-stone-400 mx-1">/</span>
                          <span className="text-stone-700">{d.activeRatePct.toFixed(0)}%</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
