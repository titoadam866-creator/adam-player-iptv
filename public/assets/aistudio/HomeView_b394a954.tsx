import { useEffect, useState } from 'react';
import { RefreshCw, Server, Play } from 'lucide-react';
import { CATEGORY_ART } from '../data/catalog';
import type { ClockFormat, HistoryEntry, MediaKind, ServerConfig } from '../types';
import { formatClock, formatDuration } from '../utils/format';

interface HomeViewProps {
  counts: Record<MediaKind, number>;
  activeServer: ServerConfig;
  clockFormat: ClockFormat;
  loading: boolean;
  error: string | null;
  recentContinue: HistoryEntry | null;
  onOpenKind: (kind: MediaKind) => void;
  onRefresh: () => void;
  onOpenServers: () => void;
  onResumeRecent: (entry: HistoryEntry) => void;
}

const CARDS: { kind: MediaKind; title: string; subtitle: string; art: string; side: 'left' | 'right' }[] = [
  { kind: 'live', title: 'البث المباشر', subtitle: 'قنوات ودليل برامج', art: CATEGORY_ART.live, side: 'left' },
  { kind: 'vod', title: 'الأفلام', subtitle: 'ملصقات وقصص وتقييمات', art: CATEGORY_ART.movies, side: 'left' },
  { kind: 'series', title: 'المسلسلات', subtitle: 'مواسم وحلقات متتالية', art: CATEGORY_ART.series, side: 'right' },
  { kind: 'anime', title: 'أنمي', subtitle: 'مترجم وحلقات محدثة', art: CATEGORY_ART.anime, side: 'right' },
];

export function HomeView({
  counts,
  activeServer,
  clockFormat,
  loading,
  error,
  recentContinue,
  onOpenKind,
  onRefresh,
  onOpenServers,
  onResumeRecent,
}: HomeViewProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="relative z-10 flex-1 w-full max-w-[1500px] mx-auto px-4 md:px-7 py-3 flex flex-col gap-4 min-h-[calc(100dvh-4rem)]">
      {/* Full-screen home background */}
      <div aria-hidden="true" className="fixed inset-0 -z-10">
        <img src="/src/assets/images/home_bg.jpg" alt="" className="w-full h-full object-cover object-top" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050714]/85 via-[#050714]/10 to-[#050714]/45" />
      </div>
      {/* Workspace context strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-white tracking-tight drop-shadow-lg [text-wrap:balance]">
            اختر وجهتك للمشاهدة
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-sm text-slate-300/80">
            <span>{activeServer.label}</span>
            {activeServer.expiry && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-tabular">ينتهي الاشتراك {activeServer.expiry}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-tabular">{formatClock(now, clockFormat)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenServers}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-[#151A3A] text-slate-100 border border-[#C9A24B]/30 hover:border-[#C9A24B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Server size={15} />
            السيرفرات
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-[#151A3A] text-slate-100 border border-[#C9A24B]/30 hover:border-[#C9A24B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            تحديث القوائم
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-950/45 border border-red-400/35 text-sm text-red-100 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1 rounded-md bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Four signature tilted 3D category cards */}
      <section
        aria-label="أقسام المحتوى الرئيسية"
        className="perspective-stage mt-auto grid grid-cols-2 landscape:grid-cols-4 gap-3 md:gap-5 pt-2"
      >
        {CARDS.map((card) => (
          <button
            key={card.kind}
            type="button"
            onClick={() => onOpenKind(card.kind)}
            className={`tilt-card ${
              card.side === 'left' ? 'tilt-card-left' : 'tilt-card-right'
            } group relative rounded-2xl overflow-hidden border border-[#C9A24B]/50 bg-[#121736]/25 text-right flex flex-col justify-end min-h-[240px] landscape:min-h-0 landscape:h-[60dvh] shadow-2xl shadow-black/60 cursor-pointer focus-visible:outline-none`}
          >
            <img
              src={card.art}
              alt={card.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-70 transition-transform duration-300 ease-out group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050714]/95 via-[#050714]/20 to-transparent" />
            <div className="relative z-10 p-4 md:p-6 flex flex-col gap-1">
              <span className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
                {card.title}
              </span>
              <span className="text-sm text-slate-200/85 flex items-center gap-2">
                                <span className="font-tabular text-[#E8B94B] whitespace-nowrap">
                  {loading ? 'جارٍ التحميل' : `${counts[card.kind]} عنصر`}
                </span>
              </span>
            </div>
          </button>
        ))}
      </section>

      {/* Quiet Continue Watching bar when a recent VOD/episode exists */}
      {recentContinue && (
        <section className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 rounded-xl bg-[#121736]/85 border border-[#C9A24B]/28">
          <div className="min-w-0">
            <p className="text-xs text-[#E8B94B] font-medium">متابعة المشاهدة</p>
            <p className="mt-0.5 text-base font-semibold text-white truncate">
              {recentContinue.parentTitle ? `${recentContinue.parentTitle} · ` : ''}
              {recentContinue.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-300/80 font-tabular">
              توقفت عند {formatDuration(recentContinue.posSec)}
              {recentContinue.durSec > 0 ? ` / ${formatDuration(recentContinue.durSec)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onResumeRecent(recentContinue)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play size={15} className="fill-current" />
            استكمال المشاهدة
          </button>
        </section>
      )}
    </main>
  );
}
