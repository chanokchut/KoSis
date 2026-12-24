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
} from 'firebase/firestore';
import { db } from '../firebase';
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
    district: (input.district || '').trim().replace(/^อ\.\s*/, '').replace(/^อำเภอ\s*/, '').slice(0, WATCHLIST_LIMITS.districtMax),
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

export async function saveWatchlistEntry(
  rawInput: WatchlistEntryInput,
): Promise<{ entry: WatchlistEntry; mode: 'created' | 'updated' }> {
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
    try {
      await updateDoc(docRef, {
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
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  } else {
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
  }

  try {
    const savedSnap = await getDoc(docRef);
    if (savedSnap.exists()) {
      return {
        entry: mapDocToWatchlistEntry(savedSnap.data() as Record<string, unknown>, savedSnap.id),
        mode: exists ? 'updated' : 'created',
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const nowIso = new Date().toISOString();
  return {
    entry: {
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
    },
    mode: exists ? 'updated' : 'created',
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
