import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { MediaItem, MediaKind } from '../types';
import { MediaPoster } from './MediaPoster';

interface GlobalSearchViewProps {
  items: MediaItem[];
  lockedCategories: string[];
  onSelectChannel: (channel: MediaItem) => void;
  onSelectVod: (item: MediaItem) => void;
}

const KIND_LABELS: Record<'all' | MediaKind, string> = {
  all: 'الكل',
  live: 'مباشر',
  vod: 'أفلام',
  series: 'مسلسلات',
  anime: 'أنمي',
};

export function GlobalSearchView({
  items,
  lockedCategories,
  onSelectChannel,
  onSelectVod,
}: GlobalSearchViewProps) {
  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | MediaKind>('all');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => {
        if (lockedCategories.includes(it.group)) return false;
        if (filterKind !== 'all' && it.kind !== filterKind) return false;
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q) ||
          (it.plot || '').toLowerCase().includes(q) ||
          (it.cast || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 120);
  }, [items, lockedCategories, filterKind, query]);

  return (
    <main className="flex-1 w-full max-w-[1180px] mx-auto px-5 md:px-8 py-6 flex flex-col gap-5">
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold text-white">البحث الشامل</h1>
        <p className="mt-1 text-sm text-slate-300/80">
          ابحث في القنوات المباشرة والأفلام والمسلسلات والأنمي في مكان واحد
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="اكتب اسم قناة، فيلم، مسلسل، أنمي، أو ممثل..."
            className="w-full pr-11 pl-4 py-3 rounded-xl bg-[#121736] border border-[#C9A24B]/35 focus:border-[#3D7BFF] outline-none text-sm md:text-base text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1028] border border-[#C9A24B]/22">
          {(['all', 'live', 'vod', 'series', 'anime'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-medium cursor-pointer whitespace-nowrap ${
                filterKind === k ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-400 font-tabular">النتائج المعروضة: {results.length}</p>

      {results.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#121736]/75 border border-[#C9A24B]/20 text-center text-sm text-slate-300">
          لم يتم العثور على نتائج مطابقة لعبارة البحث.
        </div>
      ) : (
        <div className="divide-y divide-[#C9A24B]/12 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 overflow-hidden">
          {results.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => (it.kind === 'live' ? onSelectChannel(it) : onSelectVod(it))}
              className="w-full p-3.5 flex items-center gap-4 text-right hover:bg-white/5 transition-colors cursor-pointer"
            >
              <div className="w-12 h-14 rounded-lg overflow-hidden border border-[#C9A24B]/22 bg-[#0B1028] shrink-0">
                <MediaPoster src={it.image} alt={it.name} kind={it.kind} tone={it.fallbackTone} iconSize={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">{it.name}</p>
                <p className="mt-0.5 text-xs text-slate-300/75 truncate">
                  {KIND_LABELS[it.kind]} · {it.group}
                  {it.year ? ` · ${it.year}` : ''}
                </p>
              </div>
              <span className="text-xs text-[#3D7BFF] font-medium shrink-0">
                {it.kind === 'live' ? 'مشاهدة' : 'التفاصيل'}
              </span>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
