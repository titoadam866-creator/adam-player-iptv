import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Headphones,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trophy,
  Tv,
  Users,
  Wifi,
  FilePlay,
  Image as ImageIcon,
  Play,
} from 'lucide-react';
import { CATEGORY_ART } from '../data/catalog';
import type {
  ClockFormat,
  HistoryEntry,
  HomeBgClarity,
  MatchItem,
  MediaItem,
  MediaKind,
  RadioStation,
  ServerConfig,
  TileBorderStyle,
} from '../types';
import { fetchLiveMatches, fetchXtreamSeriesEpisodes, fetchXtreamVodInfo } from '../utils/iptv';
import { formatDateParam } from '../utils/format';
import { getServerExpiryStatus } from '../utils/serverHealth';
import { MediaPoster } from './MediaPoster';
import { PWAInstallButton } from './PWAInstallButton';
import { AdamCrownLogo } from './AdamCrownLogo';

interface HomeViewProps {
  catalog: MediaItem[];
  servers: ServerConfig[];
  activeServer: ServerConfig;
  clockFormat: ClockFormat;
  bgClarity: HomeBgClarity;
  onChangeBgClarity: (clarity: HomeBgClarity) => void;
  tileBorderStyle: TileBorderStyle;
  showScoreTicker: boolean;
  history: HistoryEntry[];
  positions: Record<string, number>;
  activeRadio: RadioStation | null;
  radioPlaying: boolean;
  loading: boolean;
  error: string | null;
  onOpenKind: (kind: MediaKind, onlyFavorites?: boolean) => void;
  onOpenDetails: (item: MediaItem) => void;
  onPlayMovie: (item: MediaItem, startSec: number) => void;
  onResumeHistory: (entry: HistoryEntry) => void;
  onOpenMatches: () => void;
  onOpenSettings: () => void;
  onOpenAddAccount: () => void;
  onOpenRadio: () => void;
  onOpenSearch: () => void;
  onSelectServer: (id: string) => void;
  onPickLocalVideo: () => void;
  onPickLocalAudio: () => void;
  onRefresh: () => void;
}

const ACCOUNT_RING_COLORS = [
  { border: 'border-[#A855F7]', avatar: 'from-[#6366F1] to-[#A855F7]' },
  { border: 'border-[#EC4899]', avatar: 'from-[#A855F7] to-[#EC4899]' },
  { border: 'border-[#38BDF8]', avatar: 'from-[#0284C7] to-[#38BDF8]' },
  { border: 'border-[#F59E0B]', avatar: 'from-[#EA580C] to-[#F59E0B]' },
];

function kindArabicLabel(kind: MediaKind): string {
  if (kind === 'vod') return 'فيلم';
  if (kind === 'series') return 'مسلسل';
  if (kind === 'anime') return 'أنمي وكرتون';
  return 'مباشر';
}

const BG_CLARITY_PRESETS: Record<
  HomeBgClarity,
  {
    label: string;
    imgClass: string;
    scrimClass: string;
    vignetteClass: string;
    glassBar: string;
    tileInner: string;
    tileArtOpacity: string;
    tileTintOpacity: string;
  }
> = {
  low: {
    label: 'خفيف',
    imgClass: 'opacity-45',
    scrimClass: 'bg-gradient-to-b from-[#04081A]/82 via-[#04091E]/72 to-[#030616]/90',
    vignetteClass: 'bg-[radial-gradient(ellipse_60%_45%_at_50%_50%,rgba(6,14,38,0.22)_0%,rgba(3,6,22,0.75)_100%)]',
    glassBar: 'bg-[#050C20]/82 backdrop-blur-md',
    tileInner: 'bg-[#071024]/86 backdrop-blur-md',
    tileArtOpacity: 'opacity-32 group-hover:opacity-48',
    tileTintOpacity: 'opacity-95',
  },
  medium: {
    label: 'متوسط',
    imgClass: 'opacity-85',
    scrimClass: 'bg-gradient-to-b from-[#04081A]/52 via-[#04091E]/28 to-[#030616]/58',
    vignetteClass: 'bg-[radial-gradient(ellipse_68%_54%_at_50%_48%,rgba(6,14,38,0.08)_0%,rgba(3,6,22,0.48)_100%)]',
    glassBar: 'bg-[#050C20]/52 backdrop-blur-md',
    tileInner: 'bg-[#071024]/46 backdrop-blur-md',
    tileArtOpacity: 'opacity-18 group-hover:opacity-34',
    tileTintOpacity: 'opacity-65',
  },
  high: {
    label: 'واضح جداً',
    imgClass: 'opacity-100',
    scrimClass: 'bg-gradient-to-b from-[#04081A]/32 via-[#04091E]/10 to-[#030616]/38',
    vignetteClass: 'bg-[radial-gradient(ellipse_74%_60%_at_50%_48%,rgba(6,14,38,0.02)_0%,rgba(3,6,22,0.26)_100%)]',
    glassBar: 'bg-[#050C20]/36 backdrop-blur-sm',
    tileInner: 'bg-[#060E22]/28 backdrop-blur-sm',
    tileArtOpacity: 'opacity-10 group-hover:opacity-26',
    tileTintOpacity: 'opacity-40',
  },
};

const BG_CLARITY_ORDER: HomeBgClarity[] = ['low', 'medium', 'high'];

const GOLD_ORBIT_PALETTE = {
  '--orbit-c1': 'rgba(217, 155, 38, 0.42)',
  '--orbit-c2': '#f5c563',
  '--orbit-c3': '#fff3bf',
  '--orbit-c4': '#e0a426',
  '--orbit-glow': 'rgba(245, 197, 99, 0.36)',
} as React.CSSProperties;

