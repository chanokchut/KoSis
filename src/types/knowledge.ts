export interface FaqItem {
  q: string;
  a: string;
}

export interface KnowledgeArticle {
  slug: string;
  title: string;
  summary: string;
  category: string;
  content: string;
  sourceNote: string;
  hashtags: string[];
  faqs: FaqItem[];
  isPublic: boolean;
  ownerId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeArticleInput {
  slug: string;
  title: string;
  summary: string;
  category: string;
  content: string;
  sourceNote: string;
  hashtags: string[];
  faqs: FaqItem[];
  isPublic: boolean;
  authorName: string;
}

// Synchronized directly with firebase-blueprint.json & firestore.rules
export const ARTICLE_LIMITS = {
  slugPattern: /^[a-z0-9][a-z0-9-]{0,47}$/,
  slugMin: 1,
  slugMax: 48,
  titleMax: 160,
  summaryMax: 500,
  categoryMax: 60,
  contentMax: 250000,
  sourceNoteMax: 120,
  authorNameMax: 100,
  hashtagsMaxCount: 10,
  hashtagMax: 40,
  faqsMaxCount: 10,
  faqQMax: 300,
  faqAMax: 1000,
} as const;

export const DEFAULT_CATEGORIES = [
  'HR & สวัสดิการ',
  'IT & ระบบงาน',
  'นโยบายองค์กร',
  'คู่มือปฏิบัติงาน',
  'คำถามที่พบบ่อย',
] as const;

declare global {
  interface Window {
    __INITIAL_ARTICLE__?: Partial<KnowledgeArticle> & { slug?: string };
    __INITIAL_ARTICLE_META__?: Partial<Omit<KnowledgeArticle, 'content'>> & { slug?: string };
    __INITIAL_ARTICLES__?: Array<Partial<KnowledgeArticle> & { slug?: string }>;
  }
}

