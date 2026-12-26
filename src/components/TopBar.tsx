import type { AppPage } from '../types';

interface TopBarProps {
  page: AppPage;
  onNavigate: (page: AppPage) => void;
}

const NAV_ITEMS: { id: AppPage; label: string }[] = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'matches', label: 'المباريات' },
  { id: 'history', label: 'آخر المشاهدات' },
  { id: 'search', label: 'بحث شامل' },
];

export function TopBar({ page, onNavigate }: TopBarProps) {
  return (
    <header
      className="sticky top-0 z-30 min-h-14 sm:h-16 px-3 sm:px-5 md:px-8 flex items-center justify-between gap-3 sm:gap-8 bg-[#050C20]/82 backdrop-blur-md border-b border-[#F5C563]/22 shadow-[0_6px_24px_rgba(0,0,0,0.3)]"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Zone 1: Adam IPTV 4K wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="font-display text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-l from-[#38BDF8] via-[#818CF8] to-[#F5C563] bg-clip-text text-transparent hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C563] rounded"
      >
        آدم Adam IPTV 4K
      </button>

      {/* Zone 2: Concise single-line navigation links */}
      <nav aria-label="التنقل الرئيسي" className="hidden md:flex items-center gap-7 text-sm font-medium">
        {NAV_ITEMS.map((item) => {
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D7BFF] rounded ${
                active ? 'text-white' : 'text-slate-300/80 hover:text-white'
              }`}
            >
              {item.label}
              <span
                className={`absolute right-0 left-0 -bottom-1 h-0.5 rounded-full bg-[#3D7BFF] transition-opacity ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <button
        type="button"
        onClick={() => onNavigate('settings')}
        className={`px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] ${
          page === 'settings' || page === 'servers'
            ? 'bg-[#3D7BFF] text-white'
            : 'bg-[#151A3A] text-slate-100 border border-[#C9A24B]/40 hover:border-[#C9A24B]'
        }`}
      >
        الإعدادات
      </button>
    </header>
  );
}
