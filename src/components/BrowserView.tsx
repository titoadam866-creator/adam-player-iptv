import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Star,
  Lock,
  Unlock,
  Maximize2,
  PictureInPicture2,
  CalendarClock,
  Play,
  Home,
  Tv,
  Trophy,
  Film,
  Clapperboard,
  Settings,
  Clock,
  Heart,
  Check,
  Sparkles,
  ExternalLink,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ActivePlayback,
  AspectMode,
  EpgProgram,
  HistoryEntry,
  MediaItem,
  MediaKind,
  ServerConfig,
  SubtitleMode,
} from '../types';
import { fetchXtreamEpg } from '../utils/iptv';
import { MediaPoster } from './MediaPoster';
import { PlayerSurface } from './PlayerSurface';
import { EpgModal } from './Modals';

interface BrowserViewProps {
  kind: MediaKind;
  initialQuery?: string;
  initialCategory?: string | null;
  items: MediaItem[];
  history: HistoryEntry[];
  activeServer: ServerConfig;
  favorites: string[];
  positions: Record<string, number>;
  lockedCategories: string[];
  playback: ActivePlayback | null;
  playerMode: 'inline' | 'fullscreen' | 'mini';
  bufferProfile: 'small' | 'medium' | 'large';
  autoNextEpisode: boolean;
  aspectMode?: AspectMode;
  preferredSubtitleMode?: SubtitleMode;
  preferredAudioLang?: string;
  onChangeAspectMode?: (mode: AspectMode) => void;
  onChangeSubtitlePref?: (mode: SubtitleMode) => void;
  onChangeAudioPref?: (lang: string) => void;
  onSwitchLiveChannel?: (dir: -1 | 1) => void;
  onChangeKind: (kind: MediaKind) => void;
  onGoHome: () => void;
  onOpenMatches: () => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onOpenSearch: () => void;
  onToggleFavorite: (id: string) => void;
  onSelectChannel: (channel: MediaItem) => void;
  onSelectVod: (item: MediaItem) => void;
  onRequestUnlock: (category: string, onSuccess: () => void) => void;
  onToggleLockCategory: (category: string) => void;
  onProgress: (url: string, posSec: number, durSec: number) => void;
  onComplete: (playback: ActivePlayback) => void;
  onNextEpisode: () => void;
  onSetPlayerMode: (mode: 'inline' | 'fullscreen' | 'mini') => void;
  onOpenExternal: (url: string, title: string) => void;
  onClosePlayer: () => void;
}

const CAT_ALL = 'الكل';
const CAT_FAV = 'المفضلة';
const CAT_RECENT = 'آخر ما تم مشاهدته';

type SortMode = 'default' | 'rating' | 'year' | 'recent' | 'popular';

interface CatPrefs {
  names: Record<string, string>;
  hidden: string[];
  order: string[];
}

function readPrefs(key: string): CatPrefs {
  const empty: CatPrefs = { names: {}, hidden: [], order: [] };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {
    return empty;
  }
}

