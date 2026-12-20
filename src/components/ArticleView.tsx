import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  Pencil,
  Search,
} from 'lucide-react';
import { fetchArticleBySlug } from '../lib/knowledgeService';
import { KnowledgeArticle } from '../types/knowledge';

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join(' ');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

interface ArticleViewProps {
  slug: string;
  origin: string;
  currentUserId?: string;
  isAdmin?: boolean;
  onNavigate: (path: string) => void;
  onEdit: (slug: string) => void;
}

function mapRawArticle(
  raw: Partial<KnowledgeArticle> & { slug: string },
  defaultContent = '',
): KnowledgeArticle {
  return {
    slug: raw.slug,
    title: raw.title || '',
    summary: raw.summary || '',
    category: raw.category || 'General',
    content: typeof raw.content === 'string' ? raw.content : defaultContent,
    sourceNote: raw.sourceNote || '',
    hashtags: Array.isArray(raw.hashtags) ? raw.hashtags : [],
    faqs: Array.isArray(raw.faqs) ? raw.faqs : [],
    isPublic: Boolean(raw.isPublic ?? true),
    ownerId: raw.ownerId || '',
    authorName: raw.authorName || '',
    createdAt: raw.createdAt || '',
    updatedAt: raw.updatedAt || '',
  };
}

function getHydratedArticle(slug: string): { article: KnowledgeArticle | null; needsContent: boolean } {
  if (typeof window === 'undefined') return { article: null, needsContent: true };
  const target = slug.toLowerCase();
  const full = window.__INITIAL_ARTICLE__;
  if (full && typeof full.slug === 'string' && full.slug.toLowerCase() === target) {
    return { article: mapRawArticle(full as Partial<KnowledgeArticle> & { slug: string }), needsContent: false };
  }
  const meta = window.__INITIAL_ARTICLE_META__;
  if (meta && typeof meta.slug === 'string' && meta.slug.toLowerCase() === target) {
    return { article: mapRawArticle(meta as Partial<KnowledgeArticle> & { slug: string }, ''), needsContent: true };
  }
  return { article: null, needsContent: true };
}

function syncDocumentHead(article: KnowledgeArticle, origin: string) {
  if (typeof document === 'undefined') return;
  document.title = `${article.title} — NHSO9 Knowledge`;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl && article.summary) descEl.setAttribute('content', article.summary);
  let canonEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonEl) {
    canonEl = document.createElement('link');
    canonEl.rel = 'canonical';
    document.head.appendChild(canonEl);
  }
  canonEl.href = `${origin}/k/${article.slug}`;
}

