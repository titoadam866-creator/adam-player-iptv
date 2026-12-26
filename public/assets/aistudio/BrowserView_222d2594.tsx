import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Star,
  Lock,
  Unlock,
  Maximize2,
  PictureInPicture2,
  CalendarClock,
  ExternalLink,
  Play,
  Home,
} from 'lucide-react';
import type { ActivePlayback, EpgProgram, MediaItem, MediaKind, ServerConfig } from '../types';
import { formatDuration } from '../utils/format';
import { fetchXtreamEpg } from '../utils/iptv';
import { MediaPoster } from './MediaPoster';
import { PlayerSurface } from './PlayerSurface';
import { EpgModal } from './Modals';

interface BrowserViewProps {
  kind: MediaKind;
  initialQuery?: string;
  items: MediaItem[];
  activeServer: ServerConfig;
  favorites: string[];
  positions: Record<string, number>;
  lockedCategories: string[];
  playback: ActivePlayback | null;
  playerMode: 'inline' | 'fullscreen' | 'mini';
  bufferProfile: 'small' | 'medium' | 'large';
  autoNextEpisode: boolean;
  onChangeKind: (kind: MediaKind) => void;
  onGoHome: () => void;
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
const CAT_NEW = 'أضيف حديثاً';

const KIND_TABS: { id: MediaKind; label: string }[] = [
  { id: 'live', label: 'مباشر' },
  { id: 'vod', label: 'الأفلام' },
  { id: 'series', label: 'المسلسلات' },
  { id: 'anime', label: 'أنمي' },
];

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
  items,
  activeServer,
  favorites,
  positions,
  lockedCategories,
  playback,
  playerMode,
  bufferProfile,
  autoNextEpisode,
  onChangeKind,
  onGoHome,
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
  // null = default category (recently added for movies / series / anime)
  const [picked, setSelectedCat] = useState<string | null>(null);
  const [limit, setLimit] = useState(60);
  const selectedCat = picked ?? (kind === 'live' || initialQuery ? CAT_ALL : CAT_NEW);
  const [now, setNow] = useState(() => new Date());
  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const [unlockedTemp, setUnlockedTemp] = useState<string | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [previewChannel, setPreviewChannel] = useState<MediaItem | null>(null);
  const [epgList, setEpgList] = useState<EpgProgram[]>([]);
  const [epgLoading, setEpgLoading] = useState(false);
  const [epgModalOpen, setEpgModalOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedCat(null);
    setUnlockedTemp(null);
  }, [kind]);

  // Category customisation (rename / hide / reorder), saved per server and section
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
      /* storage unavailable */
    }
  };
  const label = (name: string) => prefs.names[name] || name;

  // Some servers list the same stream more than once; duplicate ids leave stale cards on screen
  const kindItems = useMemo(() => {
    const byId = new Map<string, MediaItem>();
    for (const i of items) {
      if (i.kind === kind && !prefs.hidden.includes(i.group) && !byId.has(i.id)) byId.set(i.id, i);
    }
    return [...byId.values()];
  }, [items, kind, prefs.hidden]);

  useEffect(() => {
    setLimit(60);
    gridRef.current?.scrollTo(0, 0);
  }, [picked, kind, query]);

  // Newest first: everything added in the last 30 days, and never fewer than the latest 100
  const newest = useMemo(() => {
    const sorted = [...kindItems].sort((a, b) => b.addedAt - a.addedAt);
    const since = Date.now() / 1000 - 30 * 86400;
    const recent = sorted.filter((i) => i.addedAt >= since).length;
    return sorted.slice(0, Math.max(recent, 100));
  }, [kindItems]);


  // Select first channel automatically when opening Live TV
  useEffect(() => {
    if (kind === 'live' && kindItems.length > 0 && !previewChannel) {
      setPreviewChannel(kindItems[0]);
    }
  }, [kind, kindItems, previewChannel]);

  // Load EPG for selected live channel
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
    for (const it of kindItems) {
      if (favorites.includes(it.id)) favCount += 1;
      map.set(it.group, (map.get(it.group) || 0) + 1);
    }
    const list: { name: string; count: number; system?: boolean }[] = [];
    if (kind !== 'live') {
      list.push({ name: CAT_NEW, count: newest.length, system: true });
    }
    list.push({ name: CAT_ALL, count: kindItems.length, system: true });
    list.push({ name: CAT_FAV, count: favCount, system: true });
    const rank = (n: string) => {
      const i = prefs.order.indexOf(n);
      return i < 0 ? prefs.order.length : i;
    };
    [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).forEach(([name, count]) => list.push({ name, count }));
    return list;
  }, [kindItems, favorites, kind, newest, prefs.order]);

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
    let base = kindItems;
    if (cat === CAT_NEW) {
      base = newest;
    }
    return base.filter((it) => {
      if (lockedCategories.includes(it.group) && unlockedTemp !== it.group) return false;
      if (cat === CAT_FAV && !favorites.includes(it.id)) return false;
      if (
        cat !== CAT_ALL &&
        cat !== CAT_FAV &&
        cat !== CAT_NEW &&
        it.group !== cat
      ) {
        return false;
      }
      if (q && !it.name.toLowerCase().includes(q) && !it.group.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [kindItems, newest, selectedCat, query, favorites, lockedCategories, unlockedTemp]);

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

  const currentProg = epgList[0] || null;
  const nextProg = epgList[1] || null;
  const isInlineLiveActive =
    kind === 'live' && playback && playback.kind === 'live' && playerMode === 'inline';

  const title = query.trim() ? 'نتائج البحث' : label(selectedCat);
  const tabs: { key: string; label: string; active: boolean; go: () => void }[] = [
    ...KIND_TABS.map((t) => ({
      key: t.id,
      label: t.id === 'live' ? 'البث المباشر' : t.label,
      active: kind === t.id && selectedCat !== CAT_FAV,
      go: () => {
        setQuery('');
        setSelectedCat(null);
        onChangeKind(t.id);
      },
    })),
    { key: 'fav', label: '★ المفضلة', active: selectedCat === CAT_FAV, go: () => handleCategoryClick(CAT_FAV) },
  ];

  // Load the next batch when the list is scrolled near its end
  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.target as HTMLElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 400 && limit < filteredItems.length) {
      setLimit((n) => n + 60);
    }
  };

  return (
    <main dir="ltr" className="fixed inset-0 z-[35] flex flex-col gap-2.5 p-2.5 bg-[#070A14]">
      {/* Top bar */}
      <div className="flex items-center gap-2 shrink-0">
        <button type="button" onClick={onGoHome} aria-label="الرئيسية" className="p-2.5 rounded-full text-slate-300 bg-[#0D1220] shrink-0 cursor-pointer">
          <Home size={17} />
        </button>
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={t.go}
              className={`px-4 py-2 rounded-full border-2 text-sm font-semibold whitespace-nowrap cursor-pointer ${
                t.active ? 'bg-[#1E3A8A] border-[#3B82F6] text-white' : 'border-transparent text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[120px] ml-auto">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="search"
            dir="rtl"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث..."
            className="w-full py-2 pl-4 pr-9 rounded-full bg-slate-100 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#3B82F6]"
          />
        </div>
        <div className="hidden sm:block text-right text-[11px] leading-tight text-white font-tabular shrink-0">
          <div>{now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
          <div>{now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex gap-2.5">
        {/* Categories sidebar: full names, wrapped */}
        <aside className="w-[31%] max-w-[360px] shrink-0 min-h-0 overflow-y-auto rounded-2xl bg-[#0B101C] p-2.5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setEditing((v) => !v);
              setRenaming(null);
            }}
            className="shrink-0 py-2 rounded-xl border border-dashed border-[#3B82F6]/60 text-xs font-semibold text-[#8FB8FF] cursor-pointer"
          >
            {editing ? '✓ تم' : '✎ تعديل الأقسام'}
          </button>
          {editing && prefs.hidden.length > 0 && (
            <button
              type="button"
              onClick={() => savePrefs({ ...prefs, hidden: [] })}
              className="shrink-0 py-2 rounded-xl bg-[#14532D] text-xs font-semibold text-white cursor-pointer"
            >
              استرجاع الأقسام المحذوفة ({prefs.hidden.length})
            </button>
          )}
          {categories.map((cat) => {
            if (editing && !cat.system) {
              return (
                <div key={cat.name} dir="rtl" className="shrink-0 rounded-xl border border-[#1C2438] bg-[#0E1424] p-2 flex flex-col gap-2">
                  {renaming?.name === cat.name ? (
                    <div className="flex gap-1.5">
                      <input
                        autoFocus
                        dir="auto"
                        value={renaming.value}
                        onChange={(e) => setRenaming({ name: cat.name, value: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-white text-slate-900 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          savePrefs({ ...prefs, names: { ...prefs.names, [cat.name]: renaming.value.trim() } });
                          setRenaming(null);
                        }}
                        className="px-3 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                      >
                        حفظ
                      </button>
                    </div>
                  ) : (
                    <span dir="auto" className="text-sm font-semibold text-slate-200 break-words">{label(cat.name)}</span>
                  )}
                  <div className="grid grid-cols-4 gap-1.5 text-xs text-white">
                    <button type="button" aria-label="تحريك لأعلى" onClick={() => moveCategory(cat.name, -1)} className="py-1.5 rounded-lg bg-[#1C2438] cursor-pointer">▲</button>
                    <button type="button" aria-label="تحريك لأسفل" onClick={() => moveCategory(cat.name, 1)} className="py-1.5 rounded-lg bg-[#1C2438] cursor-pointer">▼</button>
                    <button type="button" onClick={() => setRenaming({ name: cat.name, value: label(cat.name) })} className="py-1.5 rounded-lg bg-[#1C2438] cursor-pointer">اسم</button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCat === cat.name) setSelectedCat(null);
                        savePrefs({ ...prefs, hidden: [...prefs.hidden, cat.name] });
                      }}
                      className="py-1.5 rounded-lg bg-[#7F1D1D] cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              );
            }
            const active = !query.trim() && selectedCat === cat.name;
            const locked = lockedCategories.includes(cat.name);
            return (
              <div
                key={cat.name}
                className={`shrink-0 flex items-center gap-2 rounded-xl border ${
                  active
                    ? 'border-[#FF0A78] bg-gradient-to-r from-[#FF0080] via-[#6A00FF] to-[#160F45] text-white'
                    : 'border-[#1C2438] bg-[#0E1424] text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleCategoryClick(cat.name)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-3 text-left cursor-pointer"
                >
                  <span className="font-bold text-base text-[#8FB8FF] shrink-0">
                    {locked ? <Lock size={15} /> : '▶'}
                  </span>
                  <span dir="auto" className="flex-1 min-w-0 text-sm font-semibold leading-snug break-words">
                    {label(cat.name)}
                  </span>
                  <span className="text-xs opacity-75 font-tabular shrink-0">({cat.count})</span>
                </button>
                {!cat.system && (
                  <button
                    type="button"
                    onClick={() => onToggleLockCategory(cat.name)}
                    aria-label={locked ? `إلغاء قفل ${cat.name}` : `قفل ${cat.name}`}
                    className="p-2 text-slate-400 shrink-0 cursor-pointer"
                  >
                    {locked ? <Unlock size={13} /> : <Lock size={13} className="opacity-50" />}
                  </button>
                )}
              </div>
            );
          })}
        </aside>

        {/* Content panel */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col rounded-2xl bg-[#0B101C] p-3">
          <div className="flex items-baseline gap-2 pb-2 shrink-0">
            <h2 dir="auto" className="text-sm font-bold text-white break-words min-w-0">{title}</h2>
            <span className="text-xs text-slate-500 font-tabular">({filteredItems.length})</span>
          </div>

          {kind === 'live' ? (
            <div key={`${selectedCat}|${query}`} dir="rtl" onScrollCapture={handleScroll} className="flex-1 min-h-0 grid grid-cols-2 grid-rows-[minmax(0,1fr)] gap-2.5">
            <section className="min-h-0 overflow-y-auto rounded-xl bg-[#101533]/85 border border-[#C9A24B]/22">
              <div className="divide-y divide-[#C9A24B]/12">
                {filteredItems.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-400">
                    لا توجد قنوات مطابقة للبحث الحالي.
                  </p>
                ) : (
                  filteredItems.slice(0, limit).map((ch, idx) => {
                    const isSelected = previewChannel?.id === ch.id;
                    const isPlayingNow = playback?.url === ch.url;
                    const isFav = favorites.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-[#3D7BFF]/15' : 'hover:bg-white/5'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewChannel(ch);
                            onSelectChannel(ch);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                        >
                          <span className="text-xs font-tabular text-slate-400 w-7 shrink-0">
                            {ch.num ?? idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className={`text-sm font-semibold break-words ${isPlayingNow ? 'text-[#3D7BFF]' : 'text-white'}`}>
                              {ch.name}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {ch.group}
                              {ch.epg?.[0] ? ` · ${ch.epg[0].title}` : ''}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(ch.id)}
                          aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            isFav ? 'text-[#E8B94B]' : 'text-slate-500 hover:text-slate-200'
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

            <section className="min-h-0 overflow-y-auto flex flex-col gap-3 [&>*]:shrink-0">
              {isInlineLiveActive && playback ? (
                <PlayerSurface
                  playback={playback}
                  mode="inline"
                  bufferProfile={bufferProfile}
                  autoNextEpisode={autoNextEpisode}
                  onProgress={onProgress}
                  onComplete={onComplete}
                  onNextEpisode={onNextEpisode}
                  onSetMode={onSetPlayerMode}
                  onOpenExternal={onOpenExternal}
                  onClose={onClosePlayer}
                />
              ) : (
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#070A1C] border border-[#C9A24B]/30 flex flex-col items-center justify-center p-6 text-center">
                  {previewChannel ? (
                    <>
                      <p className="font-display text-xl font-bold text-white">{previewChannel.name}</p>
                      <p className="mt-1 text-sm text-slate-300">{previewChannel.group}</p>
                      <button
                        type="button"
                        onClick={() => onSelectChannel(previewChannel)}
                        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
                      >
                        <Play size={15} className="fill-current" />
                        تشغيل القناة
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-slate-400">اختر قناة للمشاهدة وعرض دليل البرامج</p>
                  )}
                </div>
              )}

              {/* Live EPG Program Guide Card */}
              <div className="p-4 rounded-xl bg-[#121736]/90 border border-[#C9A24B]/28 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#E8B94B]">دليل البرامج</span>
                  {previewChannel && (
                    <button
                      type="button"
                      onClick={() => setEpgModalOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white cursor-pointer"
                    >
                      <CalendarClock size={14} />
                      الجدول الكامل
                    </button>
                  )}
                </div>

                {epgLoading ? (
                  <p className="text-xs text-slate-300">جارٍ تحميل دليل البرامج...</p>
                ) : currentProg ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-white truncate">
                        الآن: {currentProg.title}
                      </p>
                      <span className="text-xs text-slate-300 font-tabular shrink-0">
                        {currentProg.startTime} - {currentProg.endTime}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#070A1C] overflow-hidden">
                      <div
                        className="h-full bg-[#3D7BFF] rounded-full transition-all"
                        style={{ width: `${Math.max(5, Math.min(100, currentProg.progress))}%` }}
                      />
                    </div>
                    {nextProg && (
                      <p className="text-xs text-slate-300/85 truncate">
                        التالي: {nextProg.title} · <span className="font-tabular">{nextProg.startTime}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    لا يتوفر دليل برامج لهذه القناة حالياً.
                  </p>
                )}

                {previewChannel && (
                  <div className="pt-2.5 mt-1 border-t border-[#C9A24B]/15 grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(previewChannel.id)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/25 hover:border-[#C9A24B] text-xs text-slate-100 cursor-pointer"
                    >
                      <Star size={14} className={favorites.includes(previewChannel.id) ? 'fill-[#E8B94B] text-[#E8B94B]' : ''} />
                      المفضلة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (playback?.url !== previewChannel.url) onSelectChannel(previewChannel);
                        onSetPlayerMode('fullscreen');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/25 hover:border-[#C9A24B] text-xs text-slate-100 cursor-pointer"
                    >
                      <Maximize2 size={14} />
                      ملء الشاشة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (playback?.url !== previewChannel.url) onSelectChannel(previewChannel);
                        onSetPlayerMode('mini');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/25 hover:border-[#C9A24B] text-xs text-slate-100 cursor-pointer"
                    >
                      <PictureInPicture2 size={14} />
                      عائمة
                    </button>
                    <button
                      type="button"
                      onClick={() => previewChannel.url && onOpenExternal(previewChannel.url, previewChannel.name)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/25 hover:border-[#C9A24B] text-xs text-slate-100 cursor-pointer"
                    >
                      <ExternalLink size={14} />
                      خارجي
                    </button>
                  </div>
                )}
              </div>
            </section>
            </div>
          ) : (
            <div key={`${kind}|${selectedCat}`} ref={gridRef} onScroll={handleScroll} className="flex-1 min-h-0 overflow-y-auto">
              {filteredItems.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-400">لا توجد أعمال في هذا القسم.</p>
              ) : (
                <div className="grid grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 p-0.5">
                  {filteredItems.slice(0, limit).map((it) => {
                    const saved = it.url ? positions[it.url] || 0 : 0;
                    const pct =
                      it.durationSec && saved > 10 ? Math.min(100, Math.round((saved / it.durationSec) * 100)) : 0;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => onSelectVod(it)}
                        className="flex flex-col gap-2 p-2.5 rounded-2xl border-2 border-[#1C2438] text-left text-slate-400 cursor-pointer outline-none hover:border-white focus-visible:border-white active:border-white hover:text-white focus-visible:text-white active:text-white hover:bg-gradient-to-r focus-visible:bg-gradient-to-r active:bg-gradient-to-r from-[#00E0FF] to-[#0284C7]"
                      >
                        <div className="relative w-full aspect-[6/5] overflow-hidden bg-[#0B1028]">
                          <MediaPoster src={it.image} alt={it.name} kind={it.kind} tone={it.fallbackTone} className="object-top" />
                          {favorites.includes(it.id) && (
                            <Star size={15} className="absolute top-1.5 right-1.5 fill-[#E8B94B] text-[#E8B94B]" />
                          )}
                          {pct > 0 && (
                            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                              <div className="h-full bg-[#3D7BFF]" style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </div>
                        <span dir="auto" className="px-1 text-sm font-medium leading-snug break-words">{it.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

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
