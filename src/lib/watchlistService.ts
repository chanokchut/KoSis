import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { CarePlanFundRow } from '../types/carePlan';
import {
  REGION9_PROVINCE_LIST,
  Region9Province,
  WATCHLIST_LIMITS,
  WatchlistEntry,
  WatchlistEntryInput,
  WatchlistFollowUpStatus,
  WatchlistPriority,
} from '../types/watchlist';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const COLLECTION_NAME = 'ltc_watchlist';

export interface WatchlistTrackingInput {
  priority: WatchlistPriority;
  followUpStatus: WatchlistFollowUpStatus;
  ownerName: string;
  issue: string;
  resolutionNote: string;
  dueDate: string;
}

export interface DashboardSyncResult {
  checked: number;
  updated: number;
  approvedCount: number;
  unchanged: number;
  missingFromDashboard: number;
  updatedEntries: WatchlistEntry[];
}

export function formatCarePlanStatusFromFund(row: CarePlanFundRow): string {
  switch (row.statusCategory) {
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
      return (row.status || 'อื่น ๆ').trim().slice(0, WATCHLIST_LIMITS.carePlanStatusMax);
  }
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function normalizeProvince(raw: string): Region9Province {
  const cleaned = raw.trim().replace(/^จ\.\s*/, '').replace(/^จังหวัด\s*/, '');
  if ((REGION9_PROVINCE_LIST as readonly string[]).includes(cleaned)) {
    return cleaned as Region9Province;
  }
  return 'นครราชสีมา';
}

function normalizeDistrict(raw: string): string {
  return raw
    .trim()
    .replace(/^อ\.\s*/, '')
    .replace(/^อำเภอ\s*/, '')
    .slice(0, WATCHLIST_LIMITS.districtMax);
}

function normalizePriority(raw: unknown): WatchlistPriority {
  if (raw === 'critical' || raw === 'high' || raw === 'normal') return raw;
  return 'high';
}

function normalizeFollowUpStatus(raw: unknown): WatchlistFollowUpStatus {
  if (raw === 'pending' || raw === 'in_progress' || raw === 'resolved') return raw;
  return 'pending';
}

export function normalizeFundCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Za-z0-9_-]+/g, '')
    .slice(0, WATCHLIST_LIMITS.fundCodeMax);
}

