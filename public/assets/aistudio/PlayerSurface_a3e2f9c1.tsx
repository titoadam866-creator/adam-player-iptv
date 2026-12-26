import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  ExternalLink,
  X,
  Radio,
  SkipForward,
  Subtitles,
} from 'lucide-react';
import type { ActivePlayback, BufferProfile } from '../types';
import { formatDuration } from '../utils/format';
import { MediaPoster } from './MediaPoster';

interface PlayerSurfaceProps {
  playback: ActivePlayback;
  mode: 'inline' | 'fullscreen' | 'mini';
  bufferProfile: BufferProfile;
  autoNextEpisode: boolean;
  onProgress: (url: string, posSec: number, durSec: number) => void;
  onComplete: (playback: ActivePlayback) => void;
  onNextEpisode?: () => void;
  onSetMode: (mode: 'inline' | 'fullscreen' | 'mini') => void;
  onOpenExternal: (url: string, title: string) => void;
  onClose: () => void;
}

const SPEEDS = [1, 1.25, 1.5, 2];

export function PlayerSurface({
  playback,
  mode,
  bufferProfile,
  autoNextEpisode,
  onProgress,
  onComplete,
  onNextEpisode,
  onSetMode,
  onOpenExternal,
  onClose,
}: PlayerSurfaceProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastSavedRef = useRef<number>(0);

  const isDemo = Boolean(playback.isDemo || playback.url.startsWith('demo://'));
  const isLive = playback.kind === 'live';

  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [brightness, setBrightness] = useState(1);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [cover, setCover] = useState(false);
  const [subtitlesOn, setSubtitlesOn] = useState(true);
  const [currentTime, setCurrentTime] = useState(playback.startSec || 0);
  const [duration, setDuration] = useState(isLive ? 0 : playback.durationSec || 0);
  const [buffering, setBuffering] = useState(!isDemo);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [hudText, setHudText] = useState<string | null>(null);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);

  // Draggable mini-player position
  const [miniPos, setMiniPos] = useState<{ x: number; y: number }>(() => ({
    x: 20,
    y: typeof window !== 'undefined' ? Math.max(20, window.innerHeight - 190) : 500,
  }));
  const dragMiniRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  // Gesture swipe state for fullscreen / inline seeking, volume, and brightness
  const gestureRef = useRef<{
    sx: number;
    sy: number;
    ly: number;
    mode: 'none' | 'seek' | 'vert';
    startTime: number;
    targetTime: number;
    moved: boolean;
  } | null>(null);

  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideBarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashHud = useCallback((msg: string) => {
    setHudText(msg);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => setHudText(null), 1100);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideBarTimerRef.current) clearTimeout(hideBarTimerRef.current);
    hideBarTimerRef.current = setTimeout(() => {
      if (mode === 'fullscreen') setShowControls(false);
    }, 3500);
  }, [mode]);

  // Reset state when switching stream URL
  useEffect(() => {
    setCurrentTime(playback.startSec || 0);
    setDuration(isLive ? 0 : playback.durationSec || 0);
    setStreamError(null);
    setPlaying(true);
    setSpeedIdx(0);
    setNextCountdown(null);
    lastSavedRef.current = playback.startSec || 0;
  }, [playback.url, playback.startSec, playback.durationSec, isLive]);

  // Attach real video / HLS.js engine when not demo
  useEffect(() => {
    const video = videoRef.current;
    if (isDemo || !video) {
      setBuffering(false);
      return;
    }

    setBuffering(true);
    setStreamError(null);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls = playback.url.toLowerCase().includes('.m3u8');
    const maxBufferLength = bufferProfile === 'large' ? 60 : bufferProfile === 'small' ? 12 : 30;

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        maxBufferLength,
        backBufferLength: 20,
      });
      hlsRef.current = hls;
      hls.loadSource(playback.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (playback.startSec > 0 && !isLive) {
          video.currentTime = playback.startSec;
        }
        video.play().catch(() => setPlaying(false));
        setBuffering(false);
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setBuffering(false);
            setStreamError('تعذر تشغيل البث داخل المتصفح. جرّب المشغل الخارجي VLC أو MX Player.');
          }
        }
      });
    } else {
      video.src = playback.url;
      video.onloadedmetadata = () => {
        if (playback.startSec > 0 && !isLive) {
          video.currentTime = playback.startSec;
        }
        if (Number.isFinite(video.duration) && video.duration > 0) {
          setDuration(Math.floor(video.duration));
        }
        video.play().catch(() => setPlaying(false));
        setBuffering(false);
      };
      video.onerror = () => {
        setBuffering(false);
        setStreamError('تعذر تشغيل هذا الملف هنا (قد يتطلب ترميزاً أو سيرفراً يدعم CORS). استخدم زر مشغل خارجي.');
      };
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [playback.url, playback.startSec, isDemo, isLive, bufferProfile]);

  // Sync play/pause, volume, mute, playbackRate for real <video>
  useEffect(() => {
    const v = videoRef.current;
    if (isDemo || !v) return;
    v.muted = muted;
    v.volume = volume;
    v.playbackRate = SPEEDS[speedIdx];
    if (playing) v.play().catch(() => {});
    else v.pause();
  }, [playing, muted, volume, speedIdx, isDemo]);

  // Demo broadcast playback progression timer (lets user genuinely test seeking, resume, speed & auto-next!)
  useEffect(() => {
    if (!isDemo || !playing) return;
    const rate = SPEEDS[speedIdx];
    const interval = setInterval(() => {
      if (isLive) {
        setCurrentTime((t) => t + 1);
      } else {
        setCurrentTime((t) => {
          const next = t + rate;
          const dur = duration || playback.durationSec || 600;
          if (Math.abs(next - lastSavedRef.current) >= 4) {
            lastSavedRef.current = next;
            onProgress(playback.url, Math.floor(next), dur);
          }
          if (next >= dur) {
            onComplete(playback);
            return dur;
          }
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isDemo, playing, speedIdx, isLive, duration, playback, onProgress, onComplete]);

  // Auto-next episode countdown when triggered near completion
  const hasNextEpisode =
    Boolean(autoNextEpisode && playback.episodeQueue && typeof playback.episodeIndex === 'number' && playback.episodeIndex + 1 < playback.episodeQueue.length);

  useEffect(() => {
    if (isLive || !hasNextEpisode || duration <= 0) return;
    if (currentTime >= duration - 12 && currentTime < duration && nextCountdown === null) {
      setNextCountdown(5);
    }
  }, [currentTime, duration, isLive, hasNextEpisode, nextCountdown]);

  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0) {
      setNextCountdown(null);
      onNextEpisode?.();
      return;
    }
    const t = setTimeout(() => setNextCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [nextCountdown, onNextEpisode]);

  const seekTo = useCallback(
    (targetSec: number) => {
      if (isLive) return;
      const clamped = Math.max(0, Math.min(duration || 1, targetSec));
      setCurrentTime(clamped);
      if (videoRef.current && !isDemo) {
        videoRef.current.currentTime = clamped;
      }
      onProgress(playback.url, Math.floor(clamped), duration);
    },
    [isLive, duration, isDemo, onProgress, playback.url]
  );

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    flashHud(`السرعة ${SPEEDS[nextIdx]}x`);
  };

  const toggleSystemPip = async () => {
    const v = videoRef.current;
    if (!isDemo && v && 'pictureInPictureEnabled' in document && document.pictureInPictureEnabled) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await v.requestPictureInPicture();
        }
        return;
      } catch {
        // Fallback to in-app floating mini window
      }
    }
    onSetMode(mode === 'mini' ? 'fullscreen' : 'mini');
  };

  // Pointer gesture handlers for swipe seeking, volume, and brightness
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'mini') return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    gestureRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      ly: e.clientY,
      mode: 'none',
      startTime: currentTime,
      targetTime: currentTime,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || mode !== 'fullscreen') return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - g.sx;
    const dy = g.sy - e.clientY;
    if (g.mode === 'none') {
      if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy) && !isLive) {
        g.mode = 'seek';
        g.moved = true;
      } else if (Math.abs(dy) > 22) {
        g.mode = 'vert';
        g.moved = true;
      }
    }
    if (g.mode === 'seek' && duration > 0) {
      const delta = (dx / Math.max(1, rect.width)) * 120;
      g.targetTime = Math.max(0, Math.min(duration, g.startTime + delta));
      flashHud(`${delta >= 0 ? 'تقديم' : 'ترجيع'} ${formatDuration(g.targetTime)} / ${formatDuration(duration)}`);
    } else if (g.mode === 'vert') {
      const step = (g.ly - e.clientY) / Math.max(1, rect.height * 0.65);
      if (Math.abs(step) > 0.025) {
        const isRightSide = g.sx > rect.left + rect.width / 2;
        if (isRightSide) {
          setVolume((v) => {
            const nv = Math.max(0, Math.min(1, v + step));
            setMuted(nv === 0);
            flashHud(`الصوت ${Math.round(nv * 100)}%`);
            return nv;
          });
        } else {
          setBrightness((b) => {
            const nb = Math.max(0.25, Math.min(1.25, b + step));
            flashHud(`الإضاءة ${Math.round(Math.min(100, (nb / 1) * 100))}%`);
            return nb;
          });
        }
        g.ly = e.clientY;
      }
    }
  };

  const handleStagePointerUp = () => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;
    if (g.mode === 'seek') {
      seekTo(g.targetTime);
    } else if (!g.moved) {
      if (mode === 'inline') onSetMode('fullscreen');
      else revealControls();
    }
  };

  // Draggable handlers for mini floating window
  const handleMiniPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragMiniRef.current = { sx: e.clientX, sy: e.clientY, ox: miniPos.x, oy: miniPos.y, moved: false };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragMiniRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) d.moved = true;
    const maxX = Math.max(12, window.innerWidth - 292);
    const maxY = Math.max(12, window.innerHeight - 178);
    setMiniPos({
      x: Math.max(12, Math.min(maxX, d.ox + dx)),
      y: Math.max(12, Math.min(maxY, d.oy + dy)),
    });
  };

  const handleMiniPointerUp = () => {
    const d = dragMiniRef.current;
    dragMiniRef.current = null;
    if (d && !d.moved) {
      onSetMode('fullscreen');
    }
  };

  const wrapperClass =
    mode === 'fullscreen'
      ? 'fixed inset-0 z-50 bg-black flex flex-col select-none'
      : mode === 'mini'
      ? 'fixed z-40 w-[280px] h-[166px] rounded-xl overflow-hidden bg-black border border-[#3D7BFF] shadow-2xl cursor-move select-none'
      : 'relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-[#C9A24B]/35 select-none';

  return (
    <div
      ref={containerRef}
      style={mode === 'mini' ? { left: `${miniPos.x}px`, top: `${miniPos.y}px` } : undefined}
      className={wrapperClass}
      onPointerDown={mode === 'mini' ? handleMiniPointerDown : handleStagePointerDown}
      onPointerMove={mode === 'mini' ? handleMiniPointerMove : handleStagePointerMove}
      onPointerUp={mode === 'mini' ? handleMiniPointerUp : handleStagePointerUp}
      onMouseMove={() => mode === 'fullscreen' && revealControls()}
    >
      {/* Video / Demo Broadcast Layer */}
      <div
        className="absolute inset-0 bg-black flex items-center justify-center"
        style={{ filter: `brightness(${brightness})` }}
      >
        {!isDemo ? (
          <video
            ref={videoRef}
            playsInline
            className={`w-full h-full ${cover ? 'object-cover' : 'object-contain'}`}
            onWaiting={() => setBuffering(true)}
            onPlaying={() => {
              setBuffering(false);
              setPlaying(true);
            }}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              setCurrentTime(v.currentTime);
              if (!isLive && Math.abs(v.currentTime - lastSavedRef.current) >= 4) {
                lastSavedRef.current = v.currentTime;
                onProgress(playback.url, Math.floor(v.currentTime), Math.floor(v.duration || duration));
              }
            }}
            onEnded={() => onComplete(playback)}
          />
        ) : (
          <div className="relative w-full h-full overflow-hidden">
            <MediaPoster
              src={playback.image}
              alt={playback.name}
              kind={playback.kind}
              tone={playback.fallbackTone}
              className="opacity-45"
              iconSize={mode === 'mini' ? 28 : 54}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050714] via-[#070A1C]/45 to-[#050714]/65" />
            {mode !== 'mini' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
                <div className="inline-flex items-center gap-2 text-xs text-[#E8B94B] font-medium mb-2">
                  {isLive ? <Radio size={14} /> : <Play size={14} />}
                  <span>{isLive ? 'معاينة بث مباشر' : 'معاينة المشغل الداخلي'}</span>
                </div>
                <p className="font-display text-xl md:text-3xl font-bold text-white max-w-xl">
                  {playback.parentTitle ? `${playback.parentTitle} · ` : ''}
                  {playback.name}
                </p>
                {subtitlesOn && !isLive && (
                  <p className="mt-6 px-4 py-1.5 rounded bg-black/75 text-sm md:text-base text-slate-100">
                    معاينة الترجمة العربية · يمكنك السحب للتقديم أو التحكم بالصوت والإضاءة
                  </p>
                )}
                {isLive && (
                  <p className="mt-2 text-sm text-slate-300/85">
                    أضف سيرفر Xtream أو قائمة M3U من الإعدادات لتشغيل قنواتك الفعلية
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Loading / Buffering overlay */}
      {buffering && !streamError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 pointer-events-none">
          <div className="px-4 py-2 rounded-lg bg-[#070A1C]/90 border border-[#C9A24B]/35 text-sm text-white">
            جارٍ تحميل البث...
          </div>
        </div>
      )}

      {/* Error overlay */}
      {streamError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#070A1C]/92 p-6 text-center gap-4 z-20">
          <p className="text-sm md:text-base text-slate-100 max-w-md">{streamError}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenExternal(playback.url, playback.name)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3D7BFF] text-white text-sm font-semibold cursor-pointer"
            >
              <ExternalLink size={15} />
              مشغل خارجي
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#151A3A] text-slate-200 border border-[#C9A24B]/35 text-sm cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Gesture HUD indicator */}
      {hudText && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-5 py-2.5 rounded-xl bg-[#070A1C]/90 border border-[#C9A24B]/50 text-white text-base font-semibold font-tabular pointer-events-none">
          {hudText}
        </div>
      )}

      {/* Auto-next episode prompt */}
      {nextCountdown !== null && hasNextEpisode && mode !== 'mini' && (
        <div className="absolute bottom-24 left-6 z-30 p-4 rounded-xl bg-[#121736]/95 border border-[#C9A24B]/45 flex items-center gap-4 shadow-xl">
          <div className="text-right">
            <p className="text-xs text-[#E8B94B]">الحلقة التالية تلقائياً خلال {nextCountdown} ث</p>
            <p className="text-sm font-semibold text-white">
              {playback.episodeQueue?.[(playback.episodeIndex ?? 0) + 1]?.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setNextCountdown(null);
              onNextEpisode?.();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3D7BFF] text-white text-xs font-semibold cursor-pointer"
          >
            <SkipForward size={14} />
            تشغيل الآن
          </button>
          <button
            type="button"
            onClick={() => setNextCountdown(null)}
            className="px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      )}

      {/* Mini floating window chrome */}
      {mode === 'mini' && (
        <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-transparent to-black/75">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="text-xs text-slate-100 font-medium truncate max-w-[160px]">
              {playback.name}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="توسيع النافذة"
                onClick={() => onSetMode('fullscreen')}
                className="p-1.5 rounded bg-black/55 text-white hover:bg-[#3D7BFF] cursor-pointer"
              >
                <Maximize2 size={13} />
              </button>
              <button
                type="button"
                aria-label="إغلاق المشغل"
                onClick={onClose}
                className="p-1.5 rounded bg-black/55 text-white hover:bg-red-600 cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-slate-300 font-tabular">
            <span>{isLive ? 'مباشر' : formatDuration(currentTime)}</span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="p-1 rounded bg-black/55 text-white hover:bg-[#3D7BFF] cursor-pointer"
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Top Bar */}
      {mode === 'fullscreen' && showControls && (
        <div className="absolute top-0 inset-x-0 z-20 p-4 md:p-5 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg md:text-xl font-bold text-white truncate">
              {playback.parentTitle ? `${playback.parentTitle} · ` : ''}
              {playback.name}
            </h2>
            <p className="text-xs text-slate-300/80">
              {isLive
                ? 'بث مباشر · اسحب رأسياً يميناً للصوت ويساراً للإضاءة'
                : 'اسحب أفقياً للتقديم والترجيع · ورأسياً للصوت والإضاءة'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق ملء الشاشة"
            className="p-2.5 rounded-lg bg-[#151A3A]/90 border border-[#C9A24B]/35 text-white hover:bg-[#3D7BFF] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Fullscreen / Inline Controls Bar */}
      {mode !== 'mini' && (showControls || mode === 'inline') && (
        <div
          className="absolute bottom-0 inset-x-0 z-20 px-4 py-3 bg-gradient-to-t from-black/92 via-black/75 to-transparent flex flex-col gap-2.5"
          dir="ltr"
        >
          {!isLive && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-200 font-tabular w-14 text-right">
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                value={Math.min(duration || 1, currentTime)}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="مؤشر التقدم"
                className="flex-1 h-1.5 accent-[#3D7BFF] cursor-pointer"
              />
              <span className="text-xs text-slate-300 font-tabular w-14">
                {formatDuration(duration)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {!isLive && (
                <button
                  type="button"
                  onClick={() => {
                    seekTo(currentTime - 10);
                    flashHud('-10 ث');
                  }}
                  aria-label="ترجيع 10 ثوان"
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <RotateCcw size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
                className="p-2 rounded-lg bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white cursor-pointer"
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              {!isLive && (
                <button
                  type="button"
                  onClick={() => {
                    seekTo(currentTime + 10);
                    flashHud('+10 ث');
                  }}
                  aria-label="تقديم 10 ثوان"
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <RotateCw size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  setMuted(val === 0);
                }}
                aria-label="مستوى الصوت"
                className="hidden sm:block w-20 h-1 accent-[#3D7BFF] cursor-pointer"
              />
              {isLive && (
                <span className="ml-2 text-xs text-[#E8B94B] font-medium">مباشر</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!isLive && (
                <>
                  <button
                    type="button"
                    onClick={() => setSubtitlesOn((s) => !s)}
                    className={`p-2 rounded-lg text-white cursor-pointer ${
                      subtitlesOn ? 'bg-[#3D7BFF]/80' : 'bg-white/10 hover:bg-white/20'
                    }`}
                    title="الترجمة"
                    aria-label="الترجمة"
                  >
                    <Subtitles size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={cycleSpeed}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white font-tabular cursor-pointer"
                  >
                    {SPEEDS[speedIdx]}x
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setCover((c) => !c)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer whitespace-nowrap"
              >
                {cover ? 'الأصلي' : 'ملء'}
              </button>
              <button
                type="button"
                onClick={toggleSystemPip}
                title="نافذة عائمة"
                aria-label="نافذة عائمة"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <PictureInPicture2 size={15} />
              </button>
              <button
                type="button"
                onClick={() => onOpenExternal(playback.url, playback.name)}
                title="مشغل خارجي"
                aria-label="مشغل خارجي"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <ExternalLink size={15} />
              </button>
              <button
                type="button"
                onClick={() => onSetMode(mode === 'fullscreen' ? 'inline' : 'fullscreen')}
                title={mode === 'fullscreen' ? 'تصغير' : 'ملء الشاشة'}
                aria-label={mode === 'fullscreen' ? 'تصغير' : 'ملء الشاشة'}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {mode === 'fullscreen' ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