const CATEGORY_ORBIT_PALETTES: Record<string, React.CSSProperties> = {
  live: {
    '--orbit-c1': 'rgba(220, 38, 38, 0.45)',
    '--orbit-c2': '#ef4444',
    '--orbit-c3': '#fecaca',
    '--orbit-c4': '#b91c1c',
    '--orbit-glow': 'rgba(239, 68, 68, 0.42)',
  } as React.CSSProperties,
  vod: GOLD_ORBIT_PALETTE,
  series: {
    '--orbit-c1': 'rgba(6, 182, 212, 0.45)',
    '--orbit-c2': '#22d3ee',
    '--orbit-c3': '#cffafe',
    '--orbit-c4': '#0284c7',
    '--orbit-glow': 'rgba(34, 211, 238, 0.4)',
  } as React.CSSProperties,
  anime: {
    '--orbit-c1': 'rgba(168, 85, 247, 0.45)',
    '--orbit-c2': '#a855f7',
    '--orbit-c3': '#f3e8ff',
    '--orbit-c4': '#7c3aed',
    '--orbit-glow': 'rgba(168, 85, 247, 0.42)',
  } as React.CSSProperties,
  matches: {
    '--orbit-c1': 'rgba(16, 185, 129, 0.45)',
    '--orbit-c2': '#10b981',
    '--orbit-c3': '#d1fae5',
    '--orbit-c4': '#059669',
    '--orbit-glow': 'rgba(16, 185, 129, 0.4)',
  } as React.CSSProperties,
  radio: {
    '--orbit-c1': 'rgba(236, 72, 153, 0.45)',
    '--orbit-c2': '#ec4899',
    '--orbit-c3': '#fce7f3',
    '--orbit-c4': '#8b5cf6',
    '--orbit-glow': 'rgba(236, 72, 153, 0.4)',
  } as React.CSSProperties,
  localVideo: {
    '--orbit-c1': 'rgba(56, 189, 248, 0.42)',
    '--orbit-c2': '#38bdf8',
    '--orbit-c3': '#e0f2fe',
    '--orbit-c4': '#2563eb',
    '--orbit-glow': 'rgba(56, 189, 248, 0.36)',
  } as React.CSSProperties,
  localAudio: {
    '--orbit-c1': 'rgba(129, 140, 248, 0.42)',
    '--orbit-c2': '#818cf8',
    '--orbit-c3': '#e0e7ff',
    '--orbit-c4': '#6366f1',
    '--orbit-glow': 'rgba(129, 140, 248, 0.36)',
  } as React.CSSProperties,
  settings: {
    '--orbit-c1': 'rgba(245, 197, 99, 0.4)',
    '--orbit-c2': '#f5c563',
    '--orbit-c3': '#fef3c7',
    '--orbit-c4': '#94a3b8',
    '--orbit-glow': 'rgba(245, 197, 99, 0.34)',
  } as React.CSSProperties,
};

function handleTilePointerMove(e: React.PointerEvent<HTMLButtonElement>) {
  if (e.pointerType !== 'mouse') return;
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const px = (e.clientX - rect.left) / rect.width - 0.5;
  const py = (e.clientY - rect.top) / rect.height - 0.5;
  el.style.setProperty('--tilt-x', `${(-py * 7).toFixed(2)}deg`);
  el.style.setProperty('--tilt-y', `${(px * 7).toFixed(2)}deg`);
}

function handleTilePointerLeave(e: React.PointerEvent<HTMLButtonElement>) {
  const el = e.currentTarget;
  el.style.setProperty('--tilt-x', '0deg');
  el.style.setProperty('--tilt-y', '0deg');
}

function RadioEqualizer({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={`eq-bar ${active ? 'bg-[#F472B6] shadow-[0_0_6px_#F472B6]' : 'bg-slate-400/70'}`}
          style={{
            height: `${active ? 12 : 6}px`,
            animationDelay: `${i * 0.16}s`,
            animationPlayState: active ? 'running' : 'paused',
          }}
        />
      ))}
    </span>
  );
}

