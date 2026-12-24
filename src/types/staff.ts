export const WORK_GROUP_OPTIONS = [
  'งานปฐมภูมิ/งานสร้างเสริมสุขภาพและป้องกันโรค',
  'บริหารงานกองทุน',
  'กองทุนท้องถิ่น/ภาคประชาชน',
  'กำกับติดตามและประเมินผล',
  'นโยบายและแผนงบประมาณ',
  'สนับสนุนองค์กร',
] as const;

export type WorkGroupOption = (typeof WORK_GROUP_OPTIONS)[number];

export const STAFF_DUTY_LIMITS = {
  staffIdMax: 48,
  staffIdPattern: /^[a-z0-9][a-z0-9_-]{0,47}$/,
  workGroupMax: 120,
  photoUrlMax: 80000,
  photoUrlPattern: /^(|https:\/\/.*|data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+)$/,
  responsibilitiesMax: 2000,
  updatedByUidMax: 128,
  updatedByNameMax: 100,
} as const;

export interface StaffDuty {
  staffId: string;
  workGroup: string;
  photoUrl: string;
  responsibilities: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffDutyInput {
  workGroup: string;
  photoUrl: string;
  responsibilities: string;
}

export function isValidStaffPhotoUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (val.length > STAFF_DUTY_LIMITS.photoUrlMax) return false;
  return STAFF_DUTY_LIMITS.photoUrlPattern.test(val);
}
