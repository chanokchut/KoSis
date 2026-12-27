import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from './firebase';
import { fetchPublicArticlesList } from './lib/knowledgeService';
import { KnowledgeArticle } from './types/knowledge';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppRoute, Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { ArticleView } from './components/ArticleView';
import { DirectoryView } from './components/DirectoryView';
import { CopilotGuideView } from './components/CopilotGuideView';
import { StudioView } from './components/StudioView';
import { CarePlanDashboardView } from './components/CarePlanDashboardView';
import { LtcCarePlanView } from './components/LtcCarePlanView';
import { CarePlanWatchlistView } from './components/CarePlanWatchlistView';
import { StaffDirectoryView } from './components/StaffDirectoryView';

const ADMIN_EMAIL = 'chanokchut.nhso@gmail.com';

function parseRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { name: 'home' };
  if (clean === '/care-plan') return { name: 'care-plan' };
  if (clean === '/ltc-care-plan') return { name: 'ltc-care-plan' };
  if (clean === '/care-plan/watchlist' || clean === '/watchlist') return { name: 'watchlist' };
  if (clean === '/staff') return { name: 'staff' };
  if (clean === '/all') return { name: 'all' };
  if (clean === '/copilot') return { name: 'copilot' };
  if (clean === '/studio') return { name: 'studio' };
  if (clean.startsWith('/k/')) {
    const slug = decodeURIComponent(clean.slice(3)).toLowerCase();
    if (slug) return { name: 'article', slug };
  }
  const topSlug = decodeURIComponent(clean.slice(1)).toLowerCase();
  if (topSlug && !topSlug.includes('/')) {
    return { name: 'article', slug: topSlug };
  }
  return { name: 'home' };
}

