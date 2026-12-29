export interface LtcSurveyRow {
  province: string;
  district: string;
  fundCode: string;
  fundName: string;
  subdistrict: string;
  unitCode: string;
  unitName: string;
  affiliation: string;
  approvedProject: number;
  carePlanCount: number;
  totalDependents: number;
  gapCount: number;
  coveragePct: number;
  unitNameMatched: boolean;
}

export interface LtcSurveyFundSummary {
  province: string;
  district: string;
  subdistrict: string;
  fundCode: string;
  fundName: string;
  unitCount: number;
  approvedProject: number;
  carePlanCount: number;
  totalDependents: number;
  gapCount: number;
  coveragePct: number;
}

export interface LtcSurveyProvinceSummary {
  province: string;
  rows: number;
  funds: number;
  units: number;
  approvedProject: number;
  carePlanCount: number;
  totalDependents: number;
  gapCount: number;
  coveragePct: number;
}

export interface LtcSurveyDelta {
  previousAsOf: string;
  previousDateStamp: string;
  rows: number;
  funds: number;
  units: number;
  approvedProject: number;
  carePlanCount: number;
  totalDependents: number;
  gapCount: number;
  coveragePct: number;
}

export interface LtcSurveyMissingFund {
  fundCode: string;
  fundName: string;
  province: string;
  district: string;
  subdistrict: string;
}

export interface LtcSurveyDataset {
  title: string;
  asOf: string;
  cutoffIso: string;
  dateStamp: string;
  rawFileName: string;
  encoding: string;
  delimiter: string;
  totals: {
    rows: number;
    funds: number;
    units: number;
    approvedProject: number;
    carePlanCount: number;
    totalDependents: number;
    gapCount: number;
    gapApprovedCount: number;
    coverageCpPct: number;
    coverageApprovedPct: number;
    cpExceedsApprovedRows: number;
    unmatchedFundsCount: number;
    unmatchedUnitsCount: number;
    missingLtcFundsCount: number;
  };
  provinces: LtcSurveyProvinceSummary[];
  fundSummaries: LtcSurveyFundSummary[];
  missingLtcFunds: LtcSurveyMissingFund[];
  unmatchedUnitCodes: string[];
  rows: LtcSurveyRow[];
  delta: LtcSurveyDelta | null;
}

export interface LtcSurveySnapshot {
  dateStamp: string;
  cutoffIso: string;
  asOf: string;
  rawFileName: string;
  totals: LtcSurveyDataset['totals'];
  provinces: LtcSurveyProvinceSummary[];
  byPair: Record<string, [number, number, number]>;
}
