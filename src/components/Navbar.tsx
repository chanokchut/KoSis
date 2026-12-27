import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppRoute =
  | { name: 'home' }
  | { name: 'care-plan' }
  | { name: 'ltc-care-plan' }
  | { name: 'watchlist' }
  | { name: 'staff' }
  | { name: 'all' }
  | { name: 'copilot' }
  | { name: 'studio'; editSlug?: string }
  | { name: 'article'; slug: string };

type FontScaleKey = 'sm' | 'md' | 'lg' | 'xl';

const FONT_SCALE_STORAGE_KEY = 'nhso9_font_scale';
const FONT_SCALE_OPTIONS: Array<{ key: FontScaleKey; label: string; title: string }> = [
  { key: 'sm', label: 'ก-', title: 'ตัวอักษรเล็ก (14px)' },
  { key: 'md', label: 'ก', title: 'ตัวอักษรปกติ (16px)' },
  { key: 'lg', label: 'ก+', title: 'ตัวอักษรใหญ่ (18px)' },
  { key: 'xl', label: 'ก++', title: 'ตัวอักษรใหญ่มาก (20px)' },
];

function readStoredFontScale(): FontScaleKey {
  if (typeof window === 'undefined') return 'md';
  try {
    const raw = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') return raw;
  } catch {
    // Ignore storage access errors in restricted iframes.
  }
  return 'md';
}

function applyFontScaleClass(scale: FontScaleKey) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('font-scale-sm', 'font-scale-md', 'font-scale-lg', 'font-scale-xl');
  root.classList.add(`font-scale-${scale}`);
}

interface NavbarProps {
  route: AppRoute;
  isSignedIn: boolean;
  onNavigate: (path: string) => void;
  onPrimaryAction: () => void;
}

export function Navbar({ route, isSignedIn, onNavigate, onPrimaryAction }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fontScale, setFontScale] = useState<FontScaleKey>(() => readStoredFontScale());

  useEffect(() => {
    applyFontScaleClass(fontScale);
    try {
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, fontScale);
    } catch {
      // Ignore storage access errors in restricted iframes.
    }
  }, [fontScale]);

  const navItems = [
    { label: 'หน้าแรก', path: '/', active: route.name === 'home' },
    {
      label: 'Care Plan เขต 9',
      path: '/care-plan',
      active: route.name === 'care-plan' || route.name === 'watchlist',
    },
    {
      label: 'LTC Care Plan เขต 9',
      path: '/ltc-care-plan',
      active: route.name === 'ltc-care-plan',
    },
    ...(isSignedIn
      ? [{ label: 'บุคลากรเขต 9', path: '/staff', active: route.name === 'staff' }]
      : []),
    { label: 'สารบัญทั้งหมด', path: '/all', active: route.name === 'all' },
    { label: 'เชื่อมต่อ Copilot', path: '/copilot', active: route.name === 'copilot' },
    { label: 'สตูดิโอจัดการ', path: '/studio', active: route.name === 'studio' },
  ];

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          className="text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
        >
          NHSO9 Knowledge
        </a>

        {/* Zone 2: Single-line text nav links */}
        <nav className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-sm font-medium text-stone-600">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => handleLink(e, item.path)}
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                item.active
                  ? 'text-blue-700 border-blue-700'
                  : 'border-transparent hover:text-stone-900 hover:border-stone-300'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Font size control + 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="ปรับขนาดตัวอักษร"
            className="hidden sm:inline-flex items-center rounded-lg border border-stone-300 bg-stone-50 p-0.5"
          >
            {FONT_SCALE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                title={opt.title}
                aria-pressed={fontScale === opt.key}
                onClick={() => setFontScale(opt.key)}
                className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  fontScale === opt.key
                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-stone-200'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onPrimaryAction}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSignedIn ? '+ สร้าง Short Page' : 'เข้าสู่ระบบจัดการ'}
          </button>

          <button
            type="button"
            aria-label="เปิดเมนูนำทาง"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 py-3 space-y-3">
          <div className="space-y-1">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLink(e, item.path)}
                className={`block py-2 text-sm font-medium ${
                  item.active ? 'text-blue-700' : 'text-stone-700'
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
            <span className="text-xs text-stone-500">ขนาดตัวอักษร</span>
            <div
              role="group"
              aria-label="ปรับขนาดตัวอักษร"
              className="inline-flex items-center rounded-lg border border-stone-300 bg-stone-50 p-0.5"
            >
              {FONT_SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  title={opt.title}
                  aria-pressed={fontScale === opt.key}
                  onClick={() => setFontScale(opt.key)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    fontScale === opt.key
                      ? 'bg-white text-blue-700 shadow-xs ring-1 ring-stone-200'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onPrimaryAction();
            }}
            className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
          >
            {isSignedIn ? '+ สร้าง Short Page' : 'เข้าสู่ระบบจัดการ'}
          </button>
        </div>
      )}
    </header>
  );
}
