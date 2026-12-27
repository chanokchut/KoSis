export type CarePlanStatusCategory =
  | 'approved_2570'
  | 'approved_2569'
  | 'ending_2569'
  | 'inactive_continuous'
  | 'inactive_2568_2570'
  | 'other';

export interface CarePlanFundRow {
  province: string;
  district: string;
  subdistrict: string;
  fundCode: string;
  fundName: string;
  status: string;
  statusCategory: CarePlanStatusCategory;
  cp2570: string;
  cp2569: string;
  cp2568: string;
  activeCp2569?: number;
  activeCp2570?: number;
  activeCpTotal?: number;
  earliestEndDate?: string;
}

export interface CarePlanUnitRow {
  province: string;
  district: string;
  subdistrict: string;
  fundCode: string;
  fundName: string;
  unitCode: string;
  unitName: string;
  affiliation: string;
  status: string;
  statusCategory: CarePlanStatusCategory;
}

export interface ProvinceSummary {
  province: string;
  totalFunds: number;
  totalUnits: number;
  approved2570: number;
  approved2569: number;
  ending2569: number;
  inactiveContinuous: number;
  inactive2568_2570: number;
  other: number;
  activeRatePct: number;
}

export interface StatusSummary {
  status: string;
  category: CarePlanStatusCategory;
  count: number;
  pct: number;
}

export interface CarePlanDataset {
  title: string;
  asOf: string;
  fetchedAt: string;
  sourceSheetId: string;
  sourceUrl: string;
  totals: {
    funds: number;
    units: number;
    approved2570: number;
    approved2569: number;
    activeFunds: number;
    activeRatePct: number;
    ending2569: number;
    endingRatePct: number;
    inactiveContinuous: number;
    inactive2568_2570: number;
    inactiveTotal: number;
    inactiveRatePct: number;
    activeCp2569?: number;
    activeCp2570?: number;
    activeCpTotal?: number;
  };
  provinces: ProvinceSummary[];
  statuses: StatusSummary[];
  affiliations: Array<{ name: string; count: number }>;
  funds: CarePlanFundRow[];
  units: CarePlanUnitRow[];
}

export interface CarePlanAgreementRecord {
  /** ปีเริ่มต้นข้อตกลง ค.ศ. (2023–2027, ตรงกับ พ.ศ. 2566–2570) */
  year: number;
  /** รหัสหน่วยจัดบริการ */
  unitCode: string;
  /** วันที่เริ่มต้นข้อตกลง ISO (YYYY-MM-DD) */
  startDate: string;
  /** วันที่สิ้นสุดข้อตกลง ISO (YYYY-MM-DD) */
  endDate: string;
  /** สถานะข้อตกลง: AGREEMENT | APPROVE | WAIT */
  status: string;
  /** จำนวน Care Plan */
  cases: number;
  /** true หากวันที่สิ้นสุด < วันที่เริ่มต้น (ข้อมูลผิดปกติในไฟล์ดิบ) */
  dateAnomaly?: boolean;
}

export interface CarePlanFundDetailsData {
  cutoffIso: string;
  /** รหัสหน่วยจัดบริการ -> ชื่อและสังกัด (mapping จากไฟล์เดิม) */
  unitNames: Record<string, { name: string; affiliation: string }>;
  /** รายการข้อตกลง Care Plan ทุกปี แยกตามรหัสกองทุน */
  byFund: Record<string, CarePlanAgreementRecord[]>;
}