export function BrowserView({
  kind,
  initialQuery = '',
  initialCategory = null,
  items,
  history,
  activeServer,
  favorites,
  positions,
  lockedCategories,
  playback,
  playerMode,
  bufferProfile,
  autoNextEpisode,
  aspectMode,
  preferredSubtitleMode,
  preferredAudioLang,
  onChangeAspectMode,
  onChangeSubtitlePref,
  onChangeAudioPref,
  onSwitchLiveChannel,
  onChangeKind,
  onGoHome,
  onOpenMatches,
  onOpenSettings,
  onOpenHistory,
  onOpenSearch,
  onToggleFavorite,
  onSelectChannel,
  onSelectVod,
  onRequestUnlock,
  onToggleLockCategory,
  onProgress,
  onComplete,
  onNextEpisode,
  onSetPlayerMode,
  onOpenExternal,
  onClosePlayer,
}: BrowserViewProps) {
  const [selectedCat, setSelectedCat] = useState<string>(initialCategory || CAT_ALL);
  const [catQuery, setCatQuery] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [limit, setLimit] = useState(60);
  const gridRef = useRef<HTMLDivElement>(null);

  const [unlockedTemp, setUnlockedTemp] = useState<string | null>(null);
  const [previewChannel, setPreviewChannel] = useState<MediaItem | null>(null);
  const [epgList, setEpgList] = useState<EpgProgram[]>([]);
  const [epgLoading, setEpgLoading] = useState(false);
  const [epgModalOpen, setEpgModalOpen] = useState(false);
  const [mobileCatDrawerOpen, setMobileCatDrawerOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedCat(initialCategory || CAT_ALL);
    setUnlockedTemp(null);
    setSortMode('default');
    setCatQuery('');
  }, [kind, initialCategory]);

  // Category customisation (rename / hide / reorder)
  const prefsKey = `adam:cats:${activeServer.id}:${kind}`;
  const [prefs, setPrefs] = useState<CatPrefs>(() => readPrefs(prefsKey));
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState<{ name: string; value: string } | null>(null);

  useEffect(() => {
    setPrefs(readPrefs(prefsKey));
    setRenaming(null);
  }, [prefsKey]);

  const savePrefs = (next: CatPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(prefsKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const label = (name: string) => prefs.names[name] || name;

  const kindItems = useMemo(() => {
    const byId = new Map<string, MediaItem>();
    for (const i of items) {
      if (i.kind === kind && !prefs.hidden.includes(i.group) && !byId.has(i.id)) {
        byId.set(i.id, i);
      }
    }
    return [...byId.values()];
  }, [items, kind, prefs.hidden]);

  const recentIds = useMemo(() => {
    const out = new Set<string>();
    for (const h of history) {
      if (h.kind === kind) out.add(h.seriesId || h.id);
    }
    return out;
  }, [history, kind]);

  useEffect(() => {
    setLimit(60);
    gridRef.current?.scrollTo(0, 0);
  }, [selectedCat, kind, query, sortMode]);

  useEffect(() => {
    if (kind === 'live' && kindItems.length > 0 && (!previewChannel || !kindItems.some((c) => c.id === previewChannel.id))) {
      setPreviewChannel(kindItems[0]);
    }
  }, [kind, kindItems, previewChannel]);

  useEffect(() => {
    if (kind !== 'live' || !previewChannel) {
      setEpgList([]);
      return;
    }
    if (previewChannel.epg && previewChannel.epg.length > 0) {
      setEpgList(previewChannel.epg);
      return;
    }
    if (activeServer.mode === 'xt' && previewChannel.streamId && !previewChannel.isDemo) {
      let active = true;
      setEpgLoading(true);
      fetchXtreamEpg(activeServer, previewChannel.streamId, 12)
        .then((res) => active && setEpgList(res))
        .catch(() => active && setEpgList([]))
        .finally(() => active && setEpgLoading(false));
      return () => {
        active = false;
      };
    }
    setEpgList([]);
  }, [kind, previewChannel, activeServer]);

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    let favCount = 0;
    let recCount = 0;
    for (const it of kindItems) {
      if (favorites.includes(it.id)) favCount += 1;
      if (recentIds.has(it.id)) recCount += 1;
      map.set(it.group, (map.get(it.group) || 0) + 1);
    }
    const list: { name: string; count: number; system?: boolean }[] = [
      { name: CAT_ALL, count: kindItems.length, system: true },
      { name: CAT_FAV, count: favCount, system: true },
      { name: CAT_RECENT, count: recCount, system: true },
    ];
    const rank = (n: string) => {
      const i = prefs.order.indexOf(n);
      return i < 0 ? prefs.order.length : i;
    };
    const cq = catQuery.trim().toLowerCase();
    [...map.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .filter(([name]) => !cq || label(name).toLowerCase().includes(cq))
      .forEach(([name, count]) => list.push({ name, count }));
    return list;
  }, [kindItems, favorites, recentIds, prefs.order, catQuery]);

  const moveCategory = (name: string, step: -1 | 1) => {
    const order = categories.filter((c) => !c.system).map((c) => c.name);
    const from = order.indexOf(name);
    const to = from + step;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    savePrefs({ ...prefs, order });
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cat = q ? CAT_ALL : selectedCat;
    const base = kindItems.filter((it) => {
      if (lockedCategories.includes(it.group) && unlockedTemp !== it.group) return false;
      if (cat === CAT_FAV && !favorites.includes(it.id)) return false;
      if (cat === CAT_RECENT && !recentIds.has(it.id)) return false;
      if (cat !== CAT_ALL && cat !== CAT_FAV && cat !== CAT_RECENT && it.group !== cat) {
        return false;
      }
      if (q && !it.name.toLowerCase().includes(q) && !it.group.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortMode === 'rating') {
      return [...base].sort((a, b) => (parseFloat(b.rating || '0') || 0) - (parseFloat(a.rating || '0') || 0));
    }
    if (sortMode === 'year') {
      return [...base].sort((a, b) => (parseInt(b.year || '0', 10) || 0) - (parseInt(a.year || '0', 10) || 0));
    }
    if (sortMode === 'recent') {
      return [...base].sort((a, b) => b.addedAt - a.addedAt);
    }
    if (sortMode === 'popular') {
      return [...base].sort(
        (a, b) =>
          (parseFloat(b.rating || '0') || 0) * 10 +
          (b.addedAt > 0 ? 1 : 0) -
          ((parseFloat(a.rating || '0') || 0) * 10 + (a.addedAt > 0 ? 1 : 0))
      );
    }
    return base;
  }, [kindItems, selectedCat, query, favorites, recentIds, lockedCategories, unlockedTemp, sortMode]);

  const handleCategoryClick = (catName: string) => {
    setQuery('');
    if (lockedCategories.includes(catName) && unlockedTemp !== catName) {
      onRequestUnlock(catName, () => {
        setUnlockedTemp(catName);
        setSelectedCat(catName);
      });
      return;
    }
    setSelectedCat(catName);
  };

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.target as HTMLElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 420 && limit < filteredItems.length) {
      setLimit((n) => n + 60);
    }
  };

  const isInlineLiveActive =
    kind === 'live' && playback && playback.kind === 'live' && playerMode === 'inline';
  const currentProg = epgList[0] || null;
  const nextProg = epgList[1] || null;

  const sectionHeading =
    kind === 'series'
      ? 'مسلسلات عربية وأجنبية مختارة'
      : kind === 'anime'
      ? 'الأنمي والكرتون'
      : 'أفلام عربية وأجنبية مختارة';

  const catHeading =
    kind === 'live'
      ? 'باقات وأقسام'
      : kind === 'series'
      ? 'باقات وأقسام المسلسلات'
      : kind === 'anime'
      ? 'باقات الأنمي والكرتون'
      : 'باقات وأقسام الأفلام';

  const countLabel =
    kind === 'live'
      ? `${filteredItems.length} قناة`
      : kind === 'series'
      ? `${filteredItems.length} مسلسل`
      : kind === 'anime'
      ? `${filteredItems.length} عمل`
      : `${filteredItems.length} فيلم`;

  const sortOptions: { id: SortMode; label: string }[] =
    kind === 'vod'
      ? [
          { id: 'rating', label: 'التقييم' },
          { id: 'year', label: 'السنة' },
          { id: 'popular', label: 'الأكثر مشاهدة' },
          { id: 'default', label: 'الترتيب الافتراضي' },
        ]
      : [
          { id: 'rating', label: 'التقييم' },
          { id: 'year', label: 'السنة' },
          { id: 'default', label: 'الترتيب الافتراضي' },
          { id: 'recent', label: 'المضاف حديثاً' },
        ];

  const railNav = [
    { id: 'home', label: 'الرئيسية', Icon: Home, active: false, onClick: onGoHome },
    { id: 'live', label: 'البث المباشر', Icon: Tv, active: kind === 'live', onClick: () => onChangeKind('live') },
    { id: 'matches', label: 'المباريات', Icon: Trophy, active: false, onClick: onOpenMatches },
    { id: 'vod', label: 'الأفلام', Icon: Film, active: kind === 'vod', onClick: () => onChangeKind('vod') },
    { id: 'series', label: 'المسلسلات', Icon: Clapperboard, active: kind === 'series', onClick: () => onChangeKind('series') },
    { id: 'anime', label: 'أنمي وكرتون', Icon: Sparkles, active: kind === 'anime', onClick: () => onChangeKind('anime') },
    { id: 'settings', label: 'الإعدادات', Icon: Settings, active: false, onClick: onOpenSettings },
    { id: 'history', label: 'الترجمات / السجل', Icon: Clock, active: false, onClick: onOpenHistory },
  ];

  const previewIndex = previewChannel
    ? filteredItems.findIndex((c) => c.id === previewChannel.id)
    : -1;

  return (
    <main
      dir="rtl"
      className="fixed inset-0 z-[35] flex flex-col md:flex-row gap-2 sm:gap-2.5 p-2 sm:p-2.5 bg-[#051020] text-white overflow-hidden"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        backgroundImage:
          'radial-gradient(ellipse 40% 50% at 8% 15%, rgba(14, 116, 144, 0.22) 0%, transparent 65%), linear-gradient(135deg, #061326 0%, #07192D 55%, #050E1E 100%)',
      }}
    >
      {/* Mobile Top Section Header + Horizontal Category Chips (hidden on md+ TV/desktop) */}
      <div className="md:hidden shrink-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0B1C30]/92 border border-white/15 text-xs font-extrabold text-[#F5C563] cursor-pointer shrink-0"
          >
            <Home size={14} />
            <span>Adam iptv</span>
          </button>

          <h1 dir="auto" className="font-display text-sm font-extrabold text-white truncate flex-1 text-center">
            {selectedCat === CAT_ALL
              ? kind === 'live'
                ? 'البث المباشر'
                : kind === 'series'
                  ? 'المسلسلات'
                  : kind === 'anime'
                    ? 'الأنمي والكرتون'
                    : 'الأفلام'
              : label(selectedCat)}
          </h1>

          <button
            type="button"
            onClick={() => setMobileCatDrawerOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0B1C30]/92 border border-[#F5C563]/45 text-[11px] font-bold text-[#F5C563] cursor-pointer shrink-0"
          >
            <SlidersHorizontal size={13} />
            <span>الأقسام</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {categories.slice(0, 24).map((cat) => {
            const active = !query.trim() && selectedCat === cat.name;
            const locked = lockedCategories.includes(cat.name);
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => handleCategoryClick(cat.name)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-l from-[#F5C563] to-[#D97706] border-[#FDE68A] text-[#071020]'
                    : 'bg-[#0B1C30]/90 border-white/15 text-slate-200'
                }`}
              >
                {locked && <Lock size={11} className={active ? 'text-[#071020]' : 'text-[#F5C563]'} />}
                <span dir="auto">{label(cat.name)}</span>
                <span className={`text-[10px] font-tabular opacity-80`}>{cat.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* COLUMN 1 (far right in RTL): Narrow Vertical Navigation Rail (md+ tablets, desktop & Android TV) */}
      <nav
        aria-label="التنقل الجانبي"
        className="hidden md:flex w-[132px] lg:w-[152px] shrink-0 rounded-2xl bg-[#0B1C30]/92 border border-[#1E3A5F]/65 p-2.5 flex-col gap-1.5 overflow-y-auto"
      >
        <button
          type="button"
          onClick={onGoHome}
          className="px-2 pt-1.5 pb-2.5 text-center border-b border-white/10 mb-1 cursor-pointer"
        >
          <p className="text-[11px] text-[#38BDF8] font-bold truncate">Adam</p>
          <p dir="auto" className="text-xs font-extrabold text-[#F5C563] truncate mt-0.5">
            {activeServer.mode === 'demo' ? 'Adam iptv' : activeServer.label}
          </p>
        </button>

        {railNav.map(({ id, label: text, Icon, active, onClick }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            className={`w-full px-2.5 py-2.5 rounded-xl flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs font-bold transition-all cursor-pointer shrink-0 ${
              active
                ? 'bg-gradient-to-l from-[#2DD4BF] to-[#0891B2] text-[#041824] shadow-[0_0_16px_rgba(45,212,191,0.35)]'
                : 'text-slate-200/85 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Icon size={16} className="shrink-0" />
            <span className="truncate">{text}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={onOpenSearch}
          className="mt-auto w-full px-2.5 py-2 rounded-xl border border-white/10 bg-[#071525] text-[11px] text-slate-300 hover:text-white hover:border-[#38BDF8]/50 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Search size={14} />
          <span className="hidden sm:inline">بحث شامل</span>
        </button>
      </nav>

      {/* COLUMN 2: Categories Sidebar ("باقات وأقسام ...") */}
      <aside className="hidden md:flex w-[225px] lg:w-[255px] shrink-0 rounded-2xl bg-[#0B1C30]/92 border border-[#1E3A5F]/65 p-3 flex-col gap-2 overflow-hidden">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h2 className="font-display text-sm font-bold text-[#F5C563] text-center flex-1 leading-snug">
            {catHeading}
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditing((v) => !v);
              setRenaming(null);
            }}
            title="تعديل الأقسام"
            className="text-[11px] px-2 py-1 rounded-lg border border-[#38BDF8]/35 text-[#7DD3FC] hover:bg-[#38BDF8]/15 cursor-pointer shrink-0"
          >
            {editing ? 'تم' : '✎'}
          </button>
        </div>

        <div className="relative shrink-0">
          <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={catQuery}
            onChange={(e) => setCatQuery(e.target.value)}
            placeholder="ابحث عن قسم..."
            className="w-full h-9 pr-8 pl-3 rounded-xl bg-[#081526] border border-white/12 focus:border-[#38BDF8] outline-none text-xs text-white placeholder:text-slate-400"
          />
        </div>

        {editing && prefs.hidden.length > 0 && (
          <button
            type="button"
            onClick={() => savePrefs({ ...prefs, hidden: [] })}
            className="shrink-0 py-1.5 rounded-xl bg-[#065F46] text-[11px] font-semibold text-white cursor-pointer"
          >
            استرجاع المخفي ({prefs.hidden.length})
          </button>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
          {categories.map((cat) => {
            if (editing && !cat.system) {
              return (
                <div
                  key={cat.name}
                  className="shrink-0 rounded-xl border border-[#1E3A5F] bg-[#081628] p-2 flex flex-col gap-1.5"
                >
                  {renaming?.name === cat.name ? (
                    <div className="flex gap-1">
                      <input
                        autoFocus
                        dir="auto"
                        value={renaming.value}
                        onChange={(e) => setRenaming({ name: cat.name, value: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-white text-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          savePrefs({
                            ...prefs,
                            names: { ...prefs.names, [cat.name]: renaming.value.trim() },
                          });
                          setRenaming(null);
                        }}
                        className="px-2 rounded bg-[#0891B2] text-white text-[11px] font-bold cursor-pointer"
                      >
                        حفظ
                      </button>
                    </div>
                  ) : (
                    <span dir="auto" className="text-xs font-semibold text-slate-200 break-words">
                      {label(cat.name)}
                    </span>
                  )}
                  <div className="grid grid-cols-4 gap-1 text-[10px]">
                    <button type="button" onClick={() => moveCategory(cat.name, -1)} className="py-1 rounded bg-[#142842] cursor-pointer">▲</button>
                    <button type="button" onClick={() => moveCategory(cat.name, 1)} className="py-1 rounded bg-[#142842] cursor-pointer">▼</button>
                    <button type="button" onClick={() => setRenaming({ name: cat.name, value: label(cat.name) })} className="py-1 rounded bg-[#142842] cursor-pointer">اسم</button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCat === cat.name) setSelectedCat(CAT_ALL);
                        savePrefs({ ...prefs, hidden: [...prefs.hidden, cat.name] });
                      }}
                      className="py-1 rounded bg-red-900/80 cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              );
            }

            const active = !query.trim() && selectedCat === cat.name;
            const locked = lockedCategories.includes(cat.name);
            const isAll = cat.name === CAT_ALL;
            const isFav = cat.name === CAT_FAV;
            const isRec = cat.name === CAT_RECENT;

            return (
              <div
                key={cat.name}
                className={`shrink-0 flex items-center gap-1 rounded-xl border transition-all ${
                  active
                    ? 'border-[#F5C563] bg-[#10243D] text-[#F5C563] shadow-[0_0_12px_rgba(245,197,99,0.2)]'
                    : 'border-white/10 bg-[#0A182B]/85 text-slate-200 hover:border-[#38BDF8]/45'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleCategoryClick(cat.name)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 text-right cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {active && isAll ? (
                      <Check size={13} className="text-[#F5C563] shrink-0" />
                    ) : isFav ? (
                      <Heart size={13} className="text-[#38BDF8] shrink-0" />
                    ) : isRec ? (
                      <Clock size={13} className="text-slate-300 shrink-0" />
                    ) : locked ? (
                      <Lock size={12} className="text-[#F5C563] shrink-0" />
                    ) : (
                      <span className="text-[10px] text-[#38BDF8] shrink-0">◀</span>
                    )}
                    <span dir="auto" className="text-xs font-semibold truncate">
                      {label(cat.name)}
                    </span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-tabular font-bold shrink-0 ${
                      active ? 'bg-[#F5C563]/20 text-[#F5C563]' : 'bg-[#06101E] text-slate-300'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
                {!cat.system && (
                  <button
                    type="button"
                    onClick={() => onToggleLockCategory(cat.name)}
                    aria-label={locked ? `إلغاء قفل ${cat.name}` : `قفل ${cat.name}`}
                    className="pl-2 text-slate-400 hover:text-[#F5C563] shrink-0 cursor-pointer"
                  >
                    {locked ? <Unlock size={12} /> : <Lock size={12} className="opacity-45" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* LIVE TV MODE: 2 remaining columns (Channel List + Inline Preview) matching Screenshot 5 */}
      {kind === 'live' ? (
        <div className="flex-1 min-h-0 min-w-0 flex flex-col-reverse lg:grid lg:grid-cols-12 gap-2.5 overflow-hidden">
          {/* Channels List Column */}
          <section className="flex-1 lg:col-span-7 min-h-0 rounded-2xl bg-[#0B1C30]/92 border border-[#1E3A5F]/65 p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden">
            <div className="hidden sm:flex flex-wrap items-center justify-between gap-2">
              <h1 dir="auto" className="font-display text-lg font-bold text-[#F5C563] truncate">
                {selectedCat === CAT_ALL ? 'جميع القنوات المباشرة' : `باقة ${label(selectedCat)}`}
              </h1>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-xl bg-[#2DD4BF] text-[#041824] text-xs font-extrabold">
                  القنوات
                </span>
                <span className="px-3 py-1 rounded-xl bg-[#081526] border border-[#F5C563]/65 text-[#F5C563] text-xs font-bold font-tabular">
                  {countLabel}
                </span>
              </div>
            </div>

            <div className="relative shrink-0">
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن قناة..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#081526] border border-white/12 focus:border-[#38BDF8] outline-none text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div
              onScrollCapture={handleScroll}
              className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 pl-0.5"
            >
              {filteredItems.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-400">لا توجد قنوات مطابقة.</p>
              ) : (
                filteredItems.slice(0, limit).map((ch, idx) => {
                  const isSelected = previewChannel?.id === ch.id;
                  const isFav = favorites.includes(ch.id);
                  return (
                    <div
                      key={ch.id}
                      className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-3 transition-all ${
                        isSelected
                          ? 'bg-[#122944] border-[#2DD4BF] shadow-[0_0_14px_rgba(45,212,191,0.2)]'
                          : 'bg-[#081629]/85 border-white/10 hover:border-[#38BDF8]/45'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewChannel(ch);
                          onSelectChannel(ch);
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between gap-3 text-right cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p dir="auto" className={`text-sm font-bold truncate ${isSelected ? 'text-[#5EEAD4]' : 'text-white'}`}>
                            {ch.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {ch.group}
                            {ch.epg?.[0] ? ` • ${ch.epg[0].title}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="w-11 h-9 rounded-lg overflow-hidden bg-[#0F1F38] border border-white/15 flex items-center justify-center shrink-0">
                            <MediaPoster
                              src={ch.image}
                              alt={ch.name}
                              kind="live"
                              tone={ch.fallbackTone}
                              className="object-contain p-0.5"
                              iconSize={16}
                            />
                          </div>
                          <span className="w-8 h-7 rounded-md bg-[#040C18] border border-white/10 text-xs font-bold font-tabular text-slate-200 flex items-center justify-center">
                            {ch.num ?? idx + 1}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(ch.id)}
                        aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          isFav ? 'text-[#F5C563]' : 'text-slate-500 hover:text-slate-200'
                        }`}
                      >
                        <Star size={15} className={isFav ? 'fill-current' : ''} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Live Preview Column (far left in RTL on TV/desktop, compact top card on phones) */}
          <section className="shrink-0 lg:shrink lg:col-span-5 max-h-[38dvh] lg:max-h-none min-h-0 rounded-2xl bg-[#0B1C30]/92 border border-[#1E3A5F]/65 p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-3 overflow-y-auto">
            <div className="hidden lg:flex items-center justify-between gap-2">
              <span className="px-3.5 py-1 rounded-full border border-[#F5C563]/65 bg-[#081526] text-xs font-extrabold text-[#F5C563]">
                Adam iptv
              </span>
              {previewChannel && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(previewChannel.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/8 border border-white/12 text-xs text-slate-200 hover:border-[#F5C563] cursor-pointer"
                >
                  <Star size={13} className={favorites.includes(previewChannel.id) ? 'fill-[#F5C563] text-[#F5C563]' : ''} />
                  المفضلة
                </button>
              )}
            </div>

            <div className="relative rounded-2xl overflow-hidden border border-[#38BDF8]/35 bg-black">
              {isInlineLiveActive && playback ? (
                <PlayerSurface
                  playback={playback}
                  mode="inline"
                  bufferProfile={bufferProfile}
                  autoNextEpisode={autoNextEpisode}
                  aspectMode={aspectMode}
                  preferredSubtitleMode={preferredSubtitleMode}
                  preferredAudioLang={preferredAudioLang}
                  onChangeAspectMode={onChangeAspectMode}
                  onChangeSubtitlePref={onChangeSubtitlePref}
                  onChangeAudioPref={onChangeAudioPref}
                  onSwitchLiveChannel={onSwitchLiveChannel}
                  onProgress={onProgress}
                  onComplete={onComplete}
                  onNextEpisode={onNextEpisode}
                  onSetMode={onSetPlayerMode}
                  onOpenExternal={onOpenExternal}
                  onClose={onClosePlayer}
                />
              ) : (
                <div className="relative w-full aspect-video flex flex-col items-center justify-center p-5 text-center bg-[#060E1C]">
                  {previewChannel ? (
                    <>
                      <div className="absolute top-3 right-3 px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-extrabold">
                        LIVE
                      </div>
                      <p dir="auto" className="font-display text-lg font-bold text-white">
                        {previewChannel.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectChannel(previewChannel)}
                        className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#041824] text-sm font-extrabold cursor-pointer"
                      >
                        <Play size={15} className="fill-current" />
                        تشغيل القناة
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-slate-400">اختر قناة للمعاينة</p>
                  )}
                </div>
              )}

              {previewIndex >= 0 && (
                <span className="absolute bottom-2 left-2.5 z-10 px-2 py-0.5 rounded bg-black/70 text-[10px] font-tabular text-slate-200 pointer-events-none">
                  من {filteredItems.length} ({previewIndex + 1})
                </span>
              )}
            </div>

            {previewChannel && (
              <>
                <div className="text-center flex flex-col items-center gap-2">
                  <h2 dir="auto" className="font-display text-lg font-extrabold text-white">
                    {previewChannel.name}
                  </h2>
                  <div className="flex items-center justify-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-0.5 rounded-full border border-[#38BDF8]/40 bg-[#071526] text-slate-200">
                      4K UHD
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full border border-[#38BDF8]/40 bg-[#071526] text-slate-200">
                      Dolby Atmos
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full border border-[#38BDF8]/40 bg-[#071526] text-slate-200">
                      50 FPS
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (playback?.url !== previewChannel.url) onSelectChannel(previewChannel);
                    onSetPlayerMode('fullscreen');
                  }}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-[#2DD4BF] to-[#06B6D4] hover:opacity-95 text-[#041824] font-display font-extrabold text-base flex items-center justify-center gap-2.5 shadow-[0_0_20px_rgba(45,212,191,0.3)] cursor-pointer"
                >
                  <Maximize2 size={18} />
                  <span>تكبير الشاشة</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    previewChannel.url && onOpenExternal(previewChannel.url, previewChannel.name)
                  }
                  className="w-full py-3 rounded-2xl bg-[#071526] border border-white/20 hover:border-[#38BDF8] text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ExternalLink size={16} />
                  <span>افتح في VLC</span>
                </button>

                {/* Compact EPG card */}
                <div className="p-3 rounded-xl bg-[#071526]/90 border border-white/10 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F5C563]">دليل البرامج</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (playback?.url !== previewChannel.url) onSelectChannel(previewChannel);
                          onSetPlayerMode('mini');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <PictureInPicture2 size={12} />
                        عائمة
                      </button>
                      <button
                        type="button"
                        onClick={() => setEpgModalOpen(true)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#7DD3FC] hover:text-white cursor-pointer"
                      >
                        <CalendarClock size={12} />
                        الجدول
                      </button>
                    </div>
                  </div>
                  {epgLoading ? (
                    <p className="text-[11px] text-slate-400">جارٍ تحميل دليل البرامج...</p>
                  ) : currentProg ? (
                    <>
                      <p className="text-xs font-semibold text-white truncate">
                        الآن: {currentProg.title} ({currentProg.startTime} - {currentProg.endTime})
                      </p>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#2DD4BF] rounded-full"
                          style={{ width: `${Math.max(5, Math.min(100, currentProg.progress))}%` }}
                        />
                      </div>
                      {nextProg && (
                        <p className="text-[11px] text-slate-400 truncate">
                          التالي: {nextProg.title} • {nextProg.startTime}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-400">لا يتوفر دليل برامج حالياً لهذه القناة.</p>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        /* MOVIES / SERIES / ANIME 5-Column Vertical Poster Grid matching Screenshots 3 & 4 */
        <section className="flex-1 min-w-0 min-h-0 rounded-2xl bg-[#0B1C30]/88 border border-[#1E3A5F]/65 p-2.5 sm:p-3.5 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
          {/* Header Row: Gold Heading + Adam iptv badge */}
          <div className="hidden md:flex items-center justify-between gap-3 shrink-0">
            <h1 className="font-display text-lg sm:text-xl lg:text-2xl font-extrabold text-[#F5C563] truncate">
              {selectedCat !== CAT_ALL && selectedCat !== CAT_FAV && selectedCat !== CAT_RECENT
                ? label(selectedCat)
                : sectionHeading}
            </h1>
            <span className="px-4 py-1.5 rounded-full border border-[#F5C563]/65 bg-[#081526] text-xs sm:text-sm font-extrabold text-[#F5C563] whitespace-nowrap shrink-0">
              Adam iptv
            </span>
          </div>

          {/* Search + Count + Sort Pills Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-[180px] max-w-[300px]">
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  kind === 'vod'
                    ? 'ابحث عن فيلم...'
                    : kind === 'anime'
                    ? 'ابحث عن أنمي أو كرتون...'
                    : 'ابحث عن مسلسل...'
                }
                className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#081526] border border-white/15 focus:border-[#38BDF8] outline-none text-xs sm:text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <span className="px-3.5 h-9 inline-flex items-center rounded-xl bg-[#081526] border border-white/12 text-xs font-bold text-slate-200 font-tabular whitespace-nowrap">
              {countLabel}
            </span>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {sortOptions.map((opt) => {
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortMode(opt.id)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                      active
                        ? 'bg-gradient-to-l from-[#2DD4BF] to-[#0891B2] border-[#5EEAD4] text-[#041824]'
                        : 'bg-[#081526] border-white/12 text-slate-200 hover:border-[#38BDF8]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5-Column Vertical Poster Grid */}
          <div
            key={`${kind}|${selectedCat}|${sortMode}`}
            ref={gridRef}
            onScroll={handleScroll}
            className="flex-1 min-h-0 overflow-y-auto pl-0.5"
          >
            {filteredItems.length === 0 ? (
              <p className="p-12 text-center text-sm text-slate-400">لا توجد أعمال في هذا القسم حالياً.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-4">
                {filteredItems.slice(0, limit).map((it, idx) => {
                  const saved = it.url ? positions[it.url] || 0 : 0;
                  const pct =
                    it.durationSec && saved > 10
                      ? Math.min(100, Math.round((saved / it.durationSec) * 100))
                      : 0;
                  const ratingNum = parseFloat(it.rating || '0');
                  const hasRating = Number.isFinite(ratingNum) && ratingNum > 0;
                  const isFav = favorites.includes(it.id);

                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onSelectVod(it)}
                      className="group flex flex-col rounded-xl overflow-hidden bg-[#081526]/90 border border-white/10 hover:border-[#2DD4BF] hover:shadow-[0_0_20px_rgba(45,212,191,0.25)] transition-all text-right cursor-pointer"
                    >
                      <div className="relative w-full aspect-[2/3] overflow-hidden bg-[#06101E]">
                        <MediaPoster
                          src={it.image}
                          alt={it.name}
                          kind={it.kind}
                          tone={it.fallbackTone}
                          className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />

                        {/* Top-right 4K UHD badge */}
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-white/20 text-[9px] font-extrabold text-white tracking-wide">
                          {it.quality || '4K UHD'}
                        </span>

                        {/* Top-left IMDb badge */}
                        {hasRating && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 border border-[#F5C563]/45 text-[9px] font-bold text-[#F5C563] font-tabular">
                            IMDb {ratingNum.toFixed(ratingNum % 1 === 0 ? 0 : 1)}
                          </span>
                        )}

                        {isFav && (
                          <Star
                            size={14}
                            className="absolute bottom-2 right-2 fill-[#F5C563] text-[#F5C563] drop-shadow"
                          />
                        )}

                        {/* Bottom-left dark index badge */}
                        <span className="absolute bottom-1.5 left-1.5 min-w-[24px] h-6 px-1.5 rounded-md bg-black/85 border border-white/15 text-[11px] font-bold font-tabular text-white flex items-center justify-center">
                          {idx + 1}
                        </span>

                        {pct > 0 && (
                          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                            <div className="h-full bg-[#2DD4BF]" style={{ width: `${pct}%` }} />
                          </div>
                        )}
                      </div>

                      <div className="p-2 flex flex-col gap-0.5">
                        <span dir="auto" className="text-xs sm:text-sm font-bold text-white truncate">
                          {it.name}
                        </span>
                        <span className="text-[11px] text-slate-400 truncate">
                          {it.kind === 'vod' ? it.year || 'فيلم' : it.kind === 'anime' ? 'أنمي وكرتون' : 'مسلسل'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Mobile Bottom Navigation Bar inside BrowserView (gives full width to content on Android phones) */}
      <nav
        aria-label="أقسام المشغل للهاتف"
        className="md:hidden shrink-0 grid grid-cols-5 gap-1 pt-1.5 pb-0.5 border-t border-white/10 bg-[#071525]/92 rounded-2xl px-1"
      >
        {[
          { id: 'home', label: 'الرئيسية', Icon: Home, active: false, onClick: onGoHome },
          { id: 'live', label: 'مباشر', Icon: Tv, active: kind === 'live', onClick: () => onChangeKind('live') },
          { id: 'vod', label: 'أفلام', Icon: Film, active: kind === 'vod', onClick: () => onChangeKind('vod') },
          { id: 'series', label: 'مسلسلات', Icon: Clapperboard, active: kind === 'series', onClick: () => onChangeKind('series') },
          { id: 'anime', label: 'أنمي', Icon: Sparkles, active: kind === 'anime', onClick: () => onChangeKind('anime') },
        ].map(({ id, label: text, Icon, active, onClick }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            className={`min-h-12 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
              active
                ? 'bg-gradient-to-t from-[#0891B2]/35 to-[#2DD4BF]/20 text-[#5EEAD4]'
                : 'text-slate-300/80'
            }`}
          >
            <Icon size={17} />
            <span>{text}</span>
          </button>
        ))}
      </nav>

      {/* Mobile Full Categories Drawer */}
      {mobileCatDrawerOpen && (
        <div
          dir="rtl"
          className="md:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setMobileCatDrawerOpen(false)}
        >
          <div
            className="w-full max-h-[82dvh] rounded-t-3xl bg-[#0B1C30] border-t border-[#F5C563]/40 p-4 flex flex-col gap-3 safe-bottom-pad"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#F5C563]">{catHeading}</h2>
              <button
                type="button"
                onClick={() => setMobileCatDrawerOpen(false)}
                aria-label="إغلاق الأقسام"
                className="p-2 rounded-xl bg-white/10 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative shrink-0">
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="ابحث عن قسم..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#081526] border border-white/15 focus:border-[#38BDF8] outline-none text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1.5">
              {categories.map((cat) => {
                const active = !query.trim() && selectedCat === cat.name;
                const locked = lockedCategories.includes(cat.name);
                return (
                  <div
                    key={cat.name}
                    className={`flex items-center gap-1 rounded-xl border ${
                      active
                        ? 'border-[#F5C563] bg-[#10243D] text-[#F5C563]'
                        : 'border-white/10 bg-[#081526] text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        handleCategoryClick(cat.name);
                        setMobileCatDrawerOpen(false);
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3.5 py-3 text-right cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {locked && <Lock size={13} className="text-[#F5C563] shrink-0" />}
                        <span dir="auto" className="text-sm font-semibold truncate">
                          {label(cat.name)}
                        </span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/40 text-xs font-tabular font-bold shrink-0">
                        {cat.count}
                      </span>
                    </button>
                    {!cat.system && (
                      <button
                        type="button"
                        onClick={() => onToggleLockCategory(cat.name)}
                        aria-label={locked ? `إلغاء قفل ${cat.name}` : `قفل ${cat.name}`}
                        className="p-3 text-slate-300 hover:text-[#F5C563] shrink-0 cursor-pointer"
                      >
                        {locked ? <Unlock size={15} /> : <Lock size={15} className="opacity-50" />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {epgModalOpen && previewChannel && (
        <EpgModal
          channelName={previewChannel.name}
          programs={epgList}
          loading={epgLoading}
          onClose={() => setEpgModalOpen(false)}
        />
      )}
    </main>
  );
}
