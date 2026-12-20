import { User } from 'firebase/auth';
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
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  ARTICLE_LIMITS,
  FaqItem,
  KnowledgeArticle,
  KnowledgeArticleInput,
} from '../types/knowledge';
import { handleFirestoreError, OperationType } from './firestoreErrors';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function mapDocToArticle(data: Record<string, unknown>, id: string): KnowledgeArticle {
  const rawFaqs = Array.isArray(data.faqs) ? data.faqs : [];
  const faqs: FaqItem[] = rawFaqs
    .filter((x): x is { q: unknown; a: unknown } => Boolean(x && typeof x === 'object' && 'q' in x && 'a' in x))
    .slice(0, ARTICLE_LIMITS.faqsMaxCount)
    .map((x) => ({ q: String(x.q), a: String(x.a) }));

  const rawTags = Array.isArray(data.hashtags) ? data.hashtags : [];
  const hashtags = normalizeHashtagList(rawTags.map((t) => String(t)));

  return {
    slug: String(data.slug ?? id),
    title: String(data.title ?? ''),
    summary: String(data.summary ?? ''),
    category: String(data.category ?? 'นโยบายองค์กร'),
    content: String(data.content ?? ''),
    sourceNote: String(data.sourceNote ?? ''),
    hashtags,
    faqs,
    isPublic: Boolean(data.isPublic),
    ownerId: String(data.ownerId ?? ''),
    authorName: String(data.authorName ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export function normalizeHashtag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[\s,]+/g, '-')
    .toLowerCase()
    .slice(0, ARTICLE_LIMITS.hashtagMax);
}

export function normalizeHashtagList(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = normalizeHashtag(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= ARTICLE_LIMITS.hashtagsMaxCount) break;
    }
  }
  return out;
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ARTICLE_LIMITS.slugMax);
}

export function sanitizeArticleInput(input: KnowledgeArticleInput): KnowledgeArticleInput {
  const cleanSlug = normalizeSlug(input.slug);
  const cleanTags = normalizeHashtagList(input.hashtags || []);
  const cleanFaqs = (input.faqs || [])
    .map((f) => ({
      q: f.q.trim().slice(0, ARTICLE_LIMITS.faqQMax),
      a: f.a.trim().slice(0, ARTICLE_LIMITS.faqAMax),
    }))
    .filter((f) => f.q.length > 0 && f.a.length > 0)
    .slice(0, ARTICLE_LIMITS.faqsMaxCount);

  return {
    slug: cleanSlug,
    title: input.title.trim().slice(0, ARTICLE_LIMITS.titleMax),
    summary: input.summary.trim().slice(0, ARTICLE_LIMITS.summaryMax),
    category: (input.category.trim() || 'นโยบายองค์กร').slice(0, ARTICLE_LIMITS.categoryMax),
    content: input.content.trim().slice(0, ARTICLE_LIMITS.contentMax),
    sourceNote: input.sourceNote.trim().slice(0, ARTICLE_LIMITS.sourceNoteMax),
    hashtags: cleanTags,
    faqs: cleanFaqs,
    isPublic: Boolean(input.isPublic),
    authorName: (input.authorName.trim() || 'Knowledge Team').slice(0, ARTICLE_LIMITS.authorNameMax),
  };
}

