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
    <header className="sticky top-0 z-30 h-16 px-5 md:px-8 flex items-center justify-between gap-8 bg-[#070A1C]/88 backdrop-blur-md border-b border-[#C9A24B]/20">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="font-display text-xl font-bold tracking-tight text-[#F1F5FF] hover:text-[#3D7BFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D7BFF] rounded"
      >
        Adam Player IPTV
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
