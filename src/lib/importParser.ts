import { ARTICLE_LIMITS } from '../types/knowledge';

export interface TableImportStats {
  rows: number;
  cols: number;
  truncated: boolean;
  originalChars: number;
}

export interface ParsedImportResult {
  title: string;
  summary: string;
  content: string;
  suggestedSlug: string;
  sourceNote: string;
  tableStats?: TableImportStats;
}

function cleanCell(val: string): string {
  return val
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDelimitedRows(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (delimiter === ',' && inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (delimiter === ',' && ch === '"' && cell.trim() === '') {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      row.push(cleanCell(cell));
      cell = '';
      continue;
    }

    if (ch === '\n') {
      row.push(cleanCell(cell));
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
      continue;
    }

    cell += ch;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cleanCell(cell));
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function rowsToMarkdownTable(rows: string[][]): { markdown: string; rows: number; cols: number } {
  if (rows.length === 0) return { markdown: '', rows: 0, cols: 0 };
  const colCount = Math.max(...rows.map((r) => r.length));
  const header = Array.from({ length: colCount }, (_, i) => rows[0][i] || `คอลัมภ์ ${i + 1}`);
  const sep = header.map(() => '---');
  const body = rows.slice(1);

  const mdLines = [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${Array.from({ length: colCount }, (_, i) => r[i] ?? '').join(' | ')} |`),
  ];

  return {
    markdown: mdLines.join('\n'),
    rows: body.length,
    cols: colCount,
  };
}

function isLikelyTsv(text: string): boolean {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .slice(0, 6)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return false;
  const tabCounts = lines.map((l) => (l.match(/\t/g) || []).length);
  return tabCounts[0] >= 1 && tabCounts.every((c) => c === tabCounts[0]);
}

function isLikelyCsv(text: string): boolean {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .slice(0, 6)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return false;
  const commaCounts = lines.map((l) => (l.match(/,/g) || []).length);
  return commaCounts[0] >= 2 && commaCounts.every((c) => c >= 1);
}

function htmlToMarkdown(html: string): { markdown: string; tableStats?: { rows: number; cols: number } } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, noscript, nav, footer').forEach((el) => el.remove());

  const lines: string[] = [];
  let maxRows = 0;
  let maxCols = 0;

  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/\s+/g, ' ');
      if (txt.trim()) lines.push(txt);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'h1') {
      lines.push(`\n# ${el.textContent?.trim() || ''}\n`);
    } else if (tag === 'h2') {
      lines.push(`\n## ${el.textContent?.trim() || ''}\n`);
    } else if (tag === 'h3' || tag === 'h4') {
      lines.push(`\n### ${el.textContent?.trim() || ''}\n`);
    } else if (tag === 'li') {
      lines.push(`- ${el.textContent?.trim() || ''}\n`);
    } else if (tag === 'table') {
      const trs = Array.from(el.querySelectorAll('tr'));
      const grid = trs
        .map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map((cell) => cleanCell(cell.textContent || '')),
        )
        .filter((r) => r.some((c) => c.length > 0));
      if (grid.length > 0) {
        const converted = rowsToMarkdownTable(grid);
        maxRows += converted.rows;
        maxCols = Math.max(maxCols, converted.cols);
        lines.push(`\n${converted.markdown}\n\n`);
      }
    } else if (tag === 'p' || tag === 'div' || tag === 'section') {
      const prevLen = lines.length;
      el.childNodes.forEach(walk);
      if (lines.length > prevLen) lines.push('\n\n');
    } else {
      el.childNodes.forEach(walk);
    }
  }

  walk(doc.body);
  return {
    markdown: lines
      .join('')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    tableStats: maxRows > 0 ? { rows: maxRows, cols: maxCols } : undefined,
  };
}

export function suggestShortSlug(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join('-');
  if (ascii && ARTICLE_LIMITS.slugPattern.test(ascii)) {
    return ascii.slice(0, 32);
  }
  return `doc-${Math.random().toString(36).slice(2, 6)}`;
}

export function parseImportedContent(
  rawText: string,
  fileName?: string,
): ParsedImportResult {
  const cleanedRaw = rawText.replace(/^\uFEFF/, '').trim();
  const nameWithoutExt = fileName ? fileName.replace(/\.[^.]+$/, '') : '';
  const ext = fileName?.split('.').pop()?.toLowerCase() || '';

  let markdown = cleanedRaw;
  let tableStats: TableImportStats | undefined;

  if (ext === 'html' || ext === 'htm' || /<(html|body|p|h1|h2|table|div)\b/i.test(cleanedRaw)) {
    const converted = htmlToMarkdown(cleanedRaw);
    markdown = converted.markdown;
    if (converted.tableStats) {
      tableStats = {
        ...converted.tableStats,
        truncated: markdown.length > ARTICLE_LIMITS.contentMax,
        originalChars: markdown.length,
      };
    }
  } else if (ext === 'tsv' || isLikelyTsv(cleanedRaw)) {
    const parsedRows = parseDelimitedRows(cleanedRaw, '\t');
    const converted = rowsToMarkdownTable(parsedRows);
    markdown = converted.markdown;
    tableStats = {
      rows: converted.rows,
      cols: converted.cols,
      truncated: markdown.length > ARTICLE_LIMITS.contentMax,
      originalChars: markdown.length,
    };
  } else if (ext === 'csv' || isLikelyCsv(cleanedRaw)) {
    const parsedRows = parseDelimitedRows(cleanedRaw, ',');
    const converted = rowsToMarkdownTable(parsedRows);
    markdown = converted.markdown;
    tableStats = {
      rows: converted.rows,
      cols: converted.cols,
      truncated: markdown.length > ARTICLE_LIMITS.contentMax,
      originalChars: markdown.length,
    };
  }

  // Extract first H1 if present
  const h1Match = markdown.match(/^#\s+(.+)$/m);
  const title = h1Match ? h1Match[1].trim() : nameWithoutExt || 'ตารางข้อมูลความรู้ใหม่';
  if (h1Match) {
    markdown = markdown.replace(/^#\s+.+\r?\n?/, '').trim();
  }

  const firstParagraph = markdown
    .split(/\n\n+/)
    .map((p) => p.replace(/[#>*`|_-]/g, ' ').replace(/\s+/g, ' ').trim())
    .find((p) => p.length > 10);

  const summary = tableStats
    ? `ตารางข้อมูล ${title} จำนวน ${tableStats.rows.toLocaleString()} รายการ (${tableStats.cols} คอลัมน์)`.slice(
        0,
        ARTICLE_LIMITS.summaryMax,
      )
    : (firstParagraph || title).slice(0, ARTICLE_LIMITS.summaryMax);

  const truncated = markdown.length > ARTICLE_LIMITS.contentMax;
  let finalContent = markdown || title;
  if (truncated) {
    // Trim cleanly at the last complete line before contentMax so table rows are never cut mid-row
    const slice = finalContent.slice(0, ARTICLE_LIMITS.contentMax);
    const lastNewline = slice.lastIndexOf('\n');
    finalContent = lastNewline > 0 ? slice.slice(0, lastNewline) : slice;
  }

  if (tableStats) {
    tableStats.truncated = truncated;
  }

  return {
    title: title.slice(0, ARTICLE_LIMITS.titleMax),
    summary,
    content: finalContent,
    suggestedSlug: suggestShortSlug(nameWithoutExt || title),
    sourceNote: fileName
      ? `นำเข้าจากไฟล์ ${fileName}`.slice(0, ARTICLE_LIMITS.sourceNoteMax)
      : 'นำเข้าข้อมูลตาราง / OneDrive / SharePoint',
    tableStats,
  };
}