export async function fetchPublicArticlesList(): Promise<KnowledgeArticle[]> {
  const path = 'articles';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToArticle(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMyArticlesList(uid: string): Promise<KnowledgeArticle[]> {
  const path = 'articles';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToArticle(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchArticleBySlug(slug: string): Promise<KnowledgeArticle | null> {
  const clean = normalizeSlug(slug);
  if (!ARTICLE_LIMITS.slugPattern.test(clean)) return null;
  const path = `articles/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'articles', clean));
    if (!snap.exists()) return null;
    return mapDocToArticle(snap.data() as Record<string, unknown>, snap.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function checkSlugExists(slug: string): Promise<boolean> {
  const clean = normalizeSlug(slug);
  if (!ARTICLE_LIMITS.slugPattern.test(clean)) return false;
  try {
    const snap = await getDoc(doc(db, 'articles', clean));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function saveKnowledgeArticle(
  rawInput: KnowledgeArticleInput,
  user: User,
  isEdit: boolean,
): Promise<string> {
  const clean = sanitizeArticleInput(rawInput);
  if (!ARTICLE_LIMITS.slugPattern.test(clean.slug)) {
    throw new Error('Short Path (slug) ต้องเป็นตัวอักษรภาษาอังกฤษพิมพ์เล็ก ตัวเลข หรือขีดกลาง (-) เท่านั้น');
  }
  if (!clean.title || !clean.summary || !clean.content) {
    throw new Error('กรุณากรอกชื่อเรื่อง สรุปย่อ และเนื้อหาให้ครบถ้วน');
  }

  const docPath = `articles/${clean.slug}`;
  const docRef = doc(db, 'articles', clean.slug);

  if (isEdit) {
    try {
      await updateDoc(docRef, {
        title: clean.title,
        summary: clean.summary,
        category: clean.category,
        content: clean.content,
        sourceNote: clean.sourceNote,
        hashtags: clean.hashtags,
        faqs: clean.faqs,
        isPublic: clean.isPublic,
        authorName: clean.authorName,
        updatedAt: serverTimestamp(),
      });
      return clean.slug;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        slug: clean.slug,
        title: clean.title,
        summary: clean.summary,
        category: clean.category,
        content: clean.content,
        sourceNote: clean.sourceNote,
        hashtags: clean.hashtags,
        faqs: clean.faqs,
        isPublic: clean.isPublic,
        ownerId: user.uid,
        authorName: clean.authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return clean.slug;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, docPath);
    }
  }
}

export async function deleteKnowledgeArticle(slug: string): Promise<void> {
  const clean = normalizeSlug(slug);
  const docPath = `articles/${clean}`;
  try {
    await deleteDoc(doc(db, 'articles', clean));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function seedStarterArticles(user: User): Promise<number> {
  const author = (user.displayName || 'Knowledge Admin').slice(0, ARTICLE_LIMITS.authorNameMax);
  const starters: KnowledgeArticleInput[] = [
    {
      slug: 'leave',
      title: 'นโยบายการลาและวันหยุดประจำปี 2026',
      summary:
        'พนักงานประจำได้รับสิทธิลาพักร้อน 10 วัน/ปี ลาป่วยรับค่าจ้างไม่เกิน 30 วัน/ปี และลากิจ 6 วัน/ปี โดยยื่นคำขอล่วงหน้าผ่านระบบ HR อย่างน้อย 3 วันทำการสำหรับลาพักร้อน',
      category: 'HR & สวัสดิการ',
      sourceNote: 'ย้ายข้อมูลจาก SharePoint HR Policy v2.4',
      hashtags: ['leave', 'สวัสดิการ', 'วันหยุด', 'hr'],
      isPublic: true,
      authorName: author,
      content: `## สิทธิการลาแยกตามประเภท

| ประเภทการลา | จำนวนวันต่อปี | เงื่อนไขสำคัญ |
| :--- | :--- | :--- |
| ลาพักร้อน (Annual Leave) | 10 วัน (เพิ่มตามอายุงานสูงสุด 15 วัน) | ยื่นล่วงหน้าอย่างน้อย 3 วันทำการ |
| ลาป่วย (Sick Leave) | 30 วัน (ได้รับค่าจ้างเต็ม) | ลาติดต่อกันตั้งแต่ 3 วันขึ้นไป ต้องแนบใบรับรองแพทย์ |
| ลากิจจำเป็น (Personal Leave) | 6 วัน | ยื่นล่วงหน้าอย่างน้อย 1 วันทำการ ยกเว้นเหตุฉุกเฉิน |
| ลาคลอดบุตร (Maternity Leave) | 98 วัน | ได้รับค่าจ้างตามกฎหมายแรงงาน |

## ขั้นตอนการยื่นใบลา
1. ตรวจสอบจำนวนวันลาคงเหลือในระบบ HR Portal
2. แจ้งหัวหน้างานโดยตรงก่อนส่งคำขอในระบบ
3. แนบเอกสารประกอบ (เช่น ใบรับรองแพทย์) ภายใน 2 วันทำการหลังกลับมาทำงาน`,
      faqs: [
        {
          q: 'ลาพักร้อนที่เหลือสามารถสะสมข้ามปีได้กี่วัน?',
          a: 'สามารถสะสมข้ามปีได้สูงสุด 5 วัน และต้องใช้ให้หมดภายในไตรมาสแรก (มีนาคม) ของปีถัดไป',
        },
        {
          q: 'ลาป่วย 1 วันต้องใช้ใบรับรองแพทย์หรือไม่?',
          a: 'ไม่ต้องใช้ใบรับรองแพทย์ ยกเว้นกรณีลาป่วยติดต่อกันตั้งแต่ 3 วันทำการขึ้นไป',
        },
      ],
    },
    {
      slug: 'vpn',
      title: 'คู่มือเชื่อมต่อ VPN และระบบงานภายในองค์กร',
      summary:
        'วิธีติดตั้งและเชื่อมต่อ VPN สำหรับการทำงานนอกสถานที่ โดยใช้บัญชีอีเมลองค์กรร่วมกับ Authenticator MFA และติดต่อ IT Helpdesk เมื่อพบข้อผิดพลาดรหัส 789 หรือ 809',
      category: 'IT & ระบบงาน',
      sourceNote: 'ย้ายข้อมูลจาก OneDrive IT Onboarding',
      hashtags: ['vpn', 'mfa', 'remote-work', 'it-helpdesk'],
      isPublic: true,
      authorName: author,
      content: `## ข้อกำหนดก่อนใช้งาน VPN
- ใช้คอมพิวเตอร์ที่ลงทะเบียนกับองค์กรแล้วเท่านั้น
- เปิดใช้งาน Multi-Factor Authentication (MFA) บนแอป Authenticator ให้เรียบร้อย
- ความเร็วอินเทอร์เน็ตขั้นต่ำที่แนะนำคือ 10 Mbps

## ขั้นตอนการเชื่อมต่อ
1. เปิดโปรแกรม VPN Client บนเครื่องของคุณ
2. เลือก Profile ชื่อ **Corp-Gateway-BKK**
3. กด **Connect** และลงชื่อเข้าใช้ด้วยบัญชีอีเมลองค์กร
4. ยืนยันรหัสอนุมัติ 2 หลักบนแอป Authenticator

## การแก้ไขปัญหาเบื้องต้น
- **เชื่อมต่อไม่ได้บน Wi-Fi สาธารณะ**: ให้ลองสลับไปใช้ Hotspot มือถือเพื่อทดสอบว่าพอร์ตถูกบล็อกหรือไม่
- **รหัสผ่านหมดอายุ**: เปลี่ยนรหัสผ่านใหม่ที่หน้า SSO Portal แล้วรอ 5 นาทีก่อนเชื่อมต่ออีกครั้ง`,
      faqs: [
        {
          q: 'ลืมโทรศัพท์ที่ใช้รับ MFA ต้องทำอย่างไร?',
          a: 'ติดต่อทีม IT Service Desk ทางโทรศัพท์ภายใน 1100 เพื่อทำการรีเซ็ต MFA ชั่วคราวหลังยืนยันตัวตน',
        },
      ],
    },
    {
      slug: 'copilot-guide',
      title: 'วิธีนำ Short URL จากเว็บนี้ไปใช้เป็น Knowledge ใน Copilot Chat',
      summary:
        'แนวทางการคัดลอก Short URL จาก NHSO9 Knowledge ไปวางใน Microsoft Copilot Chat (รุ่นฟรีไม่คิดค่าบริการตามการใช้งาน) หรือใส่เป็น Public Website Knowledge Source เพื่อลดข้อจำกัดการเชื่อมต่อไฟล์ OneDrive/SharePoint',
      category: 'คู่มือปฏิบัติงาน',
      sourceNote: 'Copilot Grounding Playbook',
      hashtags: ['copilot-chat', 'short-url', 'sharepoint', 'knowledge'],
      isPublic: true,
      authorName: author,
      content: `## ทำไมต้องใช้ Public Short URL กับ Copilot Chat
Copilot Chat แบบไม่มีค่าใช้จ่ายตามการใช้งาน (No Pay-As-You-Go) มีข้อจำกัดในการเข้าถึงไฟล์ภายใน OneDrive และ SharePoint โดยตรง การแปลงเอกสารสำคัญเป็นหน้าเว็บสาธารณะที่ **Path สั้น กระชับ และเป็น HTML ที่เซิร์ฟเวอร์เรนเดอร์สมบูรณ์** ช่วยให้ Copilot อ่านเนื้อหาและอ้างอิงได้อย่างแม่นยำ

## วิธีใช้งานใน Microsoft Copilot Chat
1. คัดลอก **Short URL** ของหน้าความรู้ เช่น \`.../k/leave\` หรือ \`.../k/vpn\`
2. เปิด Copilot Chat และพิมพ์คำสั่งพร้อมวางลิงก์ เช่น:
   - *"อ้างอิงข้อมูลจากลิงก์นี้ [วาง Short URL] พนักงานลาป่วยได้กี่วัน?"*
   - *"สรุปขั้นตอนจากหน้านี้ให้หน่อย: [วาง Short URL]"*
3. หากต้องการให้บอทหรือ Agent อ่านทั้งคลัง สามารถใช้ URL หน้าหลักหรือ \`/sitemap.xml\` และ \`/llms.txt\` เป็นจุดอ้างอิงได้ทันที

## เคล็ดลับการเขียน Knowledge ให้ Copilot ตอบแม่นยำ
- ใช้ **Path สั้น** เป็นภาษาอังกฤษพิมพ์เล็ก เช่น \`/k/leave\`, \`/k/hr\`, \`/k/expense\`
- ใส่ **สรุปย่อ (Summary)** ไว้บนสุดของหน้าเสมอ
- ใช้ **ตาราง Markdown** และหัวข้อ **คำถามที่พบบ่อย (FAQ)** สำหรับข้อมูลตัวเลขหรือเงื่อนไข`,
      faqs: [
        {
          q: 'ต้องเปิดสิทธิ์สาธารณะ (Public) หรือไม่?',
          a: 'ต้องตั้งค่าเป็น Public เพื่อให้ Copilot Chat เวอร์ชันที่ไม่เชื่อมต่อกับไฟล์ภายในสามารถอ่านหน้าเว็บผ่านอินเทอร์เน็ตได้โดยไม่ติดหน้าล็อกอิน จึงควรเผยแพร่เฉพาะข้อมูลที่ไม่ใช่ความลับส่วนบุคคล (PII)',
        },
      ],
    },
  ];

  let created = 0;
  for (const item of starters) {
    const ref = doc(db, 'articles', item.slug);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await saveKnowledgeArticle(item, user, false);
      created++;
    }
  }
  return created;
}
