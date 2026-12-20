import { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Globe, Search } from 'lucide-react';
import { KnowledgeArticle } from '../types/knowledge';

interface CopilotGuideViewProps {
  articles: KnowledgeArticle[];
  origin: string;
  onNavigate: (path: string) => void;
}

export function CopilotGuideView({ articles, origin, onNavigate }: CopilotGuideViewProps) {
  const [selectedSlug, setSelectedSlug] = useState(articles[0]?.slug || '');
  const [question, setQuestion] = useState('สรุปเงื่อนไขสำคัญและขั้นตอนปฏิบัติจากหน้านี้ให้หน่อย');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<{
    status: number;
    title: string;
    canonical: string;
    hasNoindex: boolean;
    hasSsrArticle: boolean;
    tableRowCount: number;
    scopedHeaderCount: number;
    schemaTypes: string[];
    sizeKb: number;
    preview: string;
  } | null>(null);
  const [submittingIndexNow, setSubmittingIndexNow] = useState(false);
  const [indexNowResult, setIndexNowResult] = useState<{
    ok: boolean;
    status: number;
    host?: string;
    submittedUrls?: string[];
    error?: string;
  } | null>(null);

  const activeSlug = selectedSlug || articles[0]?.slug || 'leave';
  const targetUrl = `${origin}/k/${activeSlug}`;
  const builtPrompt = `อ้างอิงข้อมูลจากหน้าความรู้สาธารณะนี้: ${targetUrl}\nคำถาม: ${question}`;

  let hostname = '';
  try {
    hostname = new URL(origin).hostname;
  } catch {
    hostname = '';
  }
  const bingSiteCheckUrl = hostname
    ? `https://www.bing.com/search?q=${encodeURIComponent(`site:${hostname}`)}`
    : 'https://www.bing.com/';

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const runLiveSsrCheck = async () => {
    setInspecting(true);
    try {
      const res = await fetch(`/k/${encodeURIComponent(activeSlug)}`);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const title = doc.querySelector('title')?.textContent || '';
      const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
      const robotsContent = doc.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
      const ssrEl = doc.querySelector('[data-ssr="article"]');
      const tableRowCount = ssrEl ? ssrEl.querySelectorAll('tbody tr').length : 0;
      const scopedHeaderCount = ssrEl ? ssrEl.querySelectorAll('th[scope="col"]').length : 0;
      const schemaTypes: string[] = [];
      doc.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
        try {
          const parsed = JSON.parse(el.textContent || '{}') as {
            '@type'?: string | string[];
            '@graph'?: Array<{ '@type'?: string | string[] }>;
          };
          const items = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
          for (const item of items) {
            if (Array.isArray(item['@type'])) {
              schemaTypes.push(...item['@type']);
            } else if (typeof item['@type'] === 'string') {
              schemaTypes.push(item['@type']);
            }
          }
        } catch {
          // ignore invalid JSON-LD
        }
      });
      const textPreview = (ssrEl?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 420);
      setInspectResult({
        status: res.status,
        title,
        canonical,
        hasNoindex: /noindex/i.test(robotsContent),
        hasSsrArticle: Boolean(ssrEl),
        tableRowCount,
        scopedHeaderCount,
        schemaTypes: Array.from(new Set(schemaTypes)),
        sizeKb: Math.round((new TextEncoder().encode(html).length / 1024) * 10) / 10,
        preview: textPreview,
      });
    } catch {
      setInspectResult({
        status: 0,
        title: 'ไม่สามารถเชื่อมต่อตรวจสอบได้',
        canonical: '',
        hasNoindex: false,
        hasSsrArticle: false,
        tableRowCount: 0,
        scopedHeaderCount: 0,
        schemaTypes: [],
        sizeKb: 0,
        preview: '',
      });
    } finally {
      setInspecting(false);
    }
  };

  const submitIndexNow = async (allPages: boolean) => {
    setSubmittingIndexNow(true);
    try {
      const res = await fetch('/api/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(allPages ? {} : { slug: activeSlug }),
      });
      const data = await res.json();
      setIndexNowResult(data);
    } catch (err) {
      setIndexNowResult({
        ok: false,
        status: 0,
        error: err instanceof Error ? err.message : 'เชื่อมต่อ IndexNow ไม่สำเร็จ',
      });
    } finally {
      setSubmittingIndexNow(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
      <header className="space-y-3 border-b border-stone-200 pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
          วิธีเชื่อมต่อเว็บไซต์นี้เป็น Knowledge ให้ Microsoft Copilot Chat &amp; AI Agent
        </h1>
        <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-3xl">
          สำหรับการใช้งาน Copilot Chat หรือ Copilot Studio Agent แบบไม่ต้องเชื่อม OneDrive / SharePoint
          ระบบจะส่ง HTML แบบ Static ล้วน (ไม่พึ่ง JavaScript) ให้กับบอทและ Search Engine โดยตรง
        </p>
      </header>

      {/* Two Methods */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="text-xs font-medium text-stone-500">วิธีที่ 01 · ใช้ได้ทันทีใน Copilot Chat</div>
          <h2 className="text-lg font-bold text-stone-900">วาง Short URL ในช่องสนทนาโดยตรง</h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-stone-700 leading-relaxed">
            <li>
              คัดลอกลิงก์สั้นของบทความ เช่น{' '}
              <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">/k/{activeSlug}</code>
            </li>
            <li>วาง URL พร้อมคำถามลงใน Microsoft Copilot Chat (เปิดโหมด Web Search)</li>
            <li>Copilot จะดึงเนื้อหาจาก Static HTML ของหน้าเว็บนั้นมาตอบพร้อมอ้างอิงแหล่งที่มา</li>
          </ol>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <div className="text-xs font-medium text-stone-500">วิธีที่ 02 · ตั้งค่า Public Website ใน Copilot Studio Agent</div>
          <h2 className="text-lg font-bold text-stone-900">แก้ปัญหา AI Agent อ่านหน้าเว็บไม่เจอ</h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-stone-700 leading-relaxed">
            <li>
              เพิ่ม <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">{origin}/k/</code>{' '}
              ใน Knowledge &gt; Public websites (ความลึกไม่เกิน 2 ระดับ)
            </li>
            <li>
              Copilot Studio อาศัยดัชนีของ <strong>Bing Search</strong> — สำหรับโดเมนใหม่ให้กดปุ่ม{' '}
              <strong>ส่ง URL ให้ Bing / IndexNow ทันที</strong> ด้านล่างเพื่อให้ Bing เก็บข้อมูลเร็วขึ้น
            </li>
            <li>
              <strong>หากต้องการให้ Agent ตอบได้ทันที 100% โดยไม่ต้องรอ Bing:</strong> ดาวน์โหลดไฟล์{' '}
              <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">.txt</code> หรือ{' '}
              <code className="font-mono text-xs bg-stone-100 px-1.5 py-0.5 rounded">.md</code> แล้วอัปโหลดใน{' '}
              <strong>Knowledge &gt; Add Knowledge &gt; Files</strong>
            </li>
          </ol>
        </div>
      </section>

      {/* Interactive Prompt Builder + Live SSR Inspector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-stone-900">ตัวช่วยสร้าง Prompt และดาวน์โหลดไฟล์ให้ Agent</h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-700">
              เลือกบทความสาธารณะ
            </label>
            <select
              value={activeSlug}
              onChange={(e) => {
                setSelectedSlug(e.target.value);
                setInspectResult(null);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {articles.length === 0 ? (
                <option value="leave">/k/leave (ตัวอย่าง)</option>
              ) : (
                articles.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    /k/{a.slug} — {a.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-stone-700">
              คำถามที่ต้องการถาม Copilot
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg font-mono text-xs text-stone-800 whitespace-pre-wrap break-all">
            {builtPrompt}
          </div>

          <button
            type="button"
            onClick={() => copyText(builtPrompt, 'built')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            {copiedId === 'built' ? (
              <>
                <Check className="w-4 h-4" />
                <span>คัดลอก Prompt สำเร็จ</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>คัดลอก Prompt ไปวางใน Copilot Chat</span>
              </>
            )}
          </button>

          <div className="pt-3 border-t border-stone-200 space-y-2.5">
            <p className="text-xs font-semibold text-stone-900">
              ดาวน์โหลดไฟล์ Static / ข้อมูลดิบสำหรับ Bing &amp; Copilot Agent
            </p>
            <div className="grid grid-cols-3 gap-2">
              <a
                href={`/k/${activeSlug}.html?download=1`}
                download={`${activeSlug}.html`}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.html</span>
              </a>
              <a
                href={`/k/${activeSlug}.txt`}
                download={`${activeSlug}.txt`}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.txt</span>
              </a>
              <a
                href={`/k/${activeSlug}.md`}
                download={`${activeSlug}.md`}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md</span>
              </a>
            </div>
            <div className="p-2.5 bg-stone-50 border border-stone-200 rounded-lg flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-stone-700 truncate">
                {origin}/k/{activeSlug}.html
              </span>
              <button
                type="button"
                onClick={() => copyText(`${origin}/k/${activeSlug}.html`, 'rawhtml')}
                className="px-2.5 py-1 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === 'rawhtml' ? 'คัดลอกแล้ว' : 'คัดลอก .html'}
              </button>
            </div>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              หากจำเป็นต้องใช้ผ่าน URL อย่างเดียวกับ Microsoft 365 AI Agent และ Bing ยังไม่ Index โดเมน{' '}
              <span className="font-mono">*.ai.studio</span> สามารถยืนยันสิทธิ์ใน{' '}
              <a
                href="https://www.bing.com/webmasters"
                target="_blank"
                rel="noreferrer"
                className="text-blue-700 underline"
              >
                Bing Webmaster Tools
              </a>{' '}
              (ใส่รหัสใน Secret <span className="font-mono">BING_SITE_AUTH</span>) หรือนำไฟล์{' '}
              <span className="font-mono">{activeSlug}.html</span> ไปวางบน GitHub Pages / Cloudflare Pages (ฟรี, Header{' '}
              <span className="font-mono">public</span>) เพื่อให้ Bing Index ได้เร็วขึ้น
            </p>
          </div>
        </div>

        {/* Live SSR HTML Verifier + Bing IndexNow */}
        <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-stone-900">ทดสอบบอท &amp; ส่งดัชนีให้ Bing (IndexNow)</h2>
            <p className="text-xs text-stone-600 mt-1">
              ตรวจสอบ Static HTML ที่บอทมองเห็น และแจ้ง Bing ให้เข้ามาเก็บข้อมูลหน้าเว็บทันที
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runLiveSsrCheck}
              disabled={inspecting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-900 bg-stone-100 border border-stone-200 rounded-lg hover:bg-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>{inspecting ? 'กำลังดึง HTML...' : `ทดสอบ Static /k/${activeSlug}`}</span>
            </button>

            <button
              type="button"
              onClick={() => submitIndexNow(true)}
              disabled={submittingIndexNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-4 h-4" />
              <span>{submittingIndexNow ? 'กำลังส่ง IndexNow...' : 'ส่ง URL ให้ Bing / IndexNow ทันที'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <a
              href={`/k/${activeSlug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/k/${activeSlug}`);
              }}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              <span>เปิดหน้าจริง</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <a
              href={bingSiteCheckUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              <span>ตรวจสถานะ Bing Index (site:{hostname || 'domain'})</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {inspectResult && (
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-lg space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">HTTP Status</span>
                <span className="font-mono font-semibold text-stone-900 tabular-nums">
                  {inspectResult.status}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500">SSR HTML (เหมือนผู้ใช้ทั่วไป 100%)</span>
                <span className="font-medium text-stone-900">
                  {inspectResult.hasSsrArticle
                    ? inspectResult.tableRowCount > 0
                      ? `พบเนื้อหา + ตาราง ${inspectResult.tableRowCount} แถว`
                      : 'พบเนื้อหา SSR HTML ครบถ้วน'
                    : 'ไม่พบบทความสาธารณะ'}
                </span>
              </div>
              {inspectResult.scopedHeaderCount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">Semantic Table Headers</span>
                  <span className="font-mono text-stone-900 tabular-nums">
                    {inspectResult.scopedHeaderCount} คอลัมน์ (scope=&quot;col&quot;)
                  </span>
                </div>
              )}
              {inspectResult.schemaTypes.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Schema.org JSON-LD</span>
                  <span className="font-mono text-stone-900 text-right">
                    {inspectResult.schemaTypes.join(', ')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-stone-500">Meta Robots</span>
                <span className="font-mono text-stone-900">
                  {inspectResult.hasNoindex ? 'พบ noindex' : 'index, follow (ปกติ)'}
                </span>
              </div>
              {inspectResult.sizeKb > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">ขนาด HTML ดิบ</span>
                  <span className="font-mono text-stone-900 tabular-nums">
                    {inspectResult.sizeKb} KB
                  </span>
                </div>
              )}
              {inspectResult.canonical && (
                <div className="pt-2 border-t border-stone-200">
                  <p className="text-stone-500 mb-1">Canonical URL:</p>
                  <p className="font-mono text-stone-800 break-all">{inspectResult.canonical}</p>
                </div>
              )}
              <div className="pt-2 border-t border-stone-200">
                <p className="text-stone-500 mb-1">HTML Title:</p>
                <p className="font-medium text-stone-900">{inspectResult.title}</p>
              </div>
              {inspectResult.preview && (
                <div className="pt-2 border-t border-stone-200">
                  <p className="text-stone-500 mb-1">ข้อความที่บอทสกัดได้ (ตัวอย่าง):</p>
                  <p className="text-stone-700 leading-relaxed">{inspectResult.preview}...</p>
                </div>
              )}
            </div>
          )}

          {indexNowResult && (
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-lg space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-500">ผลการส่ง IndexNow ไปยัง Bing</span>
                <span className="font-mono font-semibold text-stone-900 tabular-nums">
                  HTTP {indexNowResult.status} ({indexNowResult.ok ? 'สำเร็จ' : 'ไม่สำเร็จ'})
                </span>
              </div>
              {indexNowResult.host && (
                <p className="text-stone-600">
                  Host: <span className="font-mono text-stone-900">{indexNowResult.host}</span>
                </p>
              )}
              {indexNowResult.submittedUrls && (
                <p className="text-stone-600">
                  ส่งทั้งหมด {indexNowResult.submittedUrls.length} URL เพื่อให้ Bing เข้ามาเก็บข้อมูลแล้ว
                </p>
              )}
              {indexNowResult.error && (
                <p className="text-red-700">{indexNowResult.error}</p>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center gap-4 text-xs text-stone-600">
            <a href="/llms.txt" target="_blank" rel="noreferrer" className="hover:text-blue-700 underline font-mono">
              /llms.txt
            </a>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-blue-700 underline font-mono">
              /sitemap.xml
            </a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="hover:text-blue-700 underline font-mono">
              /robots.txt
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