function getQueryTag(searchStr: string): string {
  const params = new URLSearchParams(searchStr);
  return (params.get('tag') || '').replace(/^#+/, '').toLowerCase();
}

function getQueryFund(searchStr: string): string {
  const params = new URLSearchParams(searchStr);
  return (params.get('fund') || '').trim();
}

function getQueryEmbed(searchStr: string): boolean {
  return new URLSearchParams(searchStr).get('embed') === '1';
}

function getHydratedArticles(): KnowledgeArticle[] {
  if (typeof window === 'undefined' || !Array.isArray(window.__INITIAL_ARTICLES__)) return [];
  return window.__INITIAL_ARTICLES__
    .filter((a): a is Partial<KnowledgeArticle> & { slug: string } => Boolean(a && typeof a.slug === 'string'))
    .map((a) => ({
      slug: a.slug,
      title: a.title || '',
      summary: a.summary || '',
      category: a.category || 'General',
      content: a.content || '',
      sourceNote: a.sourceNote || '',
      hashtags: Array.isArray(a.hashtags) ? a.hashtags : [],
      faqs: Array.isArray(a.faqs) ? a.faqs : [],
      isPublic: Boolean(a.isPublic ?? true),
      ownerId: a.ownerId || '',
      authorName: a.authorName || '',
      createdAt: a.createdAt || '',
      updatedAt: a.updatedAt || '',
    }));
}

function AppContent() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [tagFilter, setTagFilter] = useState<string>(() => getQueryTag(window.location.search));
  const [fundParam, setFundParam] = useState<string>(() => getQueryFund(window.location.search));
  const [isEmbed, setIsEmbed] = useState<boolean>(() => getQueryEmbed(window.location.search));
  const [articles, setArticles] = useState<KnowledgeArticle[]>(() => getHydratedArticles());
  const [loadingArticles, setLoadingArticles] = useState<boolean>(() => getHydratedArticles().length === 0);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [studioEditSlug, setStudioEditSlug] = useState<string | undefined>(undefined);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const loadPublic = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingArticles(true);
    }
    try {
      const list = await fetchPublicArticlesList();
      setArticles(list);
    } finally {
      setLoadingArticles(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const hasHydrated = getHydratedArticles().length > 0;
    loadPublic(hasHydrated);
  }, [loadPublic]);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute(window.location.pathname));
      setTagFilter(getQueryTag(window.location.search));
      setFundParam(getQueryFund(window.location.search));
      setIsEmbed(getQueryEmbed(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) return;
    if (route.name === 'staff' || route.name === 'studio') {
      robotsMeta.setAttribute('content', 'noindex, nofollow, noarchive');
    } else {
      robotsMeta.setAttribute('content', 'index, follow, max-snippet:-1, max-image-preview:large');
    }
  }, [route.name]);

  const navigate = useCallback((path: string) => {
    const [pathname, queryPart] = path.split('?');
    const cleanPath = pathname || '/';
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    const nextRoute = parseRoute(cleanPath);
    setRoute(nextRoute);
    setTagFilter(queryPart ? getQueryTag(`?${queryPart}`) : '');
    setFundParam(queryPart ? getQueryFund(`?${queryPart}`) : '');
    if (nextRoute.name === 'home') {
      document.title = 'NHSO9 Knowledge — Public Knowledge Hub for Copilot Chat';
    } else if (nextRoute.name === 'care-plan') {
      document.title = 'แดชบอร์ด Care Plan กองทุน LTC เขต 9 — NHSO9 Knowledge';
    } else if (nextRoute.name === 'ltc-care-plan') {
      document.title = 'LTC Care Plan เขต 9 (ณ 27 ธันวาคม 2569) — NHSO9 Knowledge';
    } else if (nextRoute.name === 'watchlist') {
      document.title = 'บัญชีเร่งรัด LTC รายกองทุน (Priority Watchlist) — NHSO9 Knowledge';
    } else if (nextRoute.name === 'staff') {
      document.title = 'บุคลากร สปสช. เขต 9 นครราชสีมา — NHSO9 Knowledge';
    } else if (nextRoute.name === 'all') {
      document.title = 'สารบัญความรู้ทั้งหมด — NHSO9 Knowledge';
    } else if (nextRoute.name === 'copilot') {
      document.title = 'วิธีเชื่อมต่อ Copilot & AI Search — NHSO9 Knowledge';
    } else if (nextRoute.name === 'studio') {
      document.title = 'สตูดิโอจัดการความรู้ — NHSO9 Knowledge';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePrimaryAction = async () => {
    if (user) {
      setStudioEditSlug(undefined);
      navigate('/studio');
    } else {
      try {
        await signInWithGoogle();
        navigate('/studio');
      } catch {
        navigate('/studio');
      }
    }
  };

  const handleEditArticle = (slug: string) => {
    setStudioEditSlug(slug);
    navigate('/studio');
  };

  const isVerifiedSignedIn = Boolean(user?.emailVerified);
  const isAdmin = Boolean(isVerifiedSignedIn && user?.email === ADMIN_EMAIL);

  const hideChrome = isEmbed && (route.name === 'ltc-care-plan' || route.name === 'care-plan');

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      {!hideChrome && (
        <Navbar
          route={route}
          isSignedIn={isVerifiedSignedIn}
          onNavigate={(p) => {
            setStudioEditSlug(undefined);
            navigate(p);
          }}
          onPrimaryAction={handlePrimaryAction}
        />
      )}

      <main className="flex-1">
        {route.name === 'home' && (
          <HomeView
            key={tagFilter || 'all'}
            articles={articles}
            loading={loadingArticles}
            origin={origin}
            initialTag={tagFilter}
            onNavigate={navigate}
            onCreateClick={() => navigate('/studio')}
          />
        )}

        {route.name === 'care-plan' && (
          <CarePlanDashboardView onNavigate={navigate} embed={isEmbed} />
        )}

        {route.name === 'ltc-care-plan' && (
          <LtcCarePlanView onNavigate={navigate} embed={isEmbed} />
        )}

        {route.name === 'watchlist' && (
          <CarePlanWatchlistView
            initialFundCode={fundParam || undefined}
            isAdmin={isAdmin}
            onNavigate={navigate}
          />
        )}

        {route.name === 'staff' &&
          (!authReady ? (
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
              <div className="h-40 bg-white border border-stone-200 rounded-xl animate-pulse" />
            </div>
          ) : isVerifiedSignedIn && user ? (
            <StaffDirectoryView
              user={user}
              isAdmin={isAdmin}
              onSignIn={async () => {
                await signInWithGoogle();
              }}
            />
          ) : (
            <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
              <div className="bg-white border border-stone-200 rounded-xl p-8 space-y-5">
                <h1 className="text-2xl font-bold text-stone-900">
                  เข้าสู่ระบบเพื่อดูข้อมูลบุคลากร เขต 9
                </h1>
                <p className="text-sm text-stone-600 leading-relaxed">
                  หน้านี้ปิดการเข้าถึงแบบสาธารณะแล้ว กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อดูรายชื่อบุคลากร ช่องทางติดต่อ และงานที่รับผิดชอบ
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await signInWithGoogle();
                    }}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    เข้าสู่ระบบด้วย Google
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    กลับหน้าหลัก
                  </button>
                </div>
              </div>
            </div>
          ))}

        {route.name === 'all' && (
          <DirectoryView articles={articles} origin={origin} onNavigate={navigate} />
        )}

        {route.name === 'copilot' && (
          <CopilotGuideView articles={articles} origin={origin} onNavigate={navigate} />
        )}

        {route.name === 'article' && (
          <ArticleView
            slug={route.slug}
            origin={origin}
            currentUserId={user?.uid}
            isAdmin={isAdmin}
            onNavigate={navigate}
            onEdit={handleEditArticle}
          />
        )}

        {route.name === 'studio' && (
          <StudioView
            user={user}
            authReady={authReady}
            origin={origin}
            initialEditSlug={studioEditSlug}
            onSignIn={async () => {
              await signInWithGoogle();
            }}
            onSignOut={async () => {
              await logOut();
            }}
            onNavigate={navigate}
            onArticlesChanged={loadPublic}
          />
        )}
      </main>

      {!hideChrome && (
        <footer className="border-t border-stone-200 bg-white mt-16">
          <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
            <p>NHSO9 Knowledge by Chanokchut.y</p>
            <div className="flex items-center gap-4 font-mono">
              <a href="/llms.txt" target="_blank" rel="noreferrer" className="hover:text-stone-900">
                /llms.txt
              </a>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-stone-900">
                /sitemap.xml
              </a>
              <a href="/robots.txt" target="_blank" rel="noreferrer" className="hover:text-stone-900">
                /robots.txt
              </a>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
