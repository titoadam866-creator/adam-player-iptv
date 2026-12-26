import { useEffect, useState } from 'react';
import { ArrowRight, Clapperboard, Download, ExternalLink, Heart, Play, RotateCcw, Star } from 'lucide-react';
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
  const seasonEpisodes = seasons.length > 1 ? episodes.filter((e) => e.season === selectedSeason) : episodes;

  const stars = Math.round((parseFloat(rating || '0') || 0) / 2);
  const starRow = (size: number) => (
    <div dir="ltr" className="flex gap-1" aria-label={rating ? `التقييم ${rating}` : 'بدون تقييم'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= stars ? 'fill-[#FACC15] text-[#FACC15]' : 'text-white/60'} />
      ))}
    </div>
  );
  const focus = 'outline-none focus-visible:ring-4 focus-visible:ring-[#FACC15] active:ring-4 active:ring-[#FACC15] cursor-pointer';
  const pill = `inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/15 border border-white/30 text-sm font-semibold text-white ${focus}`;
  const code = (ep: EpisodeItem) => `S${String(ep.season).padStart(2, '0')}E${String(ep.number).padStart(2, '0')}`;

  return (
    <div dir="rtl" className="fixed inset-0 z-50 overflow-y-auto bg-[#1F2540]">
      <div aria-hidden="true" className="fixed inset-0 bg-[radial-gradient(circle_at_25%_60%,#8B2252_0%,transparent_55%),linear-gradient(135deg,#4B3A5E,#2F4470_55%,#1F2540)]" />
      <div className="relative max-w-5xl mx-auto p-4 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Clapperboard size={24} className="text-white shrink-0" />
          <h2 dir="auto" className="flex-1 min-w-0 text-lg font-bold text-white break-words">{item.name}</h2>
          <button
            type="button"
            onClick={() => onToggleFavorite(item.id)}
            aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            className={`p-2.5 rounded-lg border border-white/50 text-white ${isFavorite ? 'bg-[#6D28D9]' : 'bg-white/15'} ${focus}`}
          >
            <Heart size={20} className={isFavorite ? 'fill-current' : ''} />
          </button>
          <button type="button" onClick={onClose} aria-label="رجوع" className={`p-2.5 rounded-lg border border-white/50 bg-white/15 text-white ${focus}`}>
            <ArrowRight size={20} />
          </button>
        </div>

        <div className="flex items-start gap-5">
          <div className="w-[30%] max-w-[210px] shrink-0 flex flex-col items-center gap-3">
            <div className="w-full aspect-[2/3] rounded-lg overflow-hidden border border-white/30 bg-black/30">
              <MediaPoster src={item.image} alt={item.name} kind={item.kind} tone={item.fallbackTone} iconSize={40} />
            </div>
            {starRow(18)}
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm text-white">
              {([
                ['الإخراج', director],
                ['سنة الإصدار', year],
                ['النوع', genre],
                ['التقييم', rating],
                ['الممثلون', cast],
              ] as const).map(([name, value]) => (
                <div key={name} className="contents">
                  <dt className="font-bold">{name}:</dt>
                  <dd dir="auto" className="text-white/85 break-words">{value || 'N/A'}</dd>
                </div>
              ))}
            </dl>
            {loading ? (
              <p className="text-sm text-white/80">جارٍ تحميل البيانات من السيرفر...</p>
            ) : (
              plot && <p dir="auto" className="text-sm text-white/85 leading-7">{plot}</p>
            )}
            {!isSeriesLike && item.url && (
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={() => onPlayMovie(item, savedMovieSec > 10 ? savedMovieSec : 0)} className={`${pill} !bg-[#2563EB]`}>
                  <Play size={16} className="fill-current" />
                  {savedMovieSec > 10 ? `استكمال من ${formatDuration(savedMovieSec)}` : 'تشغيل'}
                </button>
                {savedMovieSec > 10 && (
                  <button type="button" onClick={() => onPlayMovie(item, 0)} className={pill}>
                    <RotateCcw size={16} /> من البداية
                  </button>
                )}
                <button type="button" onClick={() => downloadMedia(item.url!, item.name)} className={pill}>
                  <Download size={16} /> تحميل
                </button>
                <button type="button" onClick={() => onOpenExternal(item.url!, item.name)} className={pill}>
                  <ExternalLink size={16} /> مشغل خارجي
                </button>
              </div>
            )}
          </div>
        </div>

        {isSeriesLike && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2.5">
              {(seasons.length ? seasons : [1]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSeason(s)}
                  className={`px-5 py-2 rounded-full border text-sm font-bold ${focus} ${
                    seasons.length < 2 || selectedSeason === s ? 'text-[#FACC15] border-white/50 bg-white/15' : 'text-white border-white/20'
                  }`}
                >
                  الموسم {s}
                </button>
              ))}
            </div>
            {loading ? (
              <p className="text-sm text-white/80">جارٍ تحميل قائمة الحلقات...</p>
            ) : seasonEpisodes.length === 0 ? (
              <p className="text-sm text-white/70">لا توجد حلقات متاحة حالياً.</p>
            ) : (
              seasonEpisodes.map((ep) => {
                const saved = positions[ep.url] || 0;
                const pct = ep.durationSec > 0 ? Math.min(100, Math.round((saved / ep.durationSec) * 100)) : 0;
                const play = () => onPlayEpisode(ep, episodes, episodes.indexOf(ep), saved);
                return (
                  <div key={ep.id} className="flex gap-3 p-2.5 rounded-xl bg-black/25 border-2 border-transparent focus-within:border-[#FACC15]">
                    <button type="button" onClick={play} aria-label={`تشغيل ${ep.title}`} className={`relative w-[34%] max-w-[230px] aspect-video shrink-0 rounded-lg overflow-hidden bg-black/40 ${focus}`}>
                      <MediaPoster src={ep.image || item.image} alt={ep.title} kind={item.kind} tone={item.fallbackTone} />
                      <Play size={30} className="absolute inset-0 m-auto fill-white/80 text-white drop-shadow" />
                      {pct > 2 && <span className="absolute bottom-0 right-0 h-1 bg-[#3B82F6]" style={{ width: `${pct}%` }} />}
                    </button>
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <p dir="auto" className="text-sm font-bold text-white break-words">{item.name} {code(ep)}</p>
                        {starRow(13)}
                        <p className="text-xs text-white/70 font-tabular">
                          {formatDuration(ep.durationSec)}
                          {saved > 10 ? ` · توقفت عند ${formatDuration(saved)}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <button type="button" onClick={() => downloadMedia(ep.url, `${item.name} ${code(ep)}`)} className={pill}>
                          <Download size={16} /> تحميل
                        </button>
                        <button type="button" onClick={() => onOpenExternal(ep.url, `${item.name} - ${ep.title}`)} aria-label="مشغل خارجي" className={pill}>
                          <ExternalLink size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function downloadMedia(url: string, name: string) {
  const shell = (window as any).AndroidShell;
  if (shell?.download) shell.download(url, name);
  else window.open(url, '_blank');
}
