import { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Search } from 'lucide-react';
import { KnowledgeArticle } from '../types/knowledge';

interface HomeViewProps {
  articles: KnowledgeArticle[];
  loading: boolean;
  origin: string;
  initialTag?: string;
  onNavigate: (path: string) => void;
  onCreateClick: () => void;
}

export function HomeView({
  articles,
  loading,
  origin,
  initialTag = '',
  onNavigate,
  onCreateClick,
}: HomeViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ทั้งหมด');
  const [selectedTag, setSelectedTag] = useState<string>(initialTag);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    articles.forEach((a) => set.add(a.category));
    return ['ทั้งหมด', ...Array.from(set)];
  }, [articles]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    articles.forEach((a) => {
      (a.hashtags || []).forEach((t) => {
        counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([tag]) => tag);
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    return articles.filter((a) => {
      const catOk = selectedCategory === 'ทั้งหมด' || a.category === selectedCategory;
      if (!catOk) return false;
      const tagOk = !selectedTag || (a.hashtags || []).includes(selectedTag);
      if (!tagOk) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.hashtags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [articles, search, selectedCategory, selectedTag]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <p className="text-xs font-medium tracking-wide text-stone-500">
            Public Knowledge Hub · Path สั้นสำหรับ Copilot Chat
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-stone-900 leading-[1.18]">
            เผยแพร่ความรู้เป็น Public Web ที่ Path สั้น เพื่อให้ Copilot Chat อ่านได้ทันที
          </h1>
          <p className="text-base text-stone-600 leading-relaxed max-w-2xl">
            แก้ข้อจำกัดของ Copilot Chat รุ่นไม่มีค่าใช้จ่ายตามการใช้งานที่ไม่สามารถเชื่อมไฟล์ภายใน
            OneDrive หรือ SharePoint ได้ โดยแปลงเอกสารสำคัญเป็นหน้าเว็บสาธารณะที่{' '}
            <code className="font-mono text-sm text-blue-800 bg-stone-100 px-1.5 py-0.5 rounded">
              /k/ชื่อเรื่อง
            </code>{' '}
            พร้อม Server-Rendered HTML, Markdown และ Sitemap ที่บอทอ่านได้ทันทีโดยไม่ต้องล็อกอิน
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onCreateClick}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              สร้างหน้าความรู้ Short URL
            </button>
            <a
              href="/copilot"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/copilot');
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>วิธีนำไปใช้กับ Copilot Chat</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Right Preview Card: Real Path Comparison */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>โครงสร้าง URL ที่เหมาะกับ AI Grounding</span>
              <span className="font-mono tabular-nums">Depth ≤ 2</span>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200">
                <p className="text-xs font-medium text-stone-500 mb-1">
                  เดิม: ลิงก์ SharePoint / OneDrive (ติดสิทธิ์ &amp; Path ยาว)
                </p>
                <p className="font-mono text-xs text-stone-400 break-all">
                  https://tenant.sharepoint.com/:w:/r/sites/HR-Docs/Shared%20Documents/2026/Policy/Leave_v4_final.docx?d=w9a81f...
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-blue-50/50 border border-blue-200">
                <p className="text-xs font-medium text-blue-800 mb-1">
                  ใหม่: Public Short Path บน NHSO9 Knowledge (เปิดอ่านได้ทันที)
                </p>
                <p className="font-mono text-sm font-semibold text-blue-900 break-all">
                  {origin}/k/leave
                </p>
                <p className="text-xs text-stone-600 mt-1.5">
                  หรือเข้าถึงแบบไฟล์ Markdown ตรงๆ ที่{' '}
                  <span className="font-mono text-stone-800">/k/leave.md</span>
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
            <span>ดัชนีสำหรับ AI Crawler</span>
            <div className="flex items-center gap-3 font-mono">
              <a href="/llms.txt" target="_blank" rel="noreferrer" className="hover:text-blue-700 underline">
                /llms.txt
              </a>
              <span aria-hidden="true">·</span>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-blue-700 underline">
                /sitemap.xml
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Operational Capabilities Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">จำนวนหน้าสาธารณะ</p>
          <p className="mt-1 text-2xl font-bold text-stone-900 font-mono tabular-nums">
            {articles.length}
          </p>
          <p className="mt-1 text-xs text-stone-600">พร้อมให้ Copilot Chat อ่านทันที</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">ความลึกของ Path</p>
          <p className="mt-1 text-2xl font-bold text-stone-900 font-mono tabular-nums">
            2 ระดับ
          </p>
          <p className="mt-1 text-xs text-stone-600">รูปแบบ /k/slug หรือ /slug</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">การเรนเดอร์หน้าเว็บ</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">Server HTML</p>
          <p className="mt-1 text-xs text-stone-600">อ่านได้แม้ไม่รัน JavaScript</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">รูปแบบข้อมูลเสริม</p>
          <p className="mt-1 text-2xl font-bold text-stone-900 font-mono">.md / .txt</p>
          <p className="mt-1 text-xs text-stone-600">แปลงเอกสารเป็นข้อความสะอาด</p>
        </div>
      </section>

      {/* Public Knowledge Directory */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">คลังความรู้สาธารณะ</h2>
            <p className="text-sm text-stone-600 mt-1">
              เลือกบทความเพื่อเปิดอ่าน หรือคัดลอก Short URL ไปใช้ใน Microsoft Copilot Chat
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อเรื่อง, path หรือคำสำคัญ..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        {/* Category & Hashtag Filter Tabs */}
        {(categories.length > 1 || popularTags.length > 0) && (
          <div className="space-y-2.5">
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-stone-900 text-white'
                        : 'bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {popularTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-stone-500 mr-1">กรองตาม Hashtag:</span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag('')}
                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-200 text-stone-800 hover:bg-stone-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    ล้างแท็ก
                  </button>
                )}
                {popularTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedTag === tag
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-stone-200 text-stone-600 hover:text-blue-700 hover:border-blue-200'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-stone-200 rounded-xl p-6 h-52 animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              {articles.length === 0
                ? 'ยังไม่มีบทความสาธารณะในระบบ'
                : 'ไม่พบบทความที่ตรงกับคำค้นหา'}
            </h3>
            <p className="text-sm text-stone-600 max-w-md mx-auto">
              {articles.length === 0
                ? 'เข้าสู่ระบบที่สตูดิโอจัดการเพื่อสร้างหน้าความรู้แรก หรือสร้างบทความตัวอย่าง 3 เรื่องเพื่อทดลองเชื่อมกับ Copilot Chat ได้ทันที'
                : 'ลองเปลี่ยนคำค้นหาหรือเลือกดูจากหมวดหมู่ทั้งหมด'}
            </p>
            {articles.length === 0 && (
              <button
                type="button"
                onClick={onCreateClick}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                ไปที่สตูดิโอจัดการ
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((article) => {
              const shortUrl = `${origin}/k/${article.slug}`;
              const promptText = `โปรดตอบคำถามโดยอ้างอิงข้อมูลจากหน้านี้: ${shortUrl}`;
              return (
                <article
                  key={article.slug}
                  className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between hover:border-stone-300 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span>{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-stone-700">/k/{article.slug}</span>
                    </div>

                    <h3 className="text-lg font-semibold text-stone-900 leading-snug">
                      <a
                        href={`/k/${article.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/k/${article.slug}`);
                        }}
                        className="hover:text-blue-700 transition-colors"
                      >
                        {article.title}
                      </a>
                    </h3>

                    <p className="text-sm text-stone-600 line-clamp-3 leading-relaxed">
                      {article.summary}
                    </p>

                    {article.hashtags && article.hashtags.length > 0 && (
                      <p className="text-xs text-stone-500 pt-1">
                        {article.hashtags.map((tag, idx) => (
                          <span key={tag}>
                            {idx > 0 && <span className="mx-1.5 text-stone-300" aria-hidden="true">·</span>}
                            <button
                              type="button"
                              onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
                              className="hover:text-blue-700 hover:underline cursor-pointer"
                            >
                              #{tag}
                            </button>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>

                  <div className="pt-5 mt-5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/k/${article.slug}`)}
                      className="font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      เปิดอ่าน
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(shortUrl, `url-${article.slug}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-md hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedKey === `url-${article.slug}` ? (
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

                      <button
                        type="button"
                        onClick={() => handleCopy(promptText, `prompt-${article.slug}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-md hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedKey === `prompt-${article.slug}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            <span>คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <span>Prompt</span>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
