import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Download,
  ExternalLink,
  Heart,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { EpisodeItem, MediaItem, ServerConfig } from '../types';
import { fetchXtreamSeriesEpisodes, fetchXtreamVodInfo } from '../utils/iptv';
import { formatDuration } from '../utils/format';
import { MediaPoster } from './MediaPoster';

interface DetailsModalProps {
  item: MediaItem;
  activeServer: ServerConfig;
  isFavorite: boolean;
  positions: Record<string, number>;
  onToggleFavorite: (id: string) => void;
  onPlayMovie: (item: MediaItem, startSec: number) => void;
  onPlayEpisode: (episode: EpisodeItem, queue: EpisodeItem[], index: number, startSec: number) => void;
  onOpenExternal: (url: string, title: string) => void;
  onOpenSearch?: () => void;
  onClose: () => void;
}

export function DetailsModal({
  item,
  activeServer,
  isFavorite,
  positions,
  onToggleFavorite,
  onPlayMovie,
  onPlayEpisode,
  onOpenExternal,
  onOpenSearch,
  onClose,
}: DetailsModalProps) {
  const isSeriesLike = item.kind === 'series' || item.kind === 'anime';
  const [meta, setMeta] = useState<Partial<MediaItem>>({});
  const [episodes, setEpisodes] = useState<EpisodeItem[]>(item.episodes || []);
  const [loading, setLoading] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);

  useEffect(() => {
    let active = true;
    if (activeServer.mode !== 'xt' || item.isDemo) return;
    setLoading(true);
    if (isSeriesLike && item.seriesId) {
      fetchXtreamSeriesEpisodes(activeServer, item)
        .then((res) => {
          if (!active) return;
          setMeta(res.info);
          setEpisodes(res.episodes);
          if (res.episodes.length > 0) setSelectedSeason(res.episodes[0].season);
        })
        .catch(() => {})
        .finally(() => active && setLoading(false));
    } else if (!isSeriesLike && item.streamId) {
      fetchXtreamVodInfo(activeServer, item)
        .then((res) => active && setMeta(res))
        .catch(() => {})
        .finally(() => active && setLoading(false));
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [activeServer, item, isSeriesLike]);

  const plot = meta.plot || item.plot;
  const cast = meta.cast || item.cast;
  const director = meta.director || item.director;
  const genre = meta.genre || item.genre;
  const rating = meta.rating || item.rating;
  const year = meta.year || item.year;

  const savedMovieSec = !isSeriesLike && item.url ? positions[item.url] || 0 : 0;
  const seasons = Array.from(new Set(episodes.map((e) => e.season))).sort((a, b) => a - b);
  const seasonEpisodes =
    seasons.length > 1 ? episodes.filter((e) => e.season === selectedSeason) : episodes;

  const typeLabel =
    item.kind === 'anime' ? 'أنمي وكرتون' : item.kind === 'series' ? 'مسلسل' : 'فيلم';
  const metaLine = [
    typeLabel,
    year,
    isSeriesLike
      ? `${Math.max(1, seasons.length)} موسم`
      : item.durationSec
      ? formatDuration(item.durationSec)
      : '',
    rating ? `IMDb ${rating}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div dir="rtl" className="fixed inset-0 z-50 overflow-y-auto bg-[#03061A] text-white">
      {/* Deep navy background with signature bottom-left purple glow matching Screenshot 5 */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 42% 40% at 15% 92%, rgba(102, 24, 168, 0.52) 0%, rgba(36, 16, 78, 0.25) 45%, transparent 75%), radial-gradient(ellipse 35% 32% at 88% 12%, rgba(14, 72, 138, 0.28) 0%, transparent 70%), linear-gradient(160deg, #04071D 0%, #020515 100%)',
        }}
      />

      <div className="relative min-h-dvh max-w-[1380px] mx-auto px-5 md:px-10 py-6 flex flex-col gap-6">
        {/* Top Bar matching Screenshot 5 */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="رجوع"
              className="p-2 rounded-xl hover:bg-white/10 text-white transition-colors cursor-pointer"
            >
              <ChevronRight size={28} />
            </button>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white">
              {isSeriesLike ? 'تفاصيل المسلسل' : 'تفاصيل الفيلم'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSearch?.();
            }}
            className="order-3 md:order-2 w-full md:w-[360px] lg:w-[420px] h-11 px-4 rounded-2xl bg-[#0E172E]/85 border border-white/15 hover:border-[#38BDF8]/50 flex items-center gap-3 text-sm text-slate-300/75 cursor-pointer"
          >
            <Search size={17} />
            <span>بحث في الكل ...</span>
          </button>

          <div className="order-2 md:order-3 px-4 py-2 rounded-2xl bg-[#0D162C]/90 border border-white/15 flex items-center gap-3">
            <div className="text-right leading-tight">
              <p className="text-sm font-bold text-[#F5C563]">حسابي</p>
              <p className="text-[11px] text-slate-300/85 font-tabular">
                {activeServer.mode === 'demo'
                  ? 'متصل'
                  : `متصل • ${activeServer.expiry ? `ينتهي ${activeServer.expiry}` : activeServer.label}`}
              </p>
            </div>
            <span className="h-5 w-5 rounded-full border-2 border-[#10B981]/60 bg-[#042118] flex items-center justify-center">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
            </span>
          </div>
        </header>

        {/* Main 2-column content: Right tall poster | Left title, meta, story, episodes/actions */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-10 items-start pt-2">
          {/* Poster column (Right side in RTL) */}
          <div className="md:col-span-4 lg:col-span-4 flex flex-col gap-3">
            <div className="w-full max-w-[340px] mx-auto md:mx-0 aspect-[2/3] rounded-2xl overflow-hidden border border-white/25 bg-[#081226] shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
              <MediaPoster
                src={item.image}
                alt={item.name}
                kind={item.kind}
                tone={item.fallbackTone}
                iconSize={48}
              />
            </div>
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              className={`w-full max-w-[340px] mx-auto md:mx-0 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-[#6D28D9]/40 border-[#A855F7] text-white'
                  : 'bg-[#0E172E]/85 border-white/15 text-slate-200 hover:border-[#F5C563]'
              }`}
            >
              <Heart size={16} className={isFavorite ? 'fill-[#F5C563] text-[#F5C563]' : ''} />
              <span>{isFavorite ? 'موجود في المفضلة' : 'إضافة إلى المفضلة'}</span>
            </button>
          </div>

          {/* Info & Episodes column (Left side in RTL) */}
          <div className="md:col-span-8 lg:col-span-8 flex flex-col gap-4">
            <div className="text-right">
              <h1 dir="auto" className="font-display text-3xl md:text-4xl font-extrabold text-white leading-tight">
                {item.name}
              </h1>
              <p className="mt-2 text-sm md:text-base text-slate-300/90 font-medium">
                {metaLine}
              </p>
            </div>

            {loading ? (
              <p className="text-sm text-slate-300/80">جارٍ تحميل القصة والتفاصيل من السيرفر...</p>
            ) : (
              <p dir="auto" className="text-sm md:text-base text-slate-200/90 leading-8 max-w-2xl">
                {plot || `استمتع بمشاهدة ${item.name} بجودة عالية ضمن باقة ${item.group}.`}
              </p>
            )}

            {(genre || cast || director) && (
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-300/85 border-y border-white/10 py-3">
                {genre && (
                  <span>
                    <strong className="text-[#F5C563]">النوع:</strong> {genre}
                  </span>
                )}
                {director && (
                  <span>
                    <strong className="text-[#F5C563]">الإخراج:</strong> {director}
                  </span>
                )}
                {cast && (
                  <span>
                    <strong className="text-[#F5C563]">الأبطال:</strong> {cast}
                  </span>
                )}
              </div>
            )}

            {/* Movie actions */}
            {!isSeriesLike && item.url && (
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onPlayMovie(item, savedMovieSec > 10 ? savedMovieSec : 0)}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-l from-[#2DD4BF] to-[#0891B2] text-[#041824] font-display font-extrabold text-sm cursor-pointer shadow-[0_0_20px_rgba(45,212,191,0.3)]"
                >
                  <Play size={16} className="fill-current" />
                  {savedMovieSec > 10 ? `استكمال من ${formatDuration(savedMovieSec)}` : 'تشغيل الفيلم الآن'}
                </button>
                {savedMovieSec > 10 && (
                  <button
                    type="button"
                    onClick={() => onPlayMovie(item, 0)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0E172E] border border-white/20 text-white text-sm font-semibold hover:border-[#38BDF8] cursor-pointer"
                  >
                    <RotateCcw size={16} />
                    من البداية
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadMedia(item.url!, item.name)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0E172E] border border-white/20 text-white text-sm font-semibold hover:border-[#38BDF8] cursor-pointer"
                >
                  <Download size={16} />
                  تحميل
                </button>
                <button
                  type="button"
                  onClick={() => onOpenExternal(item.url!, item.name)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0E172E] border border-white/20 text-white text-sm font-semibold hover:border-[#38BDF8] cursor-pointer"
                >
                  <ExternalLink size={16} />
                  افتح في VLC
                </button>
              </div>
            )}

            {/* Series / Anime stacked rounded pill episode list matching Screenshot 5 */}
            {isSeriesLike && (
              <div className="flex flex-col gap-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-bold text-white">الحلقات</h3>
                  {seasons.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      {seasons.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedSeason(s)}
                          className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            selectedSeason === s
                              ? 'bg-[#2DD4BF] border-[#5EEAD4] text-[#041824]'
                              : 'bg-[#0E172E] border-white/15 text-slate-200 hover:border-[#38BDF8]'
                          }`}
                        >
                          الموسم {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {loading ? (
                  <p className="text-sm text-slate-300/80">جارٍ تحميل الحلقات...</p>
                ) : seasonEpisodes.length === 0 ? (
                  <p className="text-sm text-slate-400">لا توجد حلقات متاحة حالياً.</p>
                ) : (
                  <div className="flex flex-col gap-2 max-w-[680px]">
                    {seasonEpisodes.map((ep) => {
                      const saved = positions[ep.url] || 0;
                      const pct =
                        ep.durationSec > 0
                          ? Math.min(100, Math.round((saved / ep.durationSec) * 100))
                          : 0;
                      const play = () => onPlayEpisode(ep, episodes, episodes.indexOf(ep), saved);

                      return (
                        <div
                          key={ep.id}
                          className="relative rounded-xl bg-[#0F1830]/92 border border-white/10 hover:border-[#38BDF8]/70 overflow-hidden flex items-center justify-between gap-2 px-4 py-2.5 transition-all"
                        >
                          <button
                            type="button"
                            onClick={play}
                            className="flex-1 min-w-0 flex items-center justify-between gap-3 text-right cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-sm font-bold text-white whitespace-nowrap">
                                الحلقة {ep.number}
                              </span>
                              {ep.title && ep.title !== `الحلقة ${ep.number}` && (
                                <span dir="auto" className="text-xs text-slate-300/80 truncate">
                                  • {ep.title}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-tabular shrink-0">
                              {saved > 10 && (
                                <span className="text-[#5EEAD4]">
                                  توقفت {formatDuration(saved)}
                                </span>
                              )}
                              <span>{formatDuration(ep.durationSec)}</span>
                              <Play size={14} className="text-[#38BDF8] fill-current" />
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0 border-r border-white/10 pr-2">
                            <button
                              type="button"
                              onClick={() => downloadMedia(ep.url, `${item.name} E${ep.number}`)}
                              aria-label={`تحميل الحلقة ${ep.number}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenExternal(ep.url, `${item.name} - الحلقة ${ep.number}`)}
                              aria-label="افتح في مشغل خارجي"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                            >
                              <ExternalLink size={14} />
                            </button>
                          </div>

                          {pct > 2 && (
                            <div className="absolute bottom-0 inset-x-0 h-0.5 bg-white/10">
                              <div className="h-full bg-[#2DD4BF]" style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function downloadMedia(url: string, name: string) {
  const shell = (window as any).AndroidShell;
  if (shell?.download) shell.download(url, name);
  else window.open(url, '_blank');
}