export function HomeView({
  catalog,
  servers,
  activeServer,
  bgClarity,
  onChangeBgClarity,
  tileBorderStyle,
  showScoreTicker,
  history,
  positions,
  activeRadio,
  radioPlaying,
  loading,
  error,
  onOpenKind,
  onOpenDetails,
  onPlayMovie,
  onResumeHistory,
  onOpenMatches,
  onOpenSettings,
  onOpenAddAccount,
  onOpenRadio,
  onOpenSearch,
  onSelectServer,
  onPickLocalVideo,
  onPickLocalAudio,
  onRefresh,
}: HomeViewProps) {
  const clarity = BG_CLARITY_PRESETS[bgClarity] || BG_CLARITY_PRESETS.medium;
  const cycleBgClarity = () => {
    const idx = BG_CLARITY_ORDER.indexOf(bgClarity);
    const next = BG_CLARITY_ORDER[(idx + 1) % BG_CLARITY_ORDER.length];
    onChangeBgClarity(next);
  };
  const [now, setNow] = useState(() => new Date());
  const [heroIdx, setHeroIdx] = useState(0);
  const [artTick, setArtTick] = useState(0);
  const [heroMeta, setHeroMeta] = useState<Record<string, Partial<MediaItem>>>({});
  const [selectedTile, setSelectedTile] = useState<string>('live');
  const [matchStats, setMatchStats] = useState<{ live: number; total: number } | null>(null);
  const [liveMatches, setLiveMatches] = useState<MatchItem[]>([]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Rotate category poster artwork inside Movies, Series, Anime tiles every 6.5s
  useEffect(() => {
    const t = setInterval(() => setArtTick((n) => n + 1), 6500);
    return () => clearInterval(t);
  }, []);

  // Silently fetch today's live match count & ticker list
  useEffect(() => {
    let active = true;
    const loadMatchesCount = () => {
      fetchLiveMatches(formatDateParam(0))
        .then((list) => {
          if (!active) return;
          const liveList = list.filter((m) => m.live);
          setMatchStats({ live: liveList.length, total: list.length });
          setLiveMatches(liveList.slice(0, 12));
        })
        .catch(() => {});
    };
    loadMatchesCount();
    const t = setInterval(loadMatchesCount, 90000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  // Build rotating hero pool from active server catalog (mixing movies, series, anime & cartoon)
  const heroPool = useMemo(() => {
    const vod = catalog.filter((i) => i.kind === 'vod');
    const series = catalog.filter((i) => i.kind === 'series');
    const anime = catalog.filter((i) => i.kind === 'anime');
    const interleaved: MediaItem[] = [];
    const maxLen = Math.max(vod.length, series.length, anime.length, 0);
    const capped = Math.min(maxLen, 12);
    for (let i = 0; i < capped; i++) {
      if (vod[i]) interleaved.push(vod[i]);
      if (series[i]) interleaved.push(series[i]);
      if (anime[i]) interleaved.push(anime[i]);
    }
    return interleaved.slice(0, 24);
  }, [catalog]);

  useEffect(() => {
    setHeroIdx(0);
  }, [activeServer.id, heroPool.length]);

  // Auto-rotate hero banner every 15 seconds (resets cleanly whenever user clicks arrow/dot)
  useEffect(() => {
    if (heroPool.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroPool.length);
    }, 15000);
    return () => clearInterval(timer);
  }, [heroPool.length, heroIdx]);

  const handlePrevHero = () => {
    if (heroPool.length <= 1) return;
    setHeroIdx((prev) => (prev - 1 + heroPool.length) % heroPool.length);
  };

  const handleNextHero = () => {
    if (heroPool.length <= 1) return;
    setHeroIdx((prev) => (prev + 1) % heroPool.length);
  };

  const currentHero = heroPool[heroIdx] || null;
  const enrichedHero: MediaItem | null = currentHero
    ? { ...currentHero, ...(heroMeta[currentHero.id] || {}) }
    : null;

  // Lazily fetch plot/genre/year for Xtream featured item if missing
  useEffect(() => {
    if (!currentHero || activeServer.mode !== 'xt' || currentHero.isDemo) return;
    if (heroMeta[currentHero.id]) return;
    if (currentHero.plot && currentHero.genre && currentHero.year) return;

    let active = true;
    if (currentHero.kind === 'vod' && currentHero.streamId) {
      fetchXtreamVodInfo(activeServer, currentHero)
        .then((info) => {
          if (active) setHeroMeta((prev) => ({ ...prev, [currentHero.id]: info }));
        })
        .catch(() => {});
    } else if ((currentHero.kind === 'series' || currentHero.kind === 'anime') && currentHero.seriesId) {
      fetchXtreamSeriesEpisodes(activeServer, currentHero)
        .then((res) => {
          if (active) setHeroMeta((prev) => ({ ...prev, [currentHero.id]: res.info }));
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [currentHero, activeServer, heroMeta]);

  const gregorianDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      return now.toLocaleDateString('ar-EG');
    }
  }, [now]);

  const hijriDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      return '';
    }
  }, [now]);

  const handleHeroWatch = () => {
    if (!enrichedHero) return;
    if (enrichedHero.kind === 'vod' && enrichedHero.url) {
      onPlayMovie(enrichedHero, 0);
    } else {
      onOpenDetails(enrichedHero);
    }
  };

  const heroMetaLine = enrichedHero
    ? [
        kindArabicLabel(enrichedHero.kind),
        enrichedHero.year,
        enrichedHero.genre || enrichedHero.group,
      ]
        .filter(Boolean)
        .join(' • ')
    : '';

  const counts = useMemo(() => {
    const out = { live: 0, vod: 0, series: 0, anime: 0 };
    for (const item of catalog) out[item.kind] += 1;
    return out;
  }, [catalog]);

  const lastLiveChannel = useMemo(
    () => history.find((h) => h.kind === 'live')?.name || null,
    [history]
  );

  const rotatingPosters = useMemo(() => {
    const pick = (kind: MediaKind) =>
      catalog
        .filter((i) => i.kind === kind && i.image && !i.image.startsWith('data:'))
        .slice(0, 12)
        .map((i) => i.image as string);
    return {
      vod: pick('vod'),
      series: pick('series'),
      anime: pick('anime'),
    };
  }, [catalog]);

  const vodArt = rotatingPosters.vod.length
    ? rotatingPosters.vod[artTick % rotatingPosters.vod.length]
    : CATEGORY_ART.movies;
  const seriesArt = rotatingPosters.series.length
    ? rotatingPosters.series[(artTick + 2) % rotatingPosters.series.length]
    : CATEGORY_ART.series;
  const animeArt = rotatingPosters.anime.length
    ? rotatingPosters.anime[(artTick + 4) % rotatingPosters.anime.length]
    : CATEGORY_ART.anime;

  const getOrbitStyle = (id: string) =>
    tileBorderStyle === 'gold'
      ? GOLD_ORBIT_PALETTE
      : CATEGORY_ORBIT_PALETTES[id] || GOLD_ORBIT_PALETTE;

  const primaryTiles = [
    {
      id: 'live',
      label: 'البث المباشر',
      sublabel: lastLiveChannel
        ? `آخر قناة: ${lastLiveChannel}`
        : counts.live
          ? `${counts.live} قناة مباشرة`
          : 'قنوات ودليل برامج',
      badge: 'LIVE',
      livePulse: true,
      badgeClass: 'bg-[#DC2626] text-white shadow-[0_0_12px_rgba(220,38,38,0.7)]',
      iconBg: 'from-[#EF4444]/35 via-[#DC2626]/22 to-[#7F1D1D]/32 border-[#F87171]/50',
      iconColor: 'text-[#FCA5A5]',
      art: CATEGORY_ART.live,
      tint: 'from-[#071124]/92 via-[#1A0D1C]/62 to-[#071124]/38',
      Icon: Tv,
      onClick: () => onOpenKind('live'),
    },
    {
      id: 'vod',
      label: 'الأفلام',
      sublabel: counts.vod ? `${counts.vod} فيلم` : 'سينما عربية وأجنبية',
      badge: '4K',
      livePulse: false,
      badgeClass: 'bg-[#F5C563] text-[#0B1020] shadow-[0_0_12px_rgba(245,197,99,0.6)]',
      iconBg: 'from-[#F59E0B]/32 via-[#D97706]/20 to-[#78350F]/32 border-[#FCD34D]/55',
      iconColor: 'text-[#FDE68A]',
      art: vodArt,
      tint: 'from-[#071124]/92 via-[#1B140C]/58 to-[#071124]/36',
      Icon: Film,
      onClick: () => onOpenKind('vod'),
    },
    {
      id: 'series',
      label: 'المسلسلات',
      sublabel: counts.series ? `${counts.series} مسلسل` : 'مواسم وحلقات متتالية',
      badge: 'HD',
      livePulse: false,
      badgeClass: 'bg-[#06B6D4] text-[#041824] shadow-[0_0_12px_rgba(6,182,212,0.6)]',
      iconBg: 'from-[#06B6D4]/32 via-[#0284C7]/20 to-[#1E3A8A]/32 border-[#67E8F9]/55',
      iconColor: 'text-[#A5F3FC]',
      art: seriesArt,
      tint: 'from-[#071124]/92 via-[#0A1E34]/60 to-[#071124]/36',
      Icon: Clapperboard,
      onClick: () => onOpenKind('series'),
    },
    {
      id: 'anime',
      label: 'الأنمي والكرتون',
      sublabel: counts.anime ? `${counts.anime} عمل` : 'مترجم ومدبلج',
      badge: 'ANIME',
      livePulse: false,
      badgeClass: 'bg-[#A855F7] text-white shadow-[0_0_12px_rgba(168,85,247,0.65)]',
      iconBg: 'from-[#A855F7]/32 via-[#7C3AED]/20 to-[#4C1D95]/32 border-[#D8B4FE]/55',
      iconColor: 'text-[#E9D5FF]',
      art: animeArt,
      tint: 'from-[#071124]/92 via-[#1C0F36]/58 to-[#071124]/36',
      Icon: Sparkles,
      onClick: () => onOpenKind('anime'),
    },
  ];

  const utilityTiles = [
    {
      id: 'localVideo',
      label: 'أفلام جهازي',
      iconBg: 'from-[#38BDF8]/25 via-[#2563EB]/20 to-[#1E3A8A]/30 border-[#7DD3FC]/45',
      iconColor: 'text-[#BAE6FD]',
      tint: 'from-[#071124]/88 via-[#0C1D3A]/72 to-[#071124]/60',
      Icon: FilePlay,
      onClick: onPickLocalVideo,
    },
    {
      id: 'localAudio',
      label: 'أغاني جهازي',
      iconBg: 'from-[#818CF8]/28 via-[#6366F1]/20 to-[#312E81]/30 border-[#A5B4FC]/45',
      iconColor: 'text-[#C7D2FE]',
      tint: 'from-[#071124]/88 via-[#131942]/72 to-[#071124]/60',
      Icon: Headphones,
      onClick: onPickLocalAudio,
    },
    {
      id: 'settings',
      label: 'الإعدادات',
      iconBg: 'from-[#F5C563]/22 via-[#94A3B8]/18 to-[#1E293B]/35 border-[#F5C563]/40',
      iconColor: 'text-[#F5C563]',
      tint: 'from-[#071124]/88 via-[#141A2E]/72 to-[#071124]/60',
      Icon: Settings,
      onClick: onOpenSettings,
    },
  ];

  const matchesSublabel =
    matchStats && matchStats.live > 0
      ? `${matchStats.live} مباراة جارية الآن`
      : matchStats && matchStats.total > 0
        ? `${matchStats.total} مباراة اليوم`
        : 'نتائج وأحداث مباشرة';

  const radioSublabel = activeRadio
    ? activeRadio.name
    : 'قرآن ونجوم وإذاعات عربية';

  return (
    <div dir="rtl" className="relative min-h-dvh w-full bg-[#04091B] text-white flex flex-col justify-between overflow-x-hidden">
      {/* User-provided Adam Entertainment Universe background */}
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none">
        <img
          src="/assets/aistudio/Adam_Entertainment_Universe_7e0bba43.png"
          alt=""
          className={`w-full h-full object-cover object-center transition-opacity duration-300 ${clarity.imgClass}`}
        />
        <div className={`absolute inset-0 transition-all duration-300 ${clarity.scrimClass}`} />
        <div className={`absolute inset-0 transition-all duration-300 ${clarity.vignetteClass}`} />
      </div>

      <div
        className="relative z-10 flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-7 py-3 flex flex-col gap-3"
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        }}
      >
        {/* TOP HEADER BAR */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Right: Adam / آدم IPTV 4K royal gold crown badge */}
          <AdamCrownLogo />

          {/* Center: Search bar + Gregorian & Hijri date pill */}
          <div className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 min-w-0 lg:min-w-[260px] max-w-[660px] flex items-center gap-2 mx-auto">
            <button
              type="button"
              onClick={onOpenSearch}
              className={`flex-1 min-w-0 h-11 px-3.5 sm:px-4 rounded-xl border border-white/25 hover:border-[#F5C563]/75 flex items-center justify-between gap-2 text-sm text-slate-100/90 transition-colors cursor-pointer ${clarity.glassBar}`}
            >
              <span className="truncate">بحث...</span>
              <Search size={18} className="text-slate-100 shrink-0" />
            </button>

            <div className={`h-11 px-2.5 sm:px-3.5 rounded-xl border border-[#F5C563]/35 flex items-center gap-2 shrink-0 ${clarity.glassBar}`}>
              <div className="text-right leading-tight">
                <p className="text-[11px] sm:text-xs font-bold text-white whitespace-nowrap">{gregorianDate}</p>
                {hijriDate && (
                  <p className="hidden sm:block text-[10px] text-[#F5C563]/95 whitespace-nowrap">{hijriDate}</p>
                )}
              </div>
              <div className="w-7 h-7 rounded-lg bg-[#F5C563]/20 border border-[#F5C563]/40 flex items-center justify-center text-[#F5C563] shrink-0">
                <Calendar size={14} />
              </div>
            </div>
          </div>

          {/* Left: PWA Install, BG Clarity Toggle, 4K ULTRA HD, HDR, Refresh, Wi-Fi, Bell */}
          <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={cycleBgClarity}
              title="تغيير وضوح الخلفية"
              aria-label={`وضوح الخلفية: ${clarity.label}`}
              className={`h-9 px-2.5 rounded-xl border border-white/22 hover:border-[#F5C563] text-[11px] font-bold text-slate-100 hover:text-[#F5C563] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${clarity.glassBar}`}
            >
              <ImageIcon size={14} className="text-[#F5C563]" />
              <span className="hidden md:inline">{clarity.label}</span>
            </button>
            <div className="hidden sm:flex flex-col items-center justify-center px-2.5 py-1 rounded-lg border-2 border-[#F5C563]/80 bg-[#090F22]/70 backdrop-blur-sm leading-none">
              <span className="text-xs font-extrabold text-[#F5C563]">4K</span>
              <span className="text-[7px] font-bold tracking-wider text-[#F5C563]/90">ULTRA HD</span>
            </div>
            <div className="hidden sm:flex flex-col items-center justify-center px-2.5 py-1 rounded-lg border-2 border-[#F5C563]/80 bg-[#090F22]/70 backdrop-blur-sm leading-none">
              <span className="text-[11px] font-extrabold text-[#F5C563]">HDR</span>
              <span className="text-[7px] font-bold text-[#F5C563]/80">10+</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="تحديث القوائم"
              className={`p-2 rounded-xl border border-white/20 hover:border-[#F5C563] text-slate-100 cursor-pointer disabled:opacity-50 ${clarity.glassBar}`}
              title="تحديث القوائم"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-[#F5C563]' : ''} />
            </button>
            <span className="text-slate-100 p-1.5 drop-shadow" aria-hidden="true">
              <Wifi size={18} />
            </span>
            <button
              type="button"
              onClick={onOpenMatches}
              aria-label="تنبيهات المباريات"
              className="p-1.5 text-[#F5C563] hover:text-white transition-colors cursor-pointer drop-shadow"
            >
              <Bell size={18} className="fill-[#F5C563]" />
            </button>
          </div>
        </header>

        {/* SUB-NAV BAR + Active Account Status Pill */}
        <div className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-3.5 py-1.5 rounded-xl border border-white/20 ${clarity.glassBar}`}>
          <nav aria-label="أقسام الرئيسية" className="flex items-center gap-3.5 sm:gap-6 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
            <span className="text-[#F5C563] border-b-2 border-[#F5C563] pb-0.5 whitespace-nowrap">
              الرئيسية
            </span>
            <button
              type="button"
              onClick={() => onOpenKind('live')}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              البث المباشر
            </button>
            <button
              type="button"
              onClick={() => onOpenKind('vod')}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              الأفلام
            </button>
            <button
              type="button"
              onClick={() => onOpenKind('series')}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              المسلسلات
            </button>
            <button
              type="button"
              onClick={() => onOpenKind('anime')}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              الأنمي والكرتون
            </button>
            <button
              type="button"
              onClick={() => onOpenKind('vod', true)}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              المفضلة
            </button>
            <button
              type="button"
              onClick={onOpenRadio}
              className="text-slate-200/90 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              الراديو
            </button>
          </nav>

          <button
            type="button"
            onClick={onOpenAddAccount}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0C1834]/90 border border-[#F5C563]/30 text-[11px] sm:text-xs text-slate-200 hover:border-[#F5C563] whitespace-nowrap cursor-pointer"
          >
            <span className="text-slate-300">الحساب الشغال</span>
            <span className="font-bold text-[#34D399]">({activeServer.label})</span>
            <span className="h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
            {activeServer.expiry && (() => {
              const exp = getServerExpiryStatus(activeServer.expiry);
              return (
                <span
                  className={`font-tabular font-semibold ${
                    exp.status === 'expired'
                      ? 'text-red-400'
                      : exp.status === 'soon'
                        ? 'text-amber-300'
                        : 'text-slate-300/85'
                  }`}
                >
                  {exp.label || `ينتهي ${activeServer.expiry}`}
                </span>
              );
            })()}
          </button>
        </div>

        {/* Optional Live Match Score Ticker */}
        {showScoreTicker && liveMatches.length > 0 && (
          <button
            type="button"
            onClick={onOpenMatches}
            className={`score-ticker-wrap w-full px-3 py-1.5 rounded-xl border border-[#10B981]/35 flex items-center gap-3 overflow-hidden cursor-pointer hover:border-[#10B981]/70 transition-colors ${clarity.glassBar}`}
            title="عرض جميع المباريات المباشرة"
          >
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#10B981]/20 border border-[#10B981]/45 text-[10px] font-extrabold text-[#6EE7B7] shrink-0">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#34D399] opacity-80" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10B981]" />
              </span>
              مباشر الآن
            </span>
            <div className="flex-1 overflow-hidden">
              <div className="score-ticker-track text-xs font-bold text-white">
                {[...liveMatches, ...liveMatches].map((m, idx) => (
                  <span key={`${m.id}-${idx}`} className="inline-flex items-center gap-2">
                    <span className="text-slate-200">{m.home}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/50 border border-[#F5C563]/35 text-[#F5C563] font-tabular text-[11px]">
                      {m.homeScore} - {m.awayScore}
                    </span>
                    <span className="text-slate-200">{m.away}</span>
                    <span className="text-[10px] text-[#34D399] font-tabular">{m.clock}</span>
                    <span aria-hidden="true" className="text-white/25 mx-1">•</span>
                  </span>
                ))}
              </div>
            </div>
          </button>
        )}

        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-red-950/75 backdrop-blur-md border border-red-400/45 text-xs sm:text-sm text-red-100 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1 rounded-lg bg-red-500/25 hover:bg-red-500/40 text-xs font-semibold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* MAIN SPLIT CONTENT: Right Bento Grid (3D Tilt + Live Status + Colored Orbit) | Left 15s Rotating Hero Banner */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Right side in RTL = first in DOM: Bento Grid */}
          <section
            aria-label="الاختصارات الرئيسية"
            className="lg:col-span-6 flex flex-col gap-2.5 sm:gap-3"
          >
            {/* Row 1 & 2: 2x2 Featured Hero Tiles (Live, Movies, Series, Anime & Cartoon) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 flex-1">
              {primaryTiles.map((tile) => {
                const Icon = tile.Icon;
                const isSelected = selectedTile === tile.id;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    data-active={isSelected ? 'true' : 'false'}
                    style={getOrbitStyle(tile.id)}
                    onPointerMove={handleTilePointerMove}
                    onPointerLeave={handleTilePointerLeave}
                    onMouseEnter={() => setSelectedTile(tile.id)}
                    onFocus={() => setSelectedTile(tile.id)}
                    onClick={tile.onClick}
                    className="gold-orbit-tile group text-right cursor-pointer min-h-[126px] sm:min-h-[146px] focus-visible:outline-none"
                  >
                    <div
                      className={`gold-orbit-tile-inner relative overflow-hidden p-3.5 sm:p-4 flex flex-col justify-between transition-all duration-300 ${clarity.tileInner}`}
                    >
                      {/* Rotating server poster or fallback category artwork */}
                      {tile.art && (
                        <img
                          key={tile.art}
                          src={tile.art}
                          alt=""
                          aria-hidden="true"
                          className={`absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-all duration-700 ${clarity.tileArtOpacity}`}
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className={`absolute inset-0 bg-gradient-to-t transition-opacity duration-300 ${tile.tint} ${clarity.tileTintOpacity}`}
                      />
                      <span aria-hidden="true" className="orbit-tile-shimmer" />

                      {/* Top row: Icon + Badge */}
                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div
                          className={`w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-gradient-to-br ${tile.iconBg} border flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-200`}
                        >
                          <Icon size={25} className={tile.iconColor} strokeWidth={1.9} />
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-extrabold tracking-wide ${tile.badgeClass}`}
                        >
                          {tile.livePulse && (
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                            </span>
                          )}
                          {tile.badge}
                        </span>
                      </div>

                      {/* Bottom row: Title + live status sublabel */}
                      <div className="relative z-10 mt-3 leading-tight">
                        <span className="block font-display text-base sm:text-lg lg:text-xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)]">
                          {tile.label}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-100/90 drop-shadow-[0_1px_5px_rgba(0,0,0,0.92)] truncate">
                          {tile.livePulse && lastLiveChannel && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] shadow-[0_0_6px_#EF4444] shrink-0" />
                          )}
                          <span className="truncate">{tile.sublabel}</span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Row 3: 2-Column Live Sports & Radio Tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {/* Matches Tile */}
              <button
                type="button"
                data-active={selectedTile === 'matches' ? 'true' : 'false'}
                style={getOrbitStyle('matches')}
                onPointerMove={handleTilePointerMove}
                onPointerLeave={handleTilePointerLeave}
                onMouseEnter={() => setSelectedTile('matches')}
                onFocus={() => setSelectedTile('matches')}
                onClick={onOpenMatches}
                className="gold-orbit-tile group text-right cursor-pointer min-h-[82px] sm:min-h-[90px] focus-visible:outline-none"
              >
                <div
                  className={`gold-orbit-tile-inner relative overflow-hidden px-2.5 sm:px-3.5 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3 transition-all duration-300 ${clarity.tileInner}`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 bg-gradient-to-l from-[#071124]/88 via-[#07261E]/68 to-[#0A1730]/52 ${clarity.tileTintOpacity}`}
                  />
                  <span aria-hidden="true" className="orbit-tile-shimmer" />

                  <div className="relative z-10 w-11 h-11 rounded-2xl bg-gradient-to-br from-[#10B981]/32 via-[#059669]/22 to-[#064E3B]/32 border border-[#6EE7B7]/55 flex items-center justify-center shrink-0 shadow-lg group-hover:scale-110 transition-transform duration-200">
                    <Trophy size={22} className="text-[#A7F3D0]" strokeWidth={1.9} />
                  </div>

                  <div className="relative z-10 min-w-0 flex-1 leading-tight">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-sm sm:text-base font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)] truncate">
                        مباريات اليوم
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#10B981] text-[#03130E] text-[9px] font-extrabold shadow-[0_0_10px_rgba(16,185,129,0.55)] shrink-0">
                        {matchStats && matchStats.live > 0 ? matchStats.live : 'SPORTS'}
                      </span>
                    </div>
                    <span className="mt-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-emerald-100/90 drop-shadow truncate">
                      {matchStats && matchStats.live > 0 && (
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#34D399] opacity-85" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10B981]" />
                        </span>
                      )}
                      <span className="truncate">{matchesSublabel}</span>
                    </span>
                  </div>
                </div>
              </button>

              {/* Radio Tile */}
              <button
                type="button"
                data-active={selectedTile === 'radio' ? 'true' : 'false'}
                style={getOrbitStyle('radio')}
                onPointerMove={handleTilePointerMove}
                onPointerLeave={handleTilePointerLeave}
                onMouseEnter={() => setSelectedTile('radio')}
                onFocus={() => setSelectedTile('radio')}
                onClick={onOpenRadio}
                className="gold-orbit-tile group text-right cursor-pointer min-h-[82px] sm:min-h-[90px] focus-visible:outline-none"
              >
                <div
                  className={`gold-orbit-tile-inner relative overflow-hidden px-2.5 sm:px-3.5 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3 transition-all duration-300 ${clarity.tileInner}`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 bg-gradient-to-l from-[#071124]/88 via-[#210D2B]/68 to-[#0A1730]/52 ${clarity.tileTintOpacity}`}
                  />
                  <span aria-hidden="true" className="orbit-tile-shimmer" />

                  <div className="relative z-10 w-11 h-11 rounded-2xl bg-gradient-to-br from-[#EC4899]/32 via-[#A855F7]/22 to-[#581C87]/32 border border-[#F9A8D4]/55 flex items-center justify-center shrink-0 shadow-lg group-hover:scale-110 transition-transform duration-200">
                    <Radio size={22} className="text-[#FBCFE8]" strokeWidth={1.9} />
                  </div>

                  <div className="relative z-10 min-w-0 flex-1 leading-tight">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-sm sm:text-base font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)] truncate">
                        الراديو
                      </span>
                      {activeRadio ? (
                        <RadioEqualizer active={radioPlaying} />
                      ) : (
                        <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-gradient-to-l from-[#EC4899] to-[#8B5CF6] text-white text-[9px] font-extrabold shrink-0">
                          FM
                        </span>
                      )}
                    </div>
                    <span className="mt-1 block text-[10px] sm:text-[11px] font-medium text-pink-100/90 drop-shadow truncate">
                      {radioSublabel}
                    </span>
                  </div>
                </div>
              </button>
            </div>

            {/* Row 4: Compact 3-Column Utility Dock */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {utilityTiles.map((tile) => {
                const Icon = tile.Icon;
                const isSelected = selectedTile === tile.id;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    data-active={isSelected ? 'true' : 'false'}
                    style={getOrbitStyle(tile.id)}
                    onPointerMove={handleTilePointerMove}
                    onPointerLeave={handleTilePointerLeave}
                    onMouseEnter={() => setSelectedTile(tile.id)}
                    onFocus={() => setSelectedTile(tile.id)}
                    onClick={tile.onClick}
                    className="gold-orbit-tile group cursor-pointer min-h-[58px] sm:min-h-[64px] focus-visible:outline-none"
                  >
                    <div
                      className={`gold-orbit-tile-inner relative overflow-hidden px-1.5 sm:px-2.5 py-2 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all duration-300 ${clarity.tileInner}`}
                    >
                      <div
                        aria-hidden="true"
                        className={`absolute inset-0 bg-gradient-to-t ${tile.tint} ${clarity.tileTintOpacity}`}
                      />
                      <span aria-hidden="true" className="orbit-tile-shimmer" />
                      <div
                        className={`relative z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br ${tile.iconBg} border flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-200`}
                      >
                        <Icon size={17} className={tile.iconColor} strokeWidth={2} />
                      </div>
                      <span className="relative z-10 font-display text-[10px] sm:text-xs font-bold text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] text-center truncate max-w-full">
                        {tile.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Left side in RTL = second in DOM: Auto-Rotating 15s Featured Hero Banner with sleek arrows */}
          <section
            aria-label="العرض المميز من السيرفر"
            className="lg:col-span-6 relative rounded-2xl overflow-hidden border-2 border-[#F5C563]/65 shadow-[0_0_34px_rgba(245,197,99,0.2),inset_0_0_24px_rgba(56,189,248,0.12)] bg-[#060C20]/90 min-h-[250px] sm:min-h-[300px] lg:min-h-[420px] flex flex-col justify-end group"
          >
            {enrichedHero ? (
              <>
                <div className="absolute inset-0">
                  <MediaPoster
                    src={enrichedHero.image}
                    alt={enrichedHero.name}
                    kind={enrichedHero.kind}
                    tone={enrichedHero.fallbackTone}
                    className="object-cover object-top transition-all duration-700"
                    iconSize={58}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#040716]/95 via-[#040716]/48 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-l from-[#040716]/80 via-transparent to-[#040716]/35" />
                </div>

                {/* Top slide indicators + type badge */}
                {heroPool.length > 1 && (
                  <div className="absolute top-3.5 left-4 right-4 z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-hidden max-w-[70%]">
                      {heroPool.slice(0, 8).map((item, i) => {
                        const active = i === heroIdx % Math.min(heroPool.length, 8);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setHeroIdx(i)}
                            aria-label={`عرض ${item.name}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              active
                                ? 'w-8 bg-gradient-to-r from-[#F5C563] via-[#FFF3BF] to-[#F59E0B] shadow-[0_0_8px_rgba(245,197,99,0.75)]'
                                : 'w-2 bg-white/35 hover:bg-white/70'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md bg-black/60 backdrop-blur-sm border border-[#F5C563]/45 text-[10px] font-bold text-[#F5C563] whitespace-nowrap">
                      {kindArabicLabel(enrichedHero.kind)} مميز • {heroIdx + 1}/{heroPool.length}
                    </span>
                  </div>
                )}

                {/* Sleek modern Left & Right banner navigation arrows */}
                {heroPool.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrevHero}
                      aria-label="العرض السابق"
                      title="الرجوع للعرض السابق"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#060D22]/65 hover:bg-[#0D1A3B]/90 backdrop-blur-md border border-white/25 hover:border-[#F5C563] text-white hover:text-[#F5C563] flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.5)] hover:shadow-[0_0_18px_rgba(245,197,99,0.45)] transition-all duration-200 hover:scale-110 cursor-pointer"
                    >
                      <ChevronRight size={22} strokeWidth={2.4} />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextHero}
                      aria-label="العرض التالي"
                      title="الانتقال للعرض التالي"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#060D22]/65 hover:bg-[#0D1A3B]/90 backdrop-blur-md border border-white/25 hover:border-[#F5C563] text-white hover:text-[#F5C563] flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.5)] hover:shadow-[0_0_18px_rgba(245,197,99,0.45)] transition-all duration-200 hover:scale-110 cursor-pointer"
                    >
                      <ChevronLeft size={22} strokeWidth={2.4} />
                    </button>
                  </>
                )}

                <div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="max-w-lg text-right">
                    <h2
                      dir="auto"
                      className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white drop-shadow-lg leading-tight"
                    >
                      {enrichedHero.name}
                    </h2>
                    {heroMetaLine && (
                      <p className="mt-1.5 text-xs sm:text-sm font-semibold text-[#F5C563]">
                        {heroMetaLine}
                      </p>
                    )}
                    <p
                      dir="auto"
                      className="mt-2 text-xs sm:text-sm text-slate-200/92 leading-relaxed line-clamp-3"
                    >
                      {enrichedHero.plot ||
                        `استمتع بمشاهدة ${enrichedHero.name} بجودة عالية داخل باقة ${enrichedHero.group}.`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleHeroWatch}
                    className="shrink-0 px-7 py-3 rounded-xl bg-gradient-to-l from-[#F5C563] via-[#E8B13D] to-[#D97706] hover:brightness-110 text-[#090F22] font-display font-extrabold text-sm sm:text-base shadow-[0_0_24px_rgba(245,197,99,0.45)] cursor-pointer transition-transform hover:scale-[1.04]"
                  >
                    شاهد الآن
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                <p className="font-display text-xl font-bold text-white">آدم Adam IPTV 4K</p>
                <p className="text-sm text-slate-300/80">
                  {loading
                    ? 'جارٍ تحميل محتوى السيرفر...'
                    : 'أضف سيرفر Xtream أو M3U لعرض أحدث الأفلام والمسلسلات والأنمي والكرتون هنا.'}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Smart Continue Watching Strip (shown when user has watch history) */}
        {history.length > 0 && (
          <section
            aria-label="أكمل المشاهدة"
            className={`rounded-2xl px-3 py-2.5 border border-white/18 ${clarity.glassBar}`}
          >
            <div className="flex items-center justify-between gap-2 mb-2 px-1">
              <h2 className="font-display text-xs sm:text-sm font-extrabold text-[#F5C563]">
                أكمل المشاهدة
              </h2>
              <span className="text-[10px] text-slate-300/80 font-tabular">
                {Math.min(history.length, 6)} أعمال أخيرة
              </span>
            </div>
            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
              {history.slice(0, 6).map((entry) => {
                const pos = entry.kind === 'live' ? 0 : positions[entry.url] ?? entry.posSec;
                const pct =
                  entry.kind !== 'live' && entry.durSec > 0 && pos > 0
                    ? Math.min(100, Math.round((pos / entry.durSec) * 100))
                    : 0;
                return (
                  <button
                    key={entry.url}
                    type="button"
                    onClick={() => onResumeHistory(entry)}
                    className="group shrink-0 w-[210px] sm:w-[235px] p-2 rounded-xl bg-[#071127]/72 hover:bg-[#0D1E42]/90 border border-white/12 hover:border-[#F5C563]/65 flex items-center gap-2.5 text-right transition-all cursor-pointer"
                  >
                    <div className="relative w-11 h-14 rounded-lg overflow-hidden bg-[#050C1C] shrink-0 border border-white/10">
                      <MediaPoster
                        src={entry.image}
                        alt={entry.name}
                        kind={entry.kind}
                        tone={entry.fallbackTone}
                        iconSize={16}
                      />
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play size={14} className="fill-[#F5C563] text-[#F5C563]" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="text-xs font-bold text-white truncate">
                        {entry.parentTitle ? `${entry.parentTitle} · ${entry.name}` : entry.name}
                      </p>
                      <p className="text-[10px] text-slate-300/80 truncate mt-0.5">
                        {entry.kind === 'live'
                          ? 'بث مباشر'
                          : pct > 0
                            ? `تمت مشاهدة ${pct}%`
                            : kindArabicLabel(entry.kind)}
                      </p>
                      {pct > 0 && (
                        <div className="mt-1.5 h-1 w-full rounded-full bg-white/12 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-l from-[#F5C563] to-[#2DD4BF] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* BOTTOM ACCOUNTS BAR */}
        <section
          aria-label="الحسابات المحفوظة"
          className={`rounded-2xl p-2.5 border border-[#F5C563]/35 shadow-[0_0_26px_rgba(245,197,99,0.1)] ${clarity.glassBar}`}
        >
          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar">
            {servers.map((srv, idx) => {
              const active = srv.id === activeServer.id;
              const palette = ACCOUNT_RING_COLORS[idx % ACCOUNT_RING_COLORS.length];
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => onSelectServer(srv.id)}
                  className={`flex-1 min-w-[205px] px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    active
                      ? `${palette.border} bg-[#101C3D]/95 shadow-[0_0_18px_rgba(16,185,129,0.22)]`
                      : 'border-white/15 bg-[#0B142B]/85 hover:border-[#F5C563]/65'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full bg-gradient-to-br ${palette.avatar} p-[2px] shrink-0`}
                    >
                      <div className="w-full h-full rounded-full bg-[#09122A] flex items-center justify-center text-white">
                        <Users size={17} />
                      </div>
                    </div>
                    <div className="text-right min-w-0">
                      <p dir="auto" className="text-xs sm:text-sm font-bold text-white truncate">
                        {srv.label}
                      </p>
                      <p className="text-[10px] text-slate-300/80 font-tabular truncate mt-0.5">
                        {active ? 'متصل' : srv.mode === 'demo' ? 'مكتبة معاينة' : 'اضغط للتفعيل'}
                        {srv.expiry ? (() => {
                          const exp = getServerExpiryStatus(srv.expiry);
                          return (
                            <span
                              className={
                                exp.status === 'expired'
                                  ? ' text-red-400 font-semibold'
                                  : exp.status === 'soon'
                                    ? ' text-amber-300 font-semibold'
                                    : ''
                              }
                            >
                              {` • ${exp.label || srv.expiry}`}
                            </span>
                          );
                        })() : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`h-3 w-3 rounded-full shrink-0 ${
                      active ? 'bg-[#10B981] shadow-[0_0_12px_#10B981]' : 'bg-slate-600'
                    }`}
                  />
                </button>
              );
            })}

            <button
              type="button"
              onClick={onOpenAddAccount}
              className="min-w-[170px] px-4 py-2.5 rounded-xl border border-dashed border-[#F5C563]/45 hover:border-[#F5C563] bg-[#0B142B]/78 hover:bg-[#141F3D] flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-100 hover:text-[#F5C563] transition-colors cursor-pointer shrink-0"
            >
              <span className="w-8 h-8 rounded-full border border-[#F5C563]/55 flex items-center justify-center text-[#F5C563]">
                <Plus size={16} />
              </span>
              <span>إضافة حساب</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