function mapDocToWatchlistEntry(data: Record<string, unknown>, id: string): WatchlistEntry {
  return {
    fundCode: String(data.fundCode ?? id),
    fundName: String(data.fundName ?? ''),
    district: String(data.district ?? ''),
    province: normalizeProvince(String(data.province ?? '')),
    carePlanStatus: String(data.carePlanStatus ?? ''),
    priority: normalizePriority(data.priority),
    followUpStatus: normalizeFollowUpStatus(data.followUpStatus),
    ownerName: String(data.ownerName ?? ''),
    issue: String(data.issue ?? ''),
    resolutionNote: String(data.resolutionNote ?? ''),
    dueDate: String(data.dueDate ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export function sanitizeWatchlistInput(input: WatchlistEntryInput): WatchlistEntryInput {
  const fundCode = normalizeFundCode(input.fundCode);
  const dueRaw = (input.dueDate || '').trim();
  const dueDate = WATCHLIST_LIMITS.dueDatePattern.test(dueRaw) ? dueRaw : '';

  return {
    fundCode,
    fundName: (input.fundName || '').trim().slice(0, WATCHLIST_LIMITS.fundNameMax),
    district: normalizeDistrict(input.district || ''),
    province: (input.province || '').trim().replace(/^จ\.\s*/, '').replace(/^จังหวัด\s*/, ''),
    carePlanStatus: (input.carePlanStatus || '').trim().slice(0, WATCHLIST_LIMITS.carePlanStatusMax),
    priority: normalizePriority(input.priority),
    followUpStatus: normalizeFollowUpStatus(input.followUpStatus),
    ownerName: (input.ownerName || '').trim().slice(0, WATCHLIST_LIMITS.ownerNameMax),
    issue: (input.issue || '').trim().slice(0, WATCHLIST_LIMITS.issueMax),
    resolutionNote: (input.resolutionNote || '').trim().slice(0, WATCHLIST_LIMITS.resolutionNoteMax),
    dueDate,
  };
}

export async function fetchWatchlistEntries(): Promise<WatchlistEntry[]> {
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      orderBy('updatedAt', 'desc'),
      limit(500),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToWatchlistEntry(d.data() as Record<string, unknown>, d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function createWatchlistEntry(
  rawInput: WatchlistEntryInput,
): Promise<WatchlistEntry> {
  const clean = sanitizeWatchlistInput(rawInput);

  if (!WATCHLIST_LIMITS.fundCodePattern.test(clean.fundCode)) {
    throw new Error('รหัสกองทุนต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง (-) หรือขีดล่าง (_) เช่น J0971');
  }
  if (!clean.fundName) {
    throw new Error('กรุณากรอกชื่อ อปท. / ชื่อกองทุน');
  }
  if (!clean.district) {
    throw new Error('กรุณากรอกอำเภอ');
  }
  if (!(REGION9_PROVINCE_LIST as readonly string[]).includes(clean.province)) {
    throw new Error('กรุณาเลือกจังหวัดในเขต 9 (ชัยภูมิ, นครราชสีมา, บุรีรัมย์, สุรินทร์)');
  }
  if (!clean.carePlanStatus) {
    throw new Error('กรุณาระบุสถานะ Care Plan');
  }
  if (clean.dueDate && !WATCHLIST_LIMITS.dueDatePattern.test(clean.dueDate)) {
    throw new Error('รูปแบบกำหนดวันแก้ไขไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
  }

  const docPath = `${COLLECTION_NAME}/${clean.fundCode}`;
  const docRef = doc(db, COLLECTION_NAME, clean.fundCode);

  let exists = false;
  try {
    const existingSnap = await getDoc(docRef);
    exists = existingSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  if (exists) {
    // Preserve official Dashboard fields; update only staff tracking fields.
    return updateWatchlistTracking(clean.fundCode, {
      priority: clean.priority,
      followUpStatus: clean.followUpStatus,
      ownerName: clean.ownerName,
      issue: clean.issue,
      resolutionNote: clean.resolutionNote,
      dueDate: clean.dueDate,
    });
  }

  try {
    await setDoc(docRef, {
      fundCode: clean.fundCode,
      fundName: clean.fundName,
      district: clean.district,
      province: clean.province,
      carePlanStatus: clean.carePlanStatus,
      priority: clean.priority,
      followUpStatus: clean.followUpStatus,
      ownerName: clean.ownerName,
      issue: clean.issue,
      resolutionNote: clean.resolutionNote,
      dueDate: clean.dueDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  try {
    const savedSnap = await getDoc(docRef);
    if (savedSnap.exists()) {
      return mapDocToWatchlistEntry(savedSnap.data() as Record<string, unknown>, savedSnap.id);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const nowIso = new Date().toISOString();
  return {
    fundCode: clean.fundCode,
    fundName: clean.fundName,
    district: clean.district,
    province: clean.province as Region9Province,
    carePlanStatus: clean.carePlanStatus,
    priority: clean.priority,
    followUpStatus: clean.followUpStatus,
    ownerName: clean.ownerName,
    issue: clean.issue,
    resolutionNote: clean.resolutionNote,
    dueDate: clean.dueDate,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Updates ONLY staff follow-up/tracking fields.
 * Official Dashboard fields (fundCode, fundName, district, province, carePlanStatus) are never modified here.
 */
export async function updateWatchlistTracking(
  fundCode: string,
  tracking: WatchlistTrackingInput,
): Promise<WatchlistEntry> {
  const cleanCode = normalizeFundCode(fundCode);
  const dueRaw = (tracking.dueDate || '').trim();
  if (dueRaw && !WATCHLIST_LIMITS.dueDatePattern.test(dueRaw)) {
    throw new Error('รูปแบบกำหนดวันแก้ไขไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
  }

  const safeTracking = {
    priority: normalizePriority(tracking.priority),
    followUpStatus: normalizeFollowUpStatus(tracking.followUpStatus),
    ownerName: (tracking.ownerName || '').trim().slice(0, WATCHLIST_LIMITS.ownerNameMax),
    issue: (tracking.issue || '').trim().slice(0, WATCHLIST_LIMITS.issueMax),
    resolutionNote: (tracking.resolutionNote || '').trim().slice(0, WATCHLIST_LIMITS.resolutionNoteMax),
    dueDate: dueRaw,
  };

  const docPath = `${COLLECTION_NAME}/${cleanCode}`;
  const docRef = doc(db, COLLECTION_NAME, cleanCode);

  try {
    await updateDoc(docRef, {
      ...safeTracking,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }

  try {
    const savedSnap = await getDoc(docRef);
    if (savedSnap.exists()) {
      return mapDocToWatchlistEntry(savedSnap.data() as Record<string, unknown>, savedSnap.id);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  throw new Error(`ไม่พบข้อมูลกองทุน ${cleanCode}`);
}

/**
 * Syncs ONLY Dashboard-sourced fields (fundName, district, province, carePlanStatus)
 * from the latest Care Plan dataset without altering any staff tracking fields.
 * Skips unchanged rows to save Firestore writes.
 */
export async function syncWatchlistFromDashboard(
  entries: WatchlistEntry[],
  funds: CarePlanFundRow[],
): Promise<DashboardSyncResult> {
  const byCode = new Map<string, CarePlanFundRow>();
  for (const f of funds) {
    const code = normalizeFundCode(f.fundCode);
    if (code) byCode.set(code, f);
  }

  const updates: Array<{
    entry: WatchlistEntry;
    next: {
      fundName: string;
      district: string;
      province: Region9Province;
      carePlanStatus: string;
    };
  }> = [];

  let unchanged = 0;
  let missingFromDashboard = 0;
  let approvedCount = 0;

  for (const entry of entries) {
    const code = normalizeFundCode(entry.fundCode);
    const match = byCode.get(code);
    if (!match) {
      missingFromDashboard++;
      continue;
    }

    const nextName = (match.fundName || '').trim().slice(0, WATCHLIST_LIMITS.fundNameMax);
    const nextDistrict = normalizeDistrict(match.district || '');
    const nextProvince = normalizeProvince(match.province || '');
    const nextStatus = formatCarePlanStatusFromFund(match);

    if (match.statusCategory === 'approved_2569' || match.statusCategory === 'approved_2570') {
      approvedCount++;
    }

    const changed =
      nextName !== entry.fundName ||
      nextDistrict !== entry.district ||
      nextProvince !== entry.province ||
      nextStatus !== entry.carePlanStatus;

    if (!changed) {
      unchanged++;
      continue;
    }

    updates.push({
      entry,
      next: {
        fundName: nextName || entry.fundName,
        district: nextDistrict || entry.district,
        province: nextProvince,
        carePlanStatus: nextStatus,
      },
    });
  }

  const nowIso = new Date().toISOString();
  for (let i = 0; i < updates.length; i += 400) {
    const chunk = updates.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.update(doc(db, COLLECTION_NAME, normalizeFundCode(item.entry.fundCode)), {
        fundName: item.next.fundName,
        district: item.next.district,
        province: item.next.province,
        carePlanStatus: item.next.carePlanStatus,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, COLLECTION_NAME);
    }
  }

  const updatedMap = new Map<string, WatchlistEntry>();
  for (const item of updates) {
    updatedMap.set(item.entry.fundCode, {
      ...item.entry,
      fundName: item.next.fundName,
      district: item.next.district,
      province: item.next.province,
      carePlanStatus: item.next.carePlanStatus,
      updatedAt: nowIso,
    });
  }

  const updatedEntries = entries.map((e) => updatedMap.get(e.fundCode) ?? e);

  return {
    checked: entries.length,
    updated: updates.length,
    approvedCount,
    unchanged,
    missingFromDashboard,
    updatedEntries,
  };
}

export async function updateWatchlistFollowUpStatus(
  fundCode: string,
  followUpStatus: WatchlistFollowUpStatus,
): Promise<void> {
  const cleanCode = normalizeFundCode(fundCode);
  const docPath = `${COLLECTION_NAME}/${cleanCode}`;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, cleanCode), {
      followUpStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteWatchlistEntry(fundCode: string): Promise<void> {
  const cleanCode = normalizeFundCode(fundCode);
  const docPath = `${COLLECTION_NAME}/${cleanCode}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, cleanCode));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
