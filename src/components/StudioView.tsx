import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Check,
  Copy,
  Eye,
  FileUp,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  checkSlugExists,
  deleteKnowledgeArticle,
  fetchMyArticlesList,
  normalizeHashtag,
  normalizeSlug,
  saveKnowledgeArticle,
  seedStarterArticles,
} from '../lib/knowledgeService';
import { parseImportedContent } from '../lib/importParser';
import {
  ARTICLE_LIMITS,
  DEFAULT_CATEGORIES,
  FaqItem,
  KnowledgeArticle,
  KnowledgeArticleInput,
} from '../types/knowledge';

interface StudioViewProps {
  user: User | null;
  authReady: boolean;
  origin: string;
  initialEditSlug?: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigate: (path: string) => void;
  onArticlesChanged: () => void;
}

function emptyDraft(user: User | null): KnowledgeArticleInput {
  return {
    slug: '',
    title: '',
    summary: '',
    category: DEFAULT_CATEGORIES[0],
    content: '',
    sourceNote: '',
    hashtags: [],
    faqs: [],
    isPublic: true,
    authorName: user?.displayName || 'Knowledge Team',
  };
}

export function StudioView({
  user,
  authReady,
  origin,
  initialEditSlug,
  onSignIn,
  onSignOut,
  onNavigate,
  onArticlesChanged,
}: StudioViewProps) {
  const [myArticles, setMyArticles] = useState<KnowledgeArticle[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<KnowledgeArticleInput>(() => emptyDraft(user));
  const [previewMode, setPreviewMode] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [rawPasteText, setRawPasteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [hashtagDraft, setHashtagDraft] = useState('');

  const loadMine = async (uid: string) => {
    setLoadingList(true);
    try {
      const list = await fetchMyArticlesList(uid);
      setMyArticles(list);
      if (initialEditSlug) {
        const target = list.find((a) => a.slug === initialEditSlug);
        if (target) {
          startEdit(target);
        }
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถโหลดรายการบทความของคุณได้',
      });
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (authReady && user?.uid) {
      loadMine(user.uid);
    } else {
      setMyArticles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  const startNew = () => {
    setEditingSlug(null);
    setForm(emptyDraft(user));
    setHashtagDraft('');
    setPreviewMode(false);
    setFeedback(null);
  };

  const startEdit = (article: KnowledgeArticle) => {
    setEditingSlug(article.slug);
    setForm({
      slug: article.slug,
      title: article.title,
      summary: article.summary,
      category: article.category,
      content: article.content,
      sourceNote: article.sourceNote,
      hashtags: article.hashtags || [],
      faqs: article.faqs,
      isPublic: article.isPublic,
      authorName: article.authorName,
    });
    setHashtagDraft('');
    setPreviewMode(false);
    setFeedback(null);
  };

  const addHashtagsFromRaw = (raw: string) => {
    const tokens = raw
      .split(/[\s,]+/)
      .map((t) => normalizeHashtag(t))
      .filter(Boolean);
    if (tokens.length === 0) return;
    setForm((prev) => {
      const merged = [...prev.hashtags];
      for (const tag of tokens) {
        if (!merged.includes(tag) && merged.length < ARTICLE_LIMITS.hashtagsMaxCount) {
          merged.push(tag);
        }
      }
      return { ...prev, hashtags: merged };
    });
    setHashtagDraft('');
  };

  const removeHashtag = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      hashtags: prev.hashtags.filter((t) => t !== tag),
    }));
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedContent(text, file.name);
    setForm((prev) => ({
      ...prev,
      slug: editingSlug ? prev.slug : parsed.suggestedSlug,
      title: parsed.title,
      summary: parsed.summary,
      content: parsed.content,
      sourceNote: parsed.sourceNote,
    }));

    if (parsed.tableStats) {
      const { rows, cols, truncated } = parsed.tableStats;
      setFeedback({
        type: truncated ? 'err' : 'ok',
        text: truncated
          ? `นำเข้าตารางจาก ${file.name} แล้ว (${rows.toLocaleString()} แถว × ${cols} คอลัมน์) แต่ขนาดเกิน ${ARTICLE_LIMITS.contentMax.toLocaleString()} ตัวอักษร จึงตัดท้ายแถวอัตโนมัติ — แนะนำให้แยกเป็นหลาย Short URL ตามจังหวัดหรือภูมิภาคเพื่อให้ Copilot Chat อ่านได้ครบถ้วน`
          : `นำเข้าตารางจาก ${file.name} สำเร็จ: ${rows.toLocaleString()} แถว × ${cols} คอลัมน์`,
      });
    } else {
      setFeedback({ type: 'ok', text: `นำเข้าเนื้อหาจากไฟล์ ${file.name} เรียบร้อยแล้ว` });
    }
    e.target.value = '';
  };

  const handlePasteImport = () => {
    if (!rawPasteText.trim()) return;
    const parsed = parseImportedContent(rawPasteText);
    setForm((prev) => ({
      ...prev,
      slug: editingSlug ? prev.slug : parsed.suggestedSlug,
      title: parsed.title,
      summary: parsed.summary,
      content: parsed.content,
      sourceNote: parsed.sourceNote,
    }));
    setPasteModalOpen(false);
    setRawPasteText('');

    if (parsed.tableStats) {
      const { rows, cols, truncated } = parsed.tableStats;
      setFeedback({
        type: truncated ? 'err' : 'ok',
        text: truncated
          ? `แปลงตารางสำเร็จ (${rows.toLocaleString()} แถว × ${cols} คอลัมน์) แต่เกินขีดจำกัด ${ARTICLE_LIMITS.contentMax.toLocaleString()} ตัวอักษร จึงตัดท้ายแถวอัตโนมัติ — แนะนำให้แบ่งหน้าย่อยตามกลุ่มข้อมูล`
          : `แปลงตารางจาก Excel / SharePoint สำเร็จ: ${rows.toLocaleString()} แถว × ${cols} คอลัมน์`,
      });
    } else {
      setFeedback({ type: 'ok', text: 'แปลงข้อความจาก Word/SharePoint เป็น Markdown เรียบร้อยแล้ว' });
    }
  };

  const addFaq = () => {
    if (form.faqs.length >= ARTICLE_LIMITS.faqsMaxCount) return;
    setForm((prev) => ({
      ...prev,
      faqs: [...prev.faqs, { q: '', a: '' }],
    }));
  };

  const updateFaq = (idx: number, field: keyof FaqItem, val: string) => {
    setForm((prev) => ({
      ...prev,
      faqs: prev.faqs.map((item, i) => (i === idx ? { ...item, [field]: val } : item)),
    }));
  };

  const removeFaq = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      faqs: prev.faqs.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    setSaving(true);
    try {
      const cleanSlug = normalizeSlug(form.slug);
      if (!editingSlug) {
        const exists = await checkSlugExists(cleanSlug);
        if (exists) {
          setFeedback({
            type: 'err',
            text: `Short Path "/k/${cleanSlug}" ถูกใช้งานแล้ว กรุณาตั้งชื่อ Path อื่น`,
          });
          setSaving(false);
          return;
        }
      }

      const savedSlug = await saveKnowledgeArticle(
        { ...form, slug: cleanSlug },
        user,
        Boolean(editingSlug),
      );
      setEditingSlug(savedSlug);
      await loadMine(user.uid);
      onArticlesChanged();
      setFeedback({
        type: 'ok',
        text: form.isPublic
          ? `เผยแพร่หน้าความรู้สำเร็จ: ${origin}/k/${savedSlug}`
          : `บันทึกฉบับร่างสำเร็จ: /k/${savedSlug}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slug: string) => {
    if (!user) return;
    try {
      await deleteKnowledgeArticle(slug);
      if (editingSlug === slug) {
        startNew();
      }
      setConfirmDeleteSlug(null);
      await loadMine(user.uid);
      onArticlesChanged();
      setFeedback({ type: 'ok', text: `ลบหน้า /k/${slug} เรียบร้อยแล้ว` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบบทความได้',
      });
    }
  };

  const handleSeedStarters = async () => {
    if (!user) return;
    setSeeding(true);
    setFeedback(null);
    try {
      const count = await seedStarterArticles(user);
      await loadMine(user.uid);
      onArticlesChanged();
      setFeedback({
        type: 'ok',
        text:
          count > 0
            ? `สร้างบทความตัวอย่างสาธารณะจำนวน ${count} เรื่องเรียบร้อย (/k/leave, /k/vpn, /k/copilot-guide)`
            : 'บทความตัวอย่างมีอยู่ครบแล้วในระบบ',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างบทความตัวอย่างได้',
      });
    } finally {
      setSeeding(false);
    }
  };

  const copyLiveShortUrl = async () => {
    const clean = normalizeSlug(form.slug);
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(`${origin}/k/${clean}`);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="h-40 bg-white border border-stone-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-stone-200 rounded-xl p-8 space-y-5">
          <h1 className="text-2xl font-bold text-stone-900">
            เข้าสู่ระบบเพื่อจัดการ Knowledge Short Pages
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            หน้าบทความที่คุณเผยแพร่เป็น Public จะเปิดให้ Microsoft Copilot Chat
            และบุคคลทั่วไปอ่านได้โดยไม่ต้องล็อกอิน ส่วนการสร้าง แก้ไข หรือลบเนื้อหาจำเป็นต้องยืนยันตัวตนด้วยบัญชี Google
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            เข้าสู่ระบบด้วย Google
          </button>
        </div>
      </div>
    );
  }

  const currentSlug = normalizeSlug(form.slug);
  const fullShortUrl = `${origin}/k/${currentSlug || 'your-slug'}`;

  return (
    <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Studio Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Knowledge Studio</h1>
          <p className="text-xs text-stone-500 mt-1">
            ผู้ใช้งาน: {user.displayName || user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/staff')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5" />
            <span>บุคลากรเขต 9</span>
          </button>

          <button
            type="button"
            onClick={handleSeedStarters}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{seeding ? 'กำลังสร้าง...' : 'สร้างบทความตัวอย่าง (3 เรื่อง)'}</span>
          </button>

          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>สร้างหน้าใหม่</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-600 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between gap-4 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="break-all">{feedback.text}</span>
          {feedback.type === 'ok' && editingSlug && form.isPublic && (
            <button
              type="button"
              onClick={() => onNavigate(`/k/${editingSlug}`)}
              className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              เปิดดูหน้าเว็บ
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
        {/* Left List of User's Pages */}
        <aside className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">
              หน้าความรู้ของคุณ ({myArticles.length})
            </h2>
          </div>

          {loadingList ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 bg-stone-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : myArticles.length === 0 ? (
            <p className="text-xs text-stone-500 leading-relaxed py-4">
              ยังไม่มีหน้าความรู้ที่คุณสร้าง กด "สร้างบทความตัวอย่าง (3 เรื่อง)" ด้านบนหรือกรอกแบบฟอร์มด้านขวาเพื่อเริ่มต้น
            </p>
          ) : (
            <ul className="divide-y divide-stone-200">
              {myArticles.map((item) => (
                <li key={item.slug} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className={`text-left flex-1 cursor-pointer ${
                        editingSlug === item.slug ? 'text-blue-700' : 'text-stone-900'
                      }`}
                    >
                      <p className="text-sm font-medium leading-snug hover:text-blue-700">
                        {item.title}
                      </p>
                      <p className="text-xs text-stone-500 font-mono mt-0.5">
                        /k/{item.slug} · {item.isPublic ? 'Public' : 'Draft'}
                      </p>
                      {item.hashtags && item.hashtags.length > 0 && (
                        <p className="text-xs text-stone-400 mt-1 truncate">
                          {item.hashtags.map((t) => `#${t}`).join(' · ')}
                        </p>
                      )}
                    </button>

                    {confirmDeleteSlug === item.slug ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.slug)}
                          className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlug(null)}
                          className="px-2 py-1 text-xs text-stone-600 bg-stone-100 rounded hover:bg-stone-200 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`ลบ ${item.slug}`}
                        onClick={() => setConfirmDeleteSlug(item.slug)}
                        className="p-1.5 text-stone-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Right Editor Form */}
        <form
          onSubmit={handleSave}
          className="min-w-0 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
        >
          {/* OneDrive/SharePoint/Excel Import Bar */}
          <div className="p-4 bg-stone-50 border border-stone-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-stone-900">
                นำเข้าตารางข้อมูลขนาดใหญ่ หรือไฟล์จาก OneDrive / SharePoint / Excel
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                รองรับ .csv, .tsv, .html, .md, .txt (เช่น รายชื่อหน่วยบริการ) หรือคัดลอกตารางจาก Excel มาวางได้ทันที
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 cursor-pointer whitespace-nowrap">
                <FileUp className="w-3.5 h-3.5" />
                <span>อัปโหลดไฟล์ CSV/HTML</span>
                <input
                  type="file"
                  accept=".md,.txt,.html,.htm,.csv,.tsv"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setPasteModalOpen(true)}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 cursor-pointer whitespace-nowrap"
              >
                วางตาราง Excel / HTML
              </button>
            </div>
          </div>

          {/* Short Path Slug */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-800">
                Short Path (Slug ภาษาอังกฤษตัวเล็ก/ตัวเลข/ขีดกลาง)
              </label>
              <span className="font-mono text-xs text-stone-500 tabular-nums">
                /k/{currentSlug.length} chars
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center flex-1 border border-stone-200 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-blue-600/20 focus-within:border-blue-600">
                <span className="px-3 py-2 text-xs font-mono text-stone-500 bg-stone-50 border-r border-stone-200 shrink-0">
                  /k/
                </span>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingSlug)}
                  value={form.slug}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    }))
                  }
                  placeholder="เช่น leave, vpn, hr-faq"
                  maxLength={ARTICLE_LIMITS.slugMax}
                  className="w-full px-3 py-2 text-sm font-mono text-stone-900 focus:outline-none disabled:bg-stone-50 disabled:text-stone-500"
                />
              </div>

              <button
                type="button"
                onClick={copyLiveShortUrl}
                disabled={!currentSlug}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedSlug ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอก URL</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-xs font-mono text-stone-500 break-all">
              ตัวอย่างลิงก์เต็ม: {fullShortUrl}
            </p>
          </div>

          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-stone-800">
                หัวข้อเรื่อง (H1)
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                maxLength={ARTICLE_LIMITS.titleMax}
                placeholder="เช่น นโยบายการลาและวันหยุดประจำปี"
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-800">หมวดหมู่</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Hashtags for Multi-topic Knowledge Pages */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-800">
                Hashtags รวมหลายหัวข้อในหน้าเดียว (พิมพ์แล้วกด Enter, Space หรือ คั่นด้วยเครื่องหมายจุลภาค)
              </label>
              <span className="font-mono text-xs text-stone-400 tabular-nums">
                {form.hashtags.length}/{ARTICLE_LIMITS.hashtagsMaxCount}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={hashtagDraft}
                disabled={form.hashtags.length >= ARTICLE_LIMITS.hashtagsMaxCount}
                onChange={(e) => setHashtagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
                    if (hashtagDraft.trim()) {
                      e.preventDefault();
                      addHashtagsFromRaw(hashtagDraft);
                    }
                  }
                }}
                placeholder="เช่น #leave #สวัสดิการ #hr-policy"
                className="flex-1 px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-stone-50"
              />
              <button
                type="button"
                disabled={!hashtagDraft.trim() || form.hashtags.length >= ARTICLE_LIMITS.hashtagsMaxCount}
                onClick={() => addHashtagsFromRaw(hashtagDraft)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                + เพิ่ม Hashtag
              </button>
            </div>

            {form.hashtags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {form.hashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeHashtag(tag)}
                    title="คลิกเพื่อลบ hashtag นี้"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-red-50 hover:text-red-800 hover:border-red-200 transition-colors cursor-pointer"
                  >
                    <span>#{tag}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Summary */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-800">
                สรุปย่อ (Executive Summary — Copilot มักดึงส่วนนี้ไปตอบเป็นอันดับแรก)
              </label>
              <span className="font-mono text-xs text-stone-400 tabular-nums">
                {form.summary.length}/{ARTICLE_LIMITS.summaryMax}
              </span>
            </div>
            <textarea
              required
              rows={3}
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              maxLength={ARTICLE_LIMITS.summaryMax}
              placeholder="สรุปสาระสำคัญ 2-3 บรรทัดแบบครบถ้วน..."
              className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {/* Markdown Body */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-stone-800">
                เนื้อหาบทความ / ตารางข้อมูล (รองรับ Markdown สูงสุด {ARTICLE_LIMITS.contentMax.toLocaleString()} ตัวอักษร)
              </label>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-stone-400 tabular-nums">
                  {form.content.length.toLocaleString()}/{ARTICLE_LIMITS.contentMax.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-stone-700 bg-stone-100 rounded-md hover:bg-stone-200 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{previewMode ? 'กลับไปแก้ไข' : 'ดูตัวอย่าง HTML'}</span>
                </button>
              </div>
            </div>

            {previewMode ? (
              <div className="min-h-64 p-5 bg-stone-50 border border-stone-200 rounded-lg kb-prose overflow-x-auto">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {form.content || '*ยังไม่มีเนื้อหา*'}
                </ReactMarkdown>
              </div>
            ) : (
              <textarea
                required
                rows={12}
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                maxLength={ARTICLE_LIMITS.contentMax}
                placeholder="## หัวข้อย่อย&#10;- รายละเอียดข้อ 1&#10;- รายละเอียดข้อ 2"
                className="w-full px-3 py-2.5 text-sm font-mono border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            )}
          </div>

          {/* Optional FAQs */}
          <div className="space-y-3 pt-2 border-t border-stone-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-stone-800">
                  คำถามที่พบบ่อย (FAQ สำหรับช่วยตอบคำถามตรงประเด็น)
                </p>
                <p className="text-xs text-stone-500">
                  เพิ่มได้สูงสุด {ARTICLE_LIMITS.faqsMaxCount} ข้อ
                </p>
              </div>
              <button
                type="button"
                onClick={addFaq}
                disabled={form.faqs.length >= ARTICLE_LIMITS.faqsMaxCount}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่ม FAQ</span>
              </button>
            </div>

            {form.faqs.map((faq, idx) => (
              <div key={idx} className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-600">ข้อที่ {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeFaq(idx)}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    ลบข้อนี้
                  </button>
                </div>
                <input
                  type="text"
                  value={faq.q}
                  onChange={(e) => updateFaq(idx, 'q', e.target.value)}
                  maxLength={ARTICLE_LIMITS.faqQMax}
                  placeholder="คำถาม..."
                  className="w-full px-3 py-1.5 text-sm bg-white border border-stone-200 rounded-md"
                />
                <textarea
                  rows={2}
                  value={faq.a}
                  onChange={(e) => updateFaq(idx, 'a', e.target.value)}
                  maxLength={ARTICLE_LIMITS.faqAMax}
                  placeholder="คำตอบ..."
                  className="w-full px-3 py-1.5 text-sm bg-white border border-stone-200 rounded-md"
                />
              </div>
            ))}
          </div>

          {/* Source note, Author Label, Public Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-800">
                แหล่งอ้างอิงเดิม (ถ้ามี)
              </label>
              <input
                type="text"
                value={form.sourceNote}
                onChange={(e) => setForm((p) => ({ ...p, sourceNote: e.target.value }))}
                maxLength={ARTICLE_LIMITS.sourceNoteMax}
                placeholder="เช่น SharePoint HR Folder"
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-800">
                ชื่อทีม / ผู้เผยแพร่ (แสดงบนหน้าเว็บ)
              </label>
              <input
                type="text"
                required
                value={form.authorName}
                onChange={(e) => setForm((p) => ({ ...p, authorName: e.target.value }))}
                maxLength={ARTICLE_LIMITS.authorNameMax}
                placeholder="เช่น ทีมทรัพยากรบุคคล"
                className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-stone-200">
            <label className="inline-flex items-center gap-2.5 text-sm text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm((p) => ({ ...p, isPublic: e.target.checked }))}
                className="w-4 h-4 accent-blue-700 rounded"
              />
              <span>
                เผยแพร่เป็น <strong>Public</strong> ให้ Copilot Chat เข้าถึงได้โดยไม่ต้องล็อกอิน
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {saving
                ? 'กำลังบันทึก...'
                : editingSlug
                  ? 'บันทึกการแก้ไข'
                  : 'เผยแพร่ Short Page'}
            </button>
          </div>
        </form>
      </div>

      {/* Paste Word / SharePoint HTML Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-xl w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-stone-900">
              วางตารางจาก Excel / Google Sheets / SharePoint / Word
            </h3>
            <p className="text-xs text-stone-600">
              สามารถ Copy ช่วงเซลล์ใน Excel หรือ Google Sheets แล้ว Paste ลงที่นี่ได้โดยตรง ระบบจะแปลงเป็นตาราง Markdown และแนะนำ Short Slug ให้อัตโนมัติ
            </p>
            <textarea
              rows={8}
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              placeholder="วางตารางที่ Copy จาก Excel / CSV หรือข้อความ HTML ที่นี่..."
              className="w-full px-3 py-2 text-sm font-mono border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handlePasteImport}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                แปลงและนำเข้า
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
