import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Search } from 'lucide-react';
import { KnowledgeArticle } from '../types/knowledge';

interface DirectoryViewProps {
  articles: KnowledgeArticle[];
  origin: string;
  onNavigate: (path: string) => void;
}

export function DirectoryView({ articles, origin, onNavigate }: DirectoryViewProps) {
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.hashtags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [articles, search]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const allUrlsText = filtered.map((a) => `${origin}/k/${a.slug}`).join('\n');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
            สารบัญ Short URL ทั้งหมด
          </h1>
          <p className="text-sm text-stone-600">
            รายการหน้าความรู้สาธารณะทั้งหมดพร้อมความยาว Path และลิงก์สำหรับวางใน Copilot Chat
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="กรองรายการ..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => copyText(allUrlsText, 'copy-all')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedId === 'copy-all' ? (
              <>
                <Check className="w-4 h-4" />
                <span>คัดลอกทั้งหมดแล้ว</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>คัดลอกทุก URL ({filtered.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
              <th className="py-3 px-4">Short Path</th>
              <th className="py-3 px-4">ชื่อเรื่อง &amp; หมวดหมู่</th>
              <th className="py-3 px-4 text-right">ความยาว Path</th>
              <th className="py-3 px-4 text-right">อัปเดต</th>
              <th className="py-3 px-4 text-right">เครื่องมือ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-stone-500">
                  ไม่มีรายการความรู้สาธารณะที่ตรงกับเงื่อนไข
                </td>
              </tr>
            ) : (
              filtered.map((a) => {
                const fullUrl = `${origin}/k/${a.slug}`;
                const pathLen = `/k/${a.slug}`.length;
                return (
                  <tr key={a.slug} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-blue-800 whitespace-nowrap">
                      <a
                        href={`/k/${a.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/k/${a.slug}`);
                        }}
                        className="hover:underline"
                      >
                        /k/{a.slug}
                      </a>
                    </td>
                    <td className="py-3.5 px-4">
                      <a
                        href={`/k/${a.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/k/${a.slug}`);
                        }}
                        className="font-medium text-stone-900 hover:text-blue-700"
                      >
                        {a.title}
                      </a>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {a.category}
                        {a.hashtags && a.hashtags.length > 0 && (
                          <span className="text-stone-400">
                            {' · '}
                            {a.hashtags.map((t) => `#${t}`).join(' ')}
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-stone-600 tabular-nums whitespace-nowrap">
                      {pathLen} chars
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-stone-600 tabular-nums whitespace-nowrap">
                      {a.updatedAt.slice(0, 10)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyText(fullUrl, `row-${a.slug}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-md hover:bg-stone-100 cursor-pointer"
                        >
                          {copiedId === `row-${a.slug}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>คัดลอกแล้ว</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>URL</span>
                            </>
                          )}
                        </button>
                        <a
                          href={`/k/${a.slug}.md`}
                          target="_blank"
                          rel="noreferrer"
                          title="เปิดไฟล์ Markdown ดิบ"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-stone-600 bg-white border border-stone-200 rounded-md hover:text-blue-700"
                        >
                          <span>.md</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
