import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppRoute =
  | { name: 'home' }
  | { name: 'care-plan' }
  | { name: 'watchlist' }
  | { name: 'staff' }
  | { name: 'all' }
  | { name: 'copilot' }
  | { name: 'studio'; editSlug?: string }
  | { name: 'article'; slug: string };

interface NavbarProps {
  route: AppRoute;
  isSignedIn: boolean;
  onNavigate: (path: string) => void;
  onPrimaryAction: () => void;
}

export function Navbar({ route, isSignedIn, onNavigate, onPrimaryAction }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'หน้าแรก', path: '/', active: route.name === 'home' },
    { label: 'Care Plan เขต 9', path: '/care-plan', active: route.name === 'care-plan' || route.name === 'watchlist' },
    { label: 'บุคลากรเขต 9', path: '/staff', active: route.name === 'staff' },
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
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          className="text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
        >
          NHSO9 Knowledge
        </a>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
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

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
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
            className="md:hidden p-2 text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-3 space-y-2">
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
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onPrimaryAction();
            }}
            className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
          >
            {isSignedIn ? '+ สร้าง Short Page' : 'เข้าสู่ระบบจัดการ'}
          </button>
        </div>
      )}
    </header>
  );
}
