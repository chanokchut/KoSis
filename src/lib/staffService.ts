import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import {
  isValidStaffPhotoUrl,
  STAFF_DUTY_LIMITS,
  WORK_GROUP_OPTIONS,
  type StaffDuty,
  type StaffDutyInput,
} from '../types/staff';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const COLLECTION_NAME = 'staff_duties';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function sanitizeWorkGroup(raw: string): string {
  const val = raw.trim();
  if (!val) return '';
  if ((WORK_GROUP_OPTIONS as readonly string[]).includes(val)) return val;
  return '';
}

function mapDocToStaffDuty(data: Record<string, unknown>, id: string): StaffDuty {
  const rawPhoto = typeof data.photoUrl === 'string' ? data.photoUrl.trim() : '';
  return {
    staffId: String(data.staffId ?? id),
    workGroup: String(data.workGroup ?? ''),
    photoUrl: isValidStaffPhotoUrl(rawPhoto) ? rawPhoto : '',
    responsibilities: String(data.responsibilities ?? ''),
    updatedByUid: String(data.updatedByUid ?? ''),
    updatedByName: String(data.updatedByName ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export function normalizeStaffId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, STAFF_DUTY_LIMITS.staffIdMax);
}

/**
 * Crops (biased slightly upward for faces) and compresses an uploaded image file to a 3:4 portrait
 * JPEG avatar data URL guaranteed to fit cleanly inside STAFF_DUTY_LIMITS.photoUrlMax (80 KB string).
 */
export async function compressImageToAvatarDataUrl(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('ขนาดไฟล์รูปต้องไม่เกิน 8 MB');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
    el.src = dataUrl;
  });

  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) throw new Error('ไม่สามารถอ่านขนาดรูปภาพได้');

  const targetRatio = 3 / 4;
  const srcRatio = imgW / imgH;
  let cropW = imgW;
  let cropH = imgH;
  let sx = 0;
  let sy = 0;
  if (srcRatio > targetRatio) {
    cropW = Math.floor(imgH * targetRatio);
    sx = Math.max(0, Math.floor((imgW - cropW) / 2));
  } else {
    cropH = Math.floor(imgW / targetRatio);
    sy = Math.max(0, Math.floor((imgH - cropH) / 4));
  }

  const targetDims: Array<[number, number]> = [
    [210, 280],
    [180, 240],
    [150, 200],
  ];
  const qualities = [0.78, 0.65, 0.52];
  for (const [dw, dh] of targetDims) {
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการย่อรูปภาพ');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, dw, dh);
    for (const q of qualities) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= STAFF_DUTY_LIMITS.photoUrlMax) {
        return out;
      }
    }
  }
  throw new Error('ไม่สามารถย่อขนาดรูปภาพให้เล็กพอสำหรับบันทึกได้ กรุณาเลือกรูปอื่น');
}

export async function fetchStaffDuties(): Promise<Record<string, StaffDuty>> {
  try {
    const q = query(collection(db, COLLECTION_NAME), limit(200));
    const snap = await getDocs(q);
    const map: Record<string, StaffDuty> = {};
    snap.forEach((docSnap) => {
      const duty = mapDocToStaffDuty(docSnap.data() as Record<string, unknown>, docSnap.id);
      map[duty.staffId] = duty;
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function saveStaffDuty(
  staffIdRaw: string,
  input: StaffDutyInput,
  user: User,
): Promise<StaffDuty> {
  const staffId = normalizeStaffId(staffIdRaw);
  if (!STAFF_DUTY_LIMITS.staffIdPattern.test(staffId)) {
    throw new Error('รหัสบุคลากรไม่ถูกต้อง');
  }
  if (!user || !user.uid || !user.emailVerified) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Google ที่ยืนยันอีเมลแล้วก่อนบันทึกข้อมูล');
  }

  const rawGroup = input.workGroup.trim();
  if (rawGroup && !(WORK_GROUP_OPTIONS as readonly string[]).includes(rawGroup)) {
    throw new Error('กรุณาเลือกกลุ่มงานจากรายการที่กำหนด');
  }
  const workGroup = sanitizeWorkGroup(rawGroup);

  const photoUrl = input.photoUrl.trim();
  if (!isValidStaffPhotoUrl(photoUrl)) {
    throw new Error('รูปภาพต้องเป็นลิงก์ https:// หรือไฟล์ JPG/PNG/WebP ขนาดเล็กกว่า 80 KB');
  }

  const responsibilities = input.responsibilities
    .trim()
    .slice(0, STAFF_DUTY_LIMITS.responsibilitiesMax);
  const updatedByName = (user.displayName || user.email?.split('@')[0] || 'เจ้าหน้าที่')
    .trim()
    .slice(0, STAFF_DUTY_LIMITS.updatedByNameMax);

  const docRef = doc(db, COLLECTION_NAME, staffId);
  const nowIso = new Date().toISOString();

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        workGroup,
        photoUrl,
        responsibilities,
        updatedByUid: user.uid,
        updatedByName,
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data() as Record<string, unknown>;
      return {
        staffId,
        workGroup,
        photoUrl,
        responsibilities,
        updatedByUid: user.uid,
        updatedByName,
        createdAt: timestampToIso(existingData.createdAt),
        updatedAt: nowIso,
      };
    } else {
      await setDoc(docRef, {
        staffId,
        workGroup,
        photoUrl,
        responsibilities,
        updatedByUid: user.uid,
        updatedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        staffId,
        workGroup,
        photoUrl,
        responsibilities,
        updatedByUid: user.uid,
        updatedByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTION_NAME}/${staffId}`);
  }
}

export async function deleteStaffDuty(staffIdRaw: string): Promise<void> {
  const staffId = normalizeStaffId(staffIdRaw);
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, staffId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTION_NAME}/${staffId}`);
  }
}
