export const REGION9_PROVINCE_LIST = [
  'ชัยภูมิ',
  'นครราชสีมา',
  'บุรีรัมย์',
  'สุรินทร์',
] as const;

export type Region9Province = (typeof REGION9_PROVINCE_LIST)[number];

export type WatchlistPriority = 'critical' | 'high' | 'normal';

export type WatchlistFollowUpStatus = 'pending' | 'in_progress' | 'resolved';

export interface WatchlistEntry {
  fundCode: string;
  fundName: string;
  district: string;
  province: Region9Province;
  carePlanStatus: string;
  priority: WatchlistPriority;
  followUpStatus: WatchlistFollowUpStatus;
  ownerName: string;
  issue: string;
  resolutionNote: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface WatchlistEntryInput {
  fundCode: string;
  fundName: string;
  district: string;
  province: string;
  carePlanStatus: string;
  priority: WatchlistPriority;
  followUpStatus: WatchlistFollowUpStatus;
  ownerName: string;
  issue: string;
  resolutionNote: string;
  dueDate: string;
}

// Synchronized directly with firebase-blueprint.json & firestore.rules
export const WATCHLIST_LIMITS = {
  fundCodePattern: /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/,
  fundCodeMin: 1,
  fundCodeMax: 32,
  fundNameMax: 160,
  districtMax: 80,
  carePlanStatusMax: 160,
  ownerNameMax: 120,
  issueMax: 1000,
  resolutionNoteMax: 1000,
  dueDatePattern: /^([0-9]{4}-[0-9]{2}-[0-9]{2})?$/,
  dueDateMax: 10,
} as const;

export const CARE_PLAN_STATUS_PRESETS = [
  'ขาดดำเนินการต่อเนื่อง',
  'ขาดดำเนินการ 2568–2570',
  'CP ปี 2568 (สิ้นสุด 2569)',
  'อนุมัติ CP ปี 2569',
  'อนุมัติ CP ปี 2570',
  'รอคณะกรรมการกองทุนอนุมัติ',
  'อื่น ๆ',
] as const;

export const PRIORITY_OPTIONS: Array<{
  value: WatchlistPriority;
  label: string;
  className: string;
  dotClass: string;
}> = [
  {
    value: 'critical',
    label: 'เร่งด่วนมาก',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
  },
  {
    value: 'high',
    label: 'เร่งด่วนสูง',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'normal',
    label: 'ติดตามปกติ',
    className: 'bg-stone-100 text-stone-700 border-stone-200',
    dotClass: 'bg-stone-500',
  },
];

export const FOLLOW_UP_STATUS_OPTIONS: Array<{
  value: WatchlistFollowUpStatus;
  label: string;
  className: string;
}> = [
  {
    value: 'pending',
    label: 'รอติดตาม',
    className: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    value: 'in_progress',
    label: 'กำลังดำเนินการ',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  {
    value: 'resolved',
    label: 'แก้ไขเสร็จสิ้น',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
];

export function getPriorityMeta(priority: WatchlistPriority) {
  return PRIORITY_OPTIONS.find((p) => p.value === priority) ?? PRIORITY_OPTIONS[2];
}

export function getFollowUpStatusMeta(status: WatchlistFollowUpStatus) {
  return FOLLOW_UP_STATUS_OPTIONS.find((s) => s.value === status) ?? FOLLOW_UP_STATUS_OPTIONS[0];
}