export function ArticleView({
  slug,
  origin,
  currentUserId,
  isAdmin,
  onNavigate,
  onEdit,
}: ArticleViewProps) {
  const initial = getHydratedArticle(slug);
  const [article, setArticle] = useState<KnowledgeArticle | null>(initial.article);
  const [loading, setLoading] = useState<boolean>(!initial.article);
  const [loadingContent, setLoadingContent] = useState<boolean>(Boolean(initial.article && initial.needsContent));
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tableQuery, setTableQuery] = useState('');
  const [wideMode, setWideMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shortkb_wide_mode') === '1';
    } catch {
      return false;
    }
  });

  const toggleWideMode = () => {
    setWideMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('shortkb_wide_mode', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (article) {
      syncDocumentHead(article, origin);
    }
  }, [article, origin]);

  useEffect(() => {
    let active = true;
    const hydrated = getHydratedArticle(slug);
    if (hydrated.article) {
      setArticle(hydrated.article);
      setLoading(false);
      setLoadingContent(hydrated.needsContent);
    } else {
      setLoading(true);
      setLoadingContent(false);
    }

    const loadArticle = async () => {
      // Fast same-origin JSON API for public articles (avoids double-fetching huge docs via client SDK)
      try {
        const res = await fetch(`/api/public-articles/${encodeURIComponent(slug.toLowerCase())}`);
        if (res.ok) {
          const data = (await res.json()) as { article?: Partial<KnowledgeArticle> & { slug?: string } };
          if (data.article && typeof data.article.slug === 'string') {
            if (active) {
              setArticle(mapRawArticle(data.article as Partial<KnowledgeArticle> & { slug: string }));
              setLoading(false);
              setLoadingContent(false);
            }
            return;
          }
        }
      } catch {
        // fall through to Firestore SDK
      }

      try {
        const fbRes = await fetchArticleBySlug(slug);
        if (!active) return;
        if (fbRes) {
          setArticle(fbRes);
        } else if (!hydrated.article) {
          setArticle(null);
        }
      } catch {
        if (!active) return;
        if (!hydrated.article) {
          setArticle(null);
        }
      } finally {
        if (active) {
          setLoading(false);
          setLoadingContent(false);
        }
      }
    };

    loadArticle();
    return () => {
      active = false;
    };
  }, [slug]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-48 bg-stone-200 rounded animate-pulse mb-6" />
        <div className="h-64 bg-white border border-stone-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-stone-200 rounded-xl p-8 space-y-4">
          <h1 className="text-2xl font-bold text-stone-900">ไม่พบหน้าความรู้สาธารณะนี้</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            ไม่พบบทความที่ <code className="font-mono text-stone-800">/k/{slug}</code>{' '}
            หรือบทความยังถูกตั้งค่าเป็นฉบับร่างส่วนตัว (Draft)
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>กลับหน้าหลัก</span>
          </button>
        </div>
      </div>
    );
  }

  const canonicalUrl = `${origin}/k/${article.slug}`;
  const oneSegmentUrl = `${origin}/${article.slug}`;
  const copilotPrompt = `โปรดตอบคำถามโดยอ้างอิงข้อมูลจากหน้าความรู้สาธารณะนี้: ${canonicalUrl}`;
  const canEdit = Boolean(currentUserId && (article.ownerId === currentUserId || isAdmin));
  const wordCount = article.content.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      {/* Top Breadcrumb + Width Toggle */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-4 mb-6 text-xs text-stone-500">
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:text-stone-900"
          >
            หน้าแรก
          </a>
          <span aria-hidden="true">/</span>
          <a
            href="/all"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/all');
            }}
            className="hover:text-stone-900"
          >
            สารบัญทั้งหมด
          </a>
          <span aria-hidden="true">/</span>
          <span className="text-stone-700">{article.category}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleWideMode}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {wideMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>ย่อแสดงแถบข้าง</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>ขยายเต็มความกว้าง</span>
              </>
            )}
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(article.slug)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>แก้ไขบทความ</span>
            </button>
          )}
        </div>
      </nav>

      {/* Fluid Responsive Reading Canvas */}
      <div
        className={`grid grid-cols-1 gap-6 xl:gap-8 items-start ${
          wideMode ? '' : 'lg:grid-cols-[minmax(0,1fr)_320px]'
        }`}
      >
        <article className="min-w-0 bg-white border border-stone-200 rounded-xl p-5 sm:p-8 lg:p-10">
          <header className="space-y-4 pb-6 border-b border-stone-200">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span>{article.category}</span>
              <span aria-hidden="true">·</span>
              <span>
                ปรับปรุงข้อมูลล่าสุด:{' '}
                <time dateTime={article.updatedAt}>{article.updatedAt.slice(0, 10)}</time>
              </span>
              <span aria-hidden="true">·</span>
              <span>โดย {article.authorName}</span>
              <span aria-hidden="true">·</span>
              <span>{article.isPublic ? 'เปิดสาธารณะ (Public)' : 'ฉบับร่างส่วนตัว (Draft)'}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 leading-tight">
              {article.title}
            </h1>

            {article.hashtags && article.hashtags.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-blue-800">
                {article.hashtags.map((tag) => (
                  <a
                    key={tag}
                    href={`/?tag=${encodeURIComponent(tag)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/?tag=${encodeURIComponent(tag)}`);
                    }}
                    className="hover:underline"
                  >
                    #{tag}
                  </a>
                ))}
              </div>
            )}

            {/* Clean un-bordered-left Summary Block */}
            <div className="p-4 sm:p-5 bg-stone-50 border border-stone-200 rounded-lg">
              <p className="text-xs font-semibold text-stone-700 mb-1">
                สรุปย่อสำหรับอ่านเร็ว (Executive Summary)
              </p>
              <p className="text-sm sm:text-base text-stone-800 leading-relaxed">
                {article.summary}
              </p>
            </div>

            {article.sourceNote && (
              <p className="text-xs text-stone-500">แหล่งอ้างอิงเดิม: {article.sourceNote}</p>
            )}
          </header>

          <section className="kb-prose mt-7">
            {/\n\|[-:\s|]+\|/m.test(article.content) && (
              <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-100">
                <span className="text-xs text-stone-500">
                  เลื่อนดูตารางซ้าย-ขวาได้อิสระ หรือค้นหาข้อมูลในตารางด้านล่าง
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={tableQuery}
                    onChange={(e) => setTableQuery(e.target.value)}
                    placeholder="กรองแถวในตาราง..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:bg-white"
                  />
                </div>
              </div>
            )}

            {loadingContent && !article.content ? (
              <div className="py-10 space-y-3" aria-busy="true">
                <p className="text-xs text-stone-500">กำลังโหลดตารางข้อมูลฉบับเต็ม...</p>
                <div className="h-10 bg-stone-100 rounded-md animate-pulse" />
                <div className="h-10 bg-stone-100 rounded-md animate-pulse" />
                <div className="h-10 bg-stone-100 rounded-md animate-pulse" />
              </div>
            ) : (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  table: ({ children }) => (
                    <div className="overflow-x-auto max-h-[75vh] border border-stone-200 rounded-lg my-5">
                      <table aria-label={article.title}>
                        <caption className="sr-only">{article.title}</caption>
                        {children}
                      </table>
                    </div>
                  ),
                  th: ({ children }) => <th scope="col">{children}</th>,
                  tbody: ({ children }) => {
                    const q = tableQuery.trim().toLowerCase();
                    if (!q) return <tbody>{children}</tbody>;
                    const rows = React.Children.toArray(children).filter((row) =>
                      extractNodeText(row).toLowerCase().includes(q),
                    );
                    if (rows.length === 0) {
                      return (
                        <tbody>
                          <tr>
                            <td colSpan={99} className="py-6 text-center text-xs text-stone-500">
                              ไม่พบแถวที่ตรงกับ &ldquo;{tableQuery}&rdquo;
                            </td>
                          </tr>
                        </tbody>
                      );
                    }
                    return <tbody>{rows}</tbody>;
                  },
                }}
              >
                {article.content}
              </ReactMarkdown>
            )}
          </section>

          {article.faqs.length > 0 && (
            <section className="mt-10 pt-8 border-t border-stone-200 space-y-5">
              <h2 className="text-xl font-bold text-stone-900">คำถามที่พบบ่อย (FAQ)</h2>
              <dl className="divide-y divide-stone-200">
                {article.faqs.map((faq, index) => (
                  <div key={index} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <dt className="text-base font-semibold text-stone-900">{faq.q}</dt>
                    <dd className="text-sm sm:text-base text-stone-700 leading-relaxed">{faq.a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </article>

        {/* Copilot Short URL & Crawler Rail */}
        <aside className={wideMode ? 'grid grid-cols-1 md:grid-cols-2 gap-5' : 'space-y-5'}>
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">
                Short URL สำหรับ Copilot Chat
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                Path สั้นเพียง {`/k/${article.slug}`.length} ตัวอักษร พร้อมให้ AI อ่านได้ทันที
              </p>
            </div>

            {origin.includes('ais-dev-') && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                ขณะนี้คุณกำลังดูผ่านลิงก์ทดสอบสำหรับผู้พัฒนา (<code>ais-dev</code>) ซึ่งระบบแพลตฟอร์มจะบังคับล็อกอิน Google ในโหมด InPrivate — กรุณากด <strong>Publish</strong> แอปขึ้น Cloud Run แล้วใช้ URL สาธารณะที่ได้แทนเพื่อให้เปิดอ่านได้โดยไม่ต้องล็อกอิน
              </div>
            )}

            <div className="space-y-3">
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>ลิงก์หลัก (2-Segment Path)</span>
                  <span className="font-mono tabular-nums">/k/{article.slug}</span>
                </div>
                <p className="font-mono text-xs text-stone-800 break-all">{canonicalUrl}</p>
                <button
                  type="button"
                  onClick={() => copyText(canonicalUrl, 'canonical')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  {copiedId === 'canonical' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>คัดลอก URL แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอก Short URL</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>ลิงก์สั้นพิเศษ (1-Segment)</span>
                  <span className="font-mono tabular-nums">/{article.slug}</span>
                </div>
                <p className="font-mono text-xs text-stone-700 break-all">{oneSegmentUrl}</p>
                <button
                  type="button"
                  onClick={() => copyText(oneSegmentUrl, 'oneseg')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  {copiedId === 'oneseg' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอก 1-Segment URL</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-2 space-y-2">
                <p className="text-xs font-medium text-stone-700">
                  Prompt สำเร็จรูปสำหรับวางใน Copilot Chat
                </p>
                <button
                  type="button"
                  onClick={() => copyText(copilotPrompt, 'prompt')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 transition-colors cursor-pointer"
                >
                  {copiedId === 'prompt' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>คัดลอก Prompt แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอกคำสั่ง Copilot</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-stone-200 space-y-2.5 text-xs">
              <p className="font-semibold text-stone-900">ความพร้อมสำหรับ AI Crawler</p>
              <div className="flex items-center justify-between text-stone-600">
                <span>สถานะการเข้าถึง</span>
                <span className="font-medium text-stone-900">
                  {article.isPublic ? 'Public (ไม่ต้องล็อกอิน)' : 'Private Draft'}
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>ความยาว Path</span>
                <span className="font-mono tabular-nums text-stone-900">
                  {`/k/${article.slug}`.length} chars
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>ปริมาณเนื้อหา</span>
                <span className="font-mono tabular-nums text-stone-900">{wordCount} words</span>
              </div>
            </div>

            {article.isPublic && (
              <div className="pt-4 border-t border-stone-200 space-y-2.5">
                <p className="text-xs font-semibold text-stone-900">ไฟล์สำหรับ AI Agent &amp; บอท</p>
                <div className="flex flex-col gap-1.5 text-xs">
                  <a
                    href={`/k/${article.slug}.md`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-between px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-stone-700 hover:text-blue-700"
                  >
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <FileText className="w-3.5 h-3.5" />
                      /k/{article.slug}.md
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={`/k/${article.slug}.txt`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-between px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-stone-700 hover:text-blue-700"
                  >
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <FileText className="w-3.5 h-3.5" />
                      /k/{article.slug}.txt
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <a
                    href={`/k/${article.slug}.txt`}
                    download={`${article.slug}.txt`}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>โหลด .txt</span>
                  </a>
                  <a
                    href={`/k/${article.slug}.md`}
                    download={`${article.slug}.md`}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>โหลด .md</span>
                  </a>
                </div>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  หาก Copilot Studio Agent ยังค้นเว็บไม่เจอ ให้ดาวน์โหลดไฟล์นี้ไปอัปโหลดใน{' '}
                  <span className="font-medium text-stone-700">Knowledge &gt; Files</span> เพื่อใช้งานได้ทันที
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
