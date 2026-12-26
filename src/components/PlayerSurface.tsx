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
  Check,
  Search,
  Upload,
  Sparkles,
  AudioLines,
  Loader2,
  Moon,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  Lock,
  Unlock,
  ListVideo,
} from 'lucide-react';
import type { ActivePlayback, AspectMode, BufferProfile, SubtitleCue, SubtitleMode } from '../types';
import { formatDuration } from '../utils/format';
import { DEMO_SOURCE_CUES, findActiveCue, parseSubtitles } from '../utils/subtitles';
import { MediaPoster } from './MediaPoster';

interface PlayerSurfaceProps {
  playback: ActivePlayback;
  mode: 'inline' | 'fullscreen' | 'mini';
  bufferProfile: BufferProfile;
  autoNextEpisode: boolean;
  aspectMode?: AspectMode;
  preferredSubtitleMode?: SubtitleMode;
  preferredAudioLang?: string;
  onChangeAspectMode?: (mode: AspectMode) => void;
  onChangeSubtitlePref?: (mode: SubtitleMode) => void;
  onChangeAudioPref?: (lang: string) => void;
  onSwitchLiveChannel?: (dir: -1 | 1) => void;
  onProgress: (url: string, posSec: number, durSec: number) => void;
  onComplete: (playback: ActivePlayback) => void;
  onNextEpisode?: () => void;
  onSelectEpisode?: (episodeIndex: number) => void;
  onSetMode: (mode: 'inline' | 'fullscreen' | 'mini') => void;
  onOpenExternal: (url: string, title: string) => void;
  onClose: () => void;
}

interface AudioTrackOption {
  id: number;
  label: string;
  lang?: string;
}

interface OnlineSubResult {
  id: string;
  title: string;
  language: string;
  format: string;
  downloadUrl: string;
  pageUrl: string;
}

const SPEEDS = [1, 1.25, 1.5, 2];
const SLEEP_OPTIONS = [0, 15, 30, 60, 90];
const ASPECT_LABELS: Record<AspectMode, string> = {
  contain: 'طبيعي',
  cover: 'ملء',
  fill: 'تمديد',
};
const ASPECT_ORDER: AspectMode[] = ['contain', 'cover', 'fill'];

interface QualityOption {
  index: number;
  label: string;
}

function formatAudioTrackLabel(name: string, lang: string | undefined, idx: number): string {
  const l = `${name} ${lang || ''}`.toLowerCase();
  if (/^(ar|ara|arabic)|عربي|العربية/.test(l) || l.includes('arabic') || l.includes('ara')) {
    return name && !/^track/i.test(name) ? `تعليق عربي (${name})` : 'تعليق عربي';
  }
  if (/^(en|eng|english)|إنجليزي/.test(l) || l.includes('english') || l.includes('eng')) {
    return name && !/^track/i.test(name) ? `تعليق إنجليزي (${name})` : 'تعليق إنجليزي';
  }
  if (/^(fr|fra|french)|فرنسي/.test(l) || l.includes('french')) {
    return 'تعليق فرنسي';
  }
  if (/^(es|spa|spanish)|إسباني/.test(l) || l.includes('spanish')) {
    return 'تعليق إسباني';
  }
  return name || `مسار صوتي ${idx + 1}`;
}

export function PlayerSurface({
  playback,
  mode,
  bufferProfile,
  autoNextEpisode,
  aspectMode: aspectProp,
  preferredSubtitleMode,
  preferredAudioLang,
  onChangeAspectMode,
  onChangeSubtitlePref,
  onChangeAudioPref,
  onSwitchLiveChannel,
  onProgress,
  onComplete,
  onNextEpisode,
  onSelectEpisode,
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
  const [localAspect, setLocalAspect] = useState<AspectMode>(aspectProp || 'contain');
  const aspectMode: AspectMode = aspectProp || localAspect;

  // Floating menu state: 'subtitles' | 'audio' | 'quality' | 'sleep' | 'episodes' | null
  const [openMenu, setOpenMenu] = useState<'subtitles' | 'audio' | 'quality' | 'sleep' | 'episodes' | null>(null);

  // Mobile touch lock (prevents accidental taps while watching)
  const [screenLocked, setScreenLocked] = useState(false);

  // Quality levels (from HLS)
  const [qualityLevels, setQualityLevels] = useState<QualityOption[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1); // -1 = auto

  // Sleep timer (minutes selected, remaining seconds countdown)
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [sleepTriggered, setSleepTriggered] = useState(false);

  // Subtitle state
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>(preferredSubtitleMode || 'off');
  const [sourceCues, setSourceCues] = useState<SubtitleCue[]>([]);
  const [translatedCues, setTranslatedCues] = useState<SubtitleCue[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [subNotice, setSubNotice] = useState<string | null>(null);
  const [onlineQuery, setOnlineQuery] = useState(playback.parentTitle || playback.name);
  const [onlineResults, setOnlineResults] = useState<OnlineSubResult[]>([]);

  // Audio / Commentary tracks state
  const [audioTracks, setAudioTracks] = useState<AudioTrackOption[]>(
    isDemo
      ? [
          { id: 0, label: 'تعليق عربي', lang: 'ar' },
          { id: 1, label: 'تعليق إنجليزي', lang: 'en' },
        ]
      : []
  );
  const [activeAudioTrackId, setActiveAudioTrackId] = useState<number>(0);

  const [currentTime, setCurrentTime] = useState(playback.startSec || 0);
  const [duration, setDuration] = useState(isLive ? 0 : playback.durationSec || 0);
  const [buffering, setBuffering] = useState(!isDemo);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [hudText, setHudText] = useState<string | null>(null);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const currentTimeRef = useRef<number>(playback.startSec || 0);
  const playingRef = useRef<boolean>(true);
  const mutedRef = useRef<boolean>(false);
  const volumeRef = useRef<number>(0.85);
  const brightnessRef = useRef<number>(1);
  currentTimeRef.current = currentTime;
  playingRef.current = playing;
  mutedRef.current = muted;
  volumeRef.current = volume;
  brightnessRef.current = brightness;

  // Draggable mini-player position
  const [miniPos, setMiniPos] = useState<{ x: number; y: number }>(() => ({
    x: 20,
    y: typeof window !== 'undefined' ? Math.max(20, window.innerHeight - 190) : 500,
  }));
  const dragMiniRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  // Gesture swipe state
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
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  const flashHud = useCallback((msg: string) => {
    setHudText(msg);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => setHudText(null), 1100);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideBarTimerRef.current) clearTimeout(hideBarTimerRef.current);
    hideBarTimerRef.current = setTimeout(() => {
      if (mode === 'fullscreen' && !openMenu) setShowControls(false);
    }, 4000);
  }, [mode, openMenu]);

  // Reset state when switching stream URL
  useEffect(() => {
    setCurrentTime(playback.startSec || 0);
    setDuration(isLive ? 0 : playback.durationSec || 0);
    setStreamError(null);
    setPlaying(true);
    setSpeedIdx(0);
    setNextCountdown(null);
    setOpenMenu(null);
    setSubtitleMode(preferredSubtitleMode || 'off');
    setSourceCues([]);
    setTranslatedCues([]);
    setSubNotice(null);
    setOnlineQuery(playback.parentTitle || playback.name);
    setOnlineResults([]);
    setQualityLevels([]);
    setSelectedLevel(-1);
    setSleepTriggered(false);
    setAudioTracks(
      isDemo
        ? [
            { id: 0, label: 'تعليق عربي', lang: 'ar' },
            { id: 1, label: 'تعليق إنجليزي', lang: 'en' },
          ]
        : []
    );
    setActiveAudioTrackId(
      isDemo && preferredAudioLang === 'en' ? 1 : 0
    );
    lastSavedRef.current = playback.startSec || 0;
  }, [playback.url, playback.startSec, playback.durationSec, playback.parentTitle, playback.name, isLive, isDemo, preferredSubtitleMode, preferredAudioLang]);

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
      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (playback.startSec > 0 && !isLive) {
          video.currentTime = playback.startSec;
        }
        if (Array.isArray(data.levels) && data.levels.length > 0) {
          const opts: QualityOption[] = data.levels
            .map((lvl, idx) => ({
              index: idx,
              label: lvl.height ? `${lvl.height}p` : `جودة ${idx + 1}`,
            }))
            .sort((a, b) => parseInt(b.label, 10) - parseInt(a.label, 10));
          setQualityLevels(opts);
        }
        video.play().catch(() => setPlaying(false));
        setBuffering(false);
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        const tracks = hls.audioTracks || [];
        if (tracks.length > 0) {
          setAudioTracks(
            tracks.map((tr, i) => ({
              id: i,
              label: formatAudioTrackLabel(tr.name || '', tr.lang, i),
              lang: tr.lang,
            }))
          );
          if (preferredAudioLang) {
            const matchedIdx = tracks.findIndex((t) =>
              `${t.lang || ''} ${t.name || ''}`.toLowerCase().includes(preferredAudioLang.toLowerCase())
            );
            if (matchedIdx >= 0) {
              hls.audioTrack = matchedIdx;
              setActiveAudioTrackId(matchedIdx);
              return;
            }
          }
          setActiveAudioTrackId(hls.audioTrack >= 0 ? hls.audioTrack : 0);
        }
      });
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_evt, data) => {
        if (typeof data.id === 'number') setActiveAudioTrackId(data.id);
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
  }, [playback.url, playback.startSec, isDemo, isLive, bufferProfile, preferredAudioLang]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
      setSleepRemainingSec(null);
      setSleepMinutes(0);
      setPlaying(false);
      setSleepTriggered(true);
      flashHud('انتهى مؤقت النوم — تم الإيقاف');
      return;
    }
    const timer = setTimeout(
      () => setSleepRemainingSec((s) => (s === null ? null : s - 1)),
      1000
    );
    return () => clearTimeout(timer);
  }, [sleepRemainingSec, flashHud]);

  const handleSetSleepTimer = (minutes: number) => {
    setSleepMinutes(minutes);
    setSleepTriggered(false);
    if (minutes <= 0) {
      setSleepRemainingSec(null);
      flashHud('تم إلغاء مؤقت النوم');
    } else {
      setSleepRemainingSec(minutes * 60);
      flashHud(`مؤقت النوم: ${minutes} دقيقة`);
    }
    setOpenMenu(null);
  };

  const handleCycleAspect = () => {
    const idx = ASPECT_ORDER.indexOf(aspectMode);
    const next = ASPECT_ORDER[(idx + 1) % ASPECT_ORDER.length];
    setLocalAspect(next);
    onChangeAspectMode?.(next);
    flashHud(`الأبعاد: ${ASPECT_LABELS[next]}`);
  };

  const handleSelectQuality = (levelIndex: number, label: string) => {
    setSelectedLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    flashHud(`الجودة: ${label}`);
    setOpenMenu(null);
  };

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

  // Demo broadcast playback progression timer
  useEffect(() => {
    if (!isDemo || !playing) return;
    const rate = SPEEDS[speedIdx];
    const interval = setInterval(() => {
      if (isLive) {
        const nextLive = currentTimeRef.current + 1;
        currentTimeRef.current = nextLive;
        setCurrentTime(nextLive);
      } else {
        const next = currentTimeRef.current + rate;
        const dur = duration || playback.durationSec || 600;
        const clamped = next >= dur ? dur : next;
        currentTimeRef.current = clamped;
        setCurrentTime(clamped);
        if (Math.abs(clamped - lastSavedRef.current) >= 4) {
          lastSavedRef.current = clamped;
          onProgress(playback.url, Math.floor(clamped), dur);
        }
        if (next >= dur) {
          onComplete(playback);
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isDemo, playing, speedIdx, isLive, duration, playback, onProgress, onComplete]);

  // Auto-next episode countdown
  const hasNextEpisode = Boolean(
    autoNextEpisode &&
      playback.episodeQueue &&
      typeof playback.episodeIndex === 'number' &&
      playback.episodeIndex + 1 < playback.episodeQueue.length
  );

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

  // Smart TV & Keyboard shortcuts inside PlayerSurface (fullscreen or inline)
  useEffect(() => {
    if (mode === 'mini') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (mode !== 'fullscreen' && !['m', 'M'].includes(e.key)) return;

      if (e.key === ' ' || e.key === 'k' || e.key === 'K' || e.key === 'MediaPlayPause') {
        e.preventDefault();
        const nextPlaying = !playingRef.current;
        playingRef.current = nextPlaying;
        setPlaying(nextPlaying);
        flashHud(nextPlaying ? 'تشغيل' : 'إيقاف مؤقت');
        revealControls();
      } else if (e.key === 'MediaPlay') {
        playingRef.current = true;
        setPlaying(true);
        flashHud('تشغيل');
        revealControls();
      } else if (e.key === 'MediaPause') {
        playingRef.current = false;
        setPlaying(false);
        flashHud('إيقاف مؤقت');
        revealControls();
      } else if (e.key === 'ChannelUp' && isLive && onSwitchLiveChannel) {
        e.preventDefault();
        onSwitchLiveChannel(-1);
        revealControls();
      } else if (e.key === 'ChannelDown' && isLive && onSwitchLiveChannel) {
        e.preventDefault();
        onSwitchLiveChannel(1);
        revealControls();
      } else if (e.key === 'm' || e.key === 'M') {
        const nextMuted = !mutedRef.current;
        mutedRef.current = nextMuted;
        setMuted(nextMuted);
        flashHud(nextMuted ? 'كتم الصوت' : 'تشغيل الصوت');
      } else if (e.key === 'f' || e.key === 'F') {
        onSetMode(mode === 'fullscreen' ? 'inline' : 'fullscreen');
      } else if (e.key === 'ArrowRight' && !isLive) {
        e.preventDefault();
        seekTo(currentTime + 10);
        flashHud('+10 ث');
        revealControls();
      } else if (e.key === 'ArrowLeft' && !isLive) {
        e.preventDefault();
        seekTo(currentTime - 10);
        flashHud('-10 ث');
        revealControls();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (isLive && onSwitchLiveChannel) {
          onSwitchLiveChannel(-1);
        } else {
          const nv = Math.min(1, volumeRef.current + 0.1);
          volumeRef.current = nv;
          mutedRef.current = false;
          setVolume(nv);
          setMuted(false);
          flashHud(`الصوت ${Math.round(nv * 100)}%`);
        }
        revealControls();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (isLive && onSwitchLiveChannel) {
          onSwitchLiveChannel(1);
        } else {
          const nv = Math.max(0, volumeRef.current - 0.1);
          volumeRef.current = nv;
          mutedRef.current = nv === 0;
          setVolume(nv);
          setMuted(nv === 0);
          flashHud(`الصوت ${Math.round(nv * 100)}%`);
        }
        revealControls();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isLive, currentTime, seekTo, onSetMode, onSwitchLiveChannel, flashHud, revealControls]);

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

  // Subtitle handlers
  const translateCuesToArabic = async (cuesToTranslate: SubtitleCue[]) => {
    setSubLoading(true);
    setSubNotice('جارٍ ترجمة الحوار إلى العربية بالذكاء الاصطناعي...');
    try {
      const batch = cuesToTranslate.slice(0, 60);
      const res = await fetch('/api/translate-subtitles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cues: batch.map((c) => ({ index: c.index, text: c.text })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        translations?: { index: number; text: string }[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.translations)) {
        setSubNotice(data.error || 'تعذر تشغيل الترجمة بالذكاء الاصطناعي حالياً.');
        setSubtitleMode('off');
        return;
      }
      const map = new Map<number, string>();
      for (const t of data.translations) map.set(t.index, t.text);
      const merged = batch.map((c) => ({ ...c, text: map.get(c.index) || c.text }));
      setTranslatedCues(merged);
      setSubtitleMode('ai');
      setSubNotice(`تمت ترجمة ${merged.length} سطر إلى العربية`);
    } catch {
      setSubNotice('تعذر الاتصال بخدمة الترجمة الذكية.');
      setSubtitleMode('off');
    } finally {
      setSubLoading(false);
    }
  };

  const handleSelectAiSubtitles = () => {
    setSubtitleMode('ai');
    if (translatedCues.length > 0) {
      setSubNotice('الترجمة العربية (AI) مفعّلة');
      return;
    }
    if (sourceCues.length > 0) {
      translateCuesToArabic(sourceCues);
      return;
    }
    if (isDemo) {
      setSourceCues(DEMO_SOURCE_CUES);
      translateCuesToArabic(DEMO_SOURCE_CUES);
      return;
    }
    setSubNotice('ارفع ملف ترجمة SRT أو VTT أولاً ليقوم الذكاء الاصطناعي بترجمته إلى العربية.');
  };

  const handleUploadSubtitleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseSubtitles(text);
      if (parsed.length === 0) {
        setSubNotice('الملف لا يحتوي على أسطر ترجمة صالحة (SRT/VTT).');
        return;
      }
      setSourceCues(parsed);
      setTranslatedCues([]);
      if (subtitleMode === 'ai') {
        translateCuesToArabic(parsed);
      } else {
        setSubtitleMode('online');
        setSubNotice(`تم تحميل ${parsed.length} سطر ترجمة من ${file.name}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSearchOnlineSubtitles = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = onlineQuery.trim();
    if (!q) return;
    setSubLoading(true);
    setSubNotice(null);
    try {
      const res = await fetch(`/api/subtitles/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { results?: OnlineSubResult[]; note?: string; error?: string };
      setOnlineResults(Array.isArray(data.results) ? data.results : []);
      if (data.note) setSubNotice(data.note);
      else if (data.error) setSubNotice(data.error);
    } catch {
      setSubNotice('تعذر البحث عن ملفات الترجمة الآن. يمكنك رفع ملف SRT أو VTT مباشرة.');
    } finally {
      setSubLoading(false);
    }
  };

  const handleSelectAudioTrack = (trackId: number, label: string, lang?: string) => {
    setMuted(false);
    setActiveAudioTrackId(trackId);
    if (hlsRef.current && hlsRef.current.audioTracks.length > trackId) {
      hlsRef.current.audioTrack = trackId;
    }
    if (lang) onChangeAudioPref?.(lang);
    flashHud(label);
    setOpenMenu(null);
  };

  // Current active subtitle line to display over the video
  const activeSubtitleText = (() => {
    if (subtitleMode === 'off') return '';
    const activeList =
      subtitleMode === 'ai'
        ? translatedCues
        : sourceCues;
    if (activeList.length === 0) return '';
    const lookupTime = isDemo ? currentTime % 42 : currentTime;
    return findActiveCue(activeList, lookupTime)?.text || '';
  })();

  // Pointer gesture handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'mini') return;
    if ((e.target as HTMLElement).closest('button, input, label, form, [data-player-menu]')) return;
    if (openMenu) {
      setOpenMenu(null);
      return;
    }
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
    const dy = e.clientY - g.sy;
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
          const nv = Math.max(0, Math.min(1, volumeRef.current + step));
          volumeRef.current = nv;
          mutedRef.current = nv === 0;
          setVolume(nv);
          setMuted(nv === 0);
          flashHud(`الصوت ${Math.round(nv * 100)}%`);
        } else {
          const nb = Math.max(0.25, Math.min(1.25, brightnessRef.current + step));
          brightnessRef.current = nb;
          setBrightness(nb);
          flashHud(`الإضاءة ${Math.round(Math.min(100, nb * 100))}%`);
        }
        g.ly = e.clientY;
      }
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;
    if (g.mode === 'seek') {
      seekTo(g.targetTime);
    } else if (!g.moved) {
      if (mode === 'inline') {
        onSetMode('fullscreen');
        return;
      }
      // Double-tap left/right to seek ±10s on Android phones/tablets
      if (!isLive && e.pointerType === 'touch') {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const side: 'left' | 'right' = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
          const nowTs = Date.now();
          const last = lastTapRef.current;
          if (last && last.side === side && nowTs - last.time < 320) {
            lastTapRef.current = null;
            const delta = side === 'right' ? 10 : -10;
            seekTo(currentTimeRef.current + delta);
            flashHud(delta > 0 ? '+10 ث' : '-10 ث');
            revealControls();
            return;
          }
          lastTapRef.current = { time: nowTs, side };
        }
      }
      revealControls();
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
    if (d && !d.moved) onSetMode('fullscreen');
  };

  const wrapperClass =
    mode === 'fullscreen'
      ? 'fixed inset-0 z-50 bg-black flex flex-col select-none'
      : mode === 'mini'
      ? 'fixed z-40 w-[280px] h-[166px] rounded-xl overflow-hidden bg-black border border-[#38BDF8] shadow-2xl cursor-move select-none'
      : 'relative w-full aspect-video rounded-xl overflow-hidden bg-black select-none';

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
            className={`w-full h-full ${
              aspectMode === 'cover'
                ? 'object-cover'
                : aspectMode === 'fill'
                  ? 'object-fill'
                  : 'object-contain'
            }`}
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
                <div className="inline-flex items-center gap-2 text-xs text-[#F5C563] font-medium mb-2">
                  {isLive ? <Radio size={14} /> : <Play size={14} />}
                  <span>{isLive ? 'معاينة بث مباشر' : 'معاينة المشغل الداخلي'}</span>
                </div>
                <p className="font-display text-xl md:text-3xl font-bold text-white max-w-xl">
                  {playback.parentTitle ? `${playback.parentTitle} · ` : ''}
                  {playback.name}
                </p>
                {isLive && (
                  <p className="mt-2 text-xs sm:text-sm text-slate-300/85">
                    أضف سيرفر Xtream أو قائمة M3U أو Stalker لتشغيل قنواتك الفعلية
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Synced High-Contrast Arabic Subtitle Overlay */}
      {mode !== 'mini' && activeSubtitleText && (
        <div
          dir="auto"
          className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 max-w-[88%] px-5 py-2 rounded-xl bg-black/78 border border-white/10 text-center text-base md:text-xl font-bold text-[#FFE066] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] pointer-events-none"
        >
          {activeSubtitleText}
        </div>
      )}

      {/* Floating Subtitles Menu ("الترجمة") matching Screenshot 7 */}
      {mode !== 'mini' && openMenu === 'subtitles' && (
        <div
          dir="rtl"
          data-player-menu
          className="absolute left-4 bottom-20 z-40 w-[290px] sm:w-[320px] max-h-[70%] overflow-y-auto rounded-2xl bg-[#071526]/95 backdrop-blur-md border border-[#38BDF8]/40 shadow-[0_14px_40px_rgba(0,0,0,0.75)] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#F5C563] text-center flex-1">
              الترجمة
            </h3>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="إغلاق قائمة الترجمة"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {/* Option 1: AI Arabic Translation */}
            <button
              type="button"
              onClick={() => {
                handleSelectAiSubtitles();
                onChangeSubtitlePref?.('ai');
              }}
              className={`w-full px-4 py-3 rounded-xl border text-right text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                subtitleMode === 'ai'
                  ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                  : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles size={15} className="text-[#5EEAD4]" />
                <span>ترجمة عربية (AI)</span>
              </span>
              {subLoading && subtitleMode === 'ai' ? (
                <Loader2 size={15} className="animate-spin text-[#5EEAD4]" />
              ) : subtitleMode === 'ai' ? (
                <Check size={16} className="text-[#5EEAD4]" />
              ) : null}
            </button>

            {/* Option 2: Online Subtitles */}
            <button
              type="button"
              onClick={() => {
                setSubtitleMode('online');
                onChangeSubtitlePref?.('online');
                if (onlineResults.length === 0) handleSearchOnlineSubtitles();
              }}
              className={`w-full px-4 py-3 rounded-xl border text-right text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                subtitleMode === 'online'
                  ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                  : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <Search size={15} className="text-[#38BDF8]" />
                <span>ترجمة من الإنترنت</span>
              </span>
              {subtitleMode === 'online' && <Check size={16} className="text-[#5EEAD4]" />}
            </button>

            {/* Option 3: Off */}
            <button
              type="button"
              onClick={() => {
                setSubtitleMode('off');
                onChangeSubtitlePref?.('off');
                setSubNotice(null);
              }}
              className={`w-full px-4 py-3 rounded-xl border text-right text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                subtitleMode === 'off'
                  ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                  : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
              }`}
            >
              <span>بدون ترجمة</span>
              {subtitleMode === 'off' && <Check size={16} className="text-[#5EEAD4]" />}
            </button>
          </div>

          {/* Direct SRT/VTT upload (always handy for AI translation or local playback) */}
          <label className="w-full py-2.5 px-3 rounded-xl bg-[#0D213A] border border-dashed border-[#38BDF8]/45 hover:border-[#38BDF8] text-xs font-semibold text-[#7DD3FC] flex items-center justify-center gap-2 cursor-pointer">
            <Upload size={14} />
            <span>رفع ملف ترجمة (SRT / VTT)</span>
            <input type="file" accept=".srt,.vtt,.txt" onChange={handleUploadSubtitleFile} className="sr-only" />
          </label>

          {/* Online subtitle search box */}
          {subtitleMode === 'online' && (
            <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
              <form onSubmit={handleSearchOnlineSubtitles} className="flex gap-1.5">
                <input
                  type="search"
                  value={onlineQuery}
                  onChange={(e) => setOnlineQuery(e.target.value)}
                  placeholder="اسم الفيلم أو المسلسل..."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#050E1C] border border-white/15 outline-none text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={subLoading}
                  className="px-3 py-1.5 rounded-lg bg-[#0891B2] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  بحث
                </button>
              </form>
              {onlineResults.length > 0 && (
                <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                  {onlineResults.map((r) => (
                    <a
                      key={r.id}
                      href={r.pageUrl || r.downloadUrl || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-2 rounded-lg bg-[#0B1C30] hover:bg-[#122B4A] border border-white/10 text-[11px] text-slate-200 flex items-center justify-between gap-2"
                    >
                      <span dir="auto" className="truncate">{r.title}</span>
                      <span className="text-[#5EEAD4] uppercase shrink-0">{r.format}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {subNotice && (
            <p className="text-[11px] text-slate-200/90 leading-relaxed bg-black/35 rounded-lg p-2 border border-white/10">
              {subNotice}
            </p>
          )}
        </div>
      )}

      {/* Floating Audio Track / Commentary Menu ("الصوت") matching Screenshot 8 */}
      {mode !== 'mini' && openMenu === 'audio' && (
        <div
          dir="rtl"
          data-player-menu
          className="absolute right-4 bottom-20 z-40 w-[260px] rounded-2xl bg-[#071526]/95 backdrop-blur-md border border-[#38BDF8]/40 shadow-[0_14px_40px_rgba(0,0,0,0.75)] p-4 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#F5C563] text-center flex-1">
              الصوت
            </h3>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="إغلاق قائمة الصوت"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {audioTracks.length > 0 ? (
              audioTracks.map((tr) => {
                const active = !muted && activeAudioTrackId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => handleSelectAudioTrack(tr.id, tr.label, tr.lang)}
                    className={`w-full px-4 py-3 rounded-xl border text-right text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                        : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
                    }`}
                  >
                    <span>{tr.label}</span>
                    {active && <Check size={16} className="text-[#5EEAD4]" />}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2.5 rounded-xl bg-[#0B1C30] border border-white/10 text-xs text-slate-300">
                هذا البث يحتوي على مسار صوتي واحد فقط.
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !mutedRef.current;
                mutedRef.current = next;
                setMuted(next);
                flashHud(next ? 'تم كتم الصوت' : 'تم تشغيل الصوت');
              }}
              className={`w-full px-4 py-3 rounded-xl border text-right text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                muted
                  ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                  : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
              }`}
            >
              <span>صامت</span>
              {muted && <Check size={16} className="text-[#5EEAD4]" />}
            </button>
          </div>
        </div>
      )}

      {/* Floating Quality Picker Menu */}
      {mode !== 'mini' && openMenu === 'quality' && (
        <div
          dir="rtl"
          data-player-menu
          className="absolute right-4 bottom-20 z-40 w-[220px] rounded-2xl bg-[#071526]/95 backdrop-blur-md border border-[#38BDF8]/40 shadow-[0_14px_40px_rgba(0,0,0,0.75)] p-4 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#F5C563] text-center flex-1">
              جودة البث
            </h3>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="إغلاق قائمة الجودة"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleSelectQuality(-1, 'تلقائي')}
            className={`w-full px-4 py-2.5 rounded-xl border text-right text-sm font-bold flex items-center justify-between cursor-pointer ${
              selectedLevel === -1
                ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
            }`}
          >
            <span>تلقائي (حسب السرعة)</span>
            {selectedLevel === -1 && <Check size={15} className="text-[#5EEAD4]" />}
          </button>
          {qualityLevels.map((q) => (
            <button
              key={q.index}
              type="button"
              onClick={() => handleSelectQuality(q.index, q.label)}
              className={`w-full px-4 py-2.5 rounded-xl border text-right text-sm font-bold font-tabular flex items-center justify-between cursor-pointer ${
                selectedLevel === q.index
                  ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                  : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#38BDF8]/50'
              }`}
            >
              <span>{q.label}</span>
              {selectedLevel === q.index && <Check size={15} className="text-[#5EEAD4]" />}
            </button>
          ))}
        </div>
      )}

      {/* Floating Sleep Timer Menu */}
      {mode !== 'mini' && openMenu === 'sleep' && (
        <div
          dir="rtl"
          data-player-menu
          className="absolute right-4 bottom-20 z-40 w-[230px] rounded-2xl bg-[#071526]/95 backdrop-blur-md border border-[#F5C563]/40 shadow-[0_14px_40px_rgba(0,0,0,0.75)] p-4 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#F5C563] text-center flex-1">
              مؤقت النوم
            </h3>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="إغلاق مؤقت النوم"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          {SLEEP_OPTIONS.map((m) => {
            const active = sleepMinutes === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleSetSleepTimer(m)}
                className={`w-full px-4 py-2.5 rounded-xl border text-right text-sm font-bold flex items-center justify-between cursor-pointer ${
                  active
                    ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                    : 'bg-[#0B1C30] border-white/12 text-white hover:border-[#F5C563]/50'
                }`}
              >
                <span>{m === 0 ? 'إيقاف المؤقت' : `بعد ${m} دقيقة`}</span>
                {active && <Check size={15} className="text-[#5EEAD4]" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Sleep Timer Ended Banner */}
      {sleepTriggered && mode !== 'mini' && (
        <div
          dir="rtl"
          className="absolute inset-0 z-30 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-5 text-center"
        >
          <Moon size={32} className="text-[#F5C563]" />
          <p className="font-display text-lg font-bold text-white">انتهى مؤقت النوم وتم إيقاف التشغيل</p>
          <button
            type="button"
            onClick={() => {
              setSleepTriggered(false);
              setPlaying(true);
            }}
            className="px-5 py-2 rounded-xl bg-[#2DD4BF] text-[#041824] font-bold text-sm cursor-pointer"
          >
            استكمال المشاهدة
          </button>
        </div>
      )}

      {/* Loading / Buffering overlay */}
      {buffering && !streamError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 pointer-events-none">
          <div className="px-4 py-2 rounded-lg bg-[#070A1C]/90 border border-[#38BDF8]/40 text-sm text-white">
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2DD4BF] text-[#041824] text-sm font-bold cursor-pointer"
            >
              <ExternalLink size={15} />
              مشغل خارجي
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#151A3A] text-slate-200 border border-white/20 text-sm cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Gesture HUD indicator */}
      {hudText && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-5 py-2.5 rounded-xl bg-[#070A1C]/90 border border-[#38BDF8]/50 text-white text-base font-semibold font-tabular pointer-events-none">
          {hudText}
        </div>
      )}

      {/* Auto-next episode prompt */}
      {nextCountdown !== null && hasNextEpisode && mode !== 'mini' && (
        <div className="absolute bottom-24 left-6 z-30 p-4 rounded-xl bg-[#121736]/95 border border-[#F5C563]/45 flex items-center gap-4 shadow-xl">
          <div className="text-right">
            <p className="text-xs text-[#F5C563]">الحلقة التالية تلقائياً خلال {nextCountdown} ث</p>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2DD4BF] text-[#041824] text-xs font-bold cursor-pointer"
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
                className="p-1.5 rounded bg-black/55 text-white hover:bg-[#0891B2] cursor-pointer"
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
              className="p-1 rounded bg-black/55 text-white hover:bg-[#0891B2] cursor-pointer"
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </div>
        </div>
      )}

      {/* Screen Touch Lock Shield (prevents accidental taps on mobile) */}
      {mode === 'fullscreen' && screenLocked && (
        <div
          dir="rtl"
          className="absolute inset-0 z-50 flex items-start justify-end p-5"
          style={{
            paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
            paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
            paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setScreenLocked(false);
              flashHud('تم فك قفل الشاشة');
              revealControls();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/75 backdrop-blur-md border border-[#F5C563]/75 text-[#F5C563] text-xs font-extrabold shadow-2xl cursor-pointer hover:bg-black/90"
          >
            <Unlock size={15} />
            <span>الشاشة مقفلة · اضغط للفتح</span>
          </button>
        </div>
      )}

      {/* Quick Episodes Drawer inside Player (switch episodes without closing video) */}
      {mode !== 'mini' && !screenLocked && openMenu === 'episodes' && playback.episodeQueue && playback.episodeQueue.length > 0 && (
        <div
          dir="rtl"
          data-player-menu
          className="absolute right-4 top-20 bottom-24 z-40 w-[290px] sm:w-[320px] rounded-2xl bg-[#071526]/95 backdrop-blur-md border border-[#38BDF8]/40 shadow-[0_14px_40px_rgba(0,0,0,0.8)] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-[#F5C563] flex items-center gap-2">
              <ListVideo size={17} />
              <span>الحلقات ({playback.episodeQueue.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="إغلاق قائمة الحلقات"
              className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
            {playback.episodeQueue.map((ep, idx) => {
              const active = playback.episodeIndex === idx;
              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => {
                    onSelectEpisode?.(idx);
                    setOpenMenu(null);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0E3140] border-[#2DD4BF] text-[#5EEAD4]'
                      : 'bg-[#0B1C30] border-white/10 text-white hover:border-[#F5C563]/55'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#F5C563]">
                      موسم {ep.season} · حلقة {ep.number}
                    </p>
                    <p dir="auto" className="text-xs font-semibold truncate mt-0.5">
                      {ep.title}
                    </p>
                  </div>
                  {active && <Play size={14} className="fill-[#5EEAD4] text-[#5EEAD4] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Top Bar with live EPG overlay & Channel Switcher */}
      {mode === 'fullscreen' && showControls && !screenLocked && (
        <div
          className="absolute top-0 inset-x-0 z-20 p-4 md:p-5 bg-gradient-to-b from-black/88 via-black/55 to-transparent flex items-start justify-between gap-4"
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingRight: 'max(1rem, env(safe-area-inset-right))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          }}
        >
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg md:text-xl font-bold text-white truncate">
              {playback.parentTitle ? `${playback.parentTitle} · ` : ''}
              {playback.name}
            </h2>
            {isLive && playback.epg && playback.epg[0] ? (
              <div className="mt-1.5 max-w-md flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs text-[#F5C563] font-semibold">
                  <span className="truncate">الآن: {playback.epg[0].title}</span>
                  <span className="text-slate-300/80 font-tabular shrink-0">
                    ({playback.epg[0].startTime} - {playback.epg[0].endTime})
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#2DD4BF] rounded-full"
                    style={{ width: `${Math.max(6, Math.min(100, playback.epg[0].progress))}%` }}
                  />
                </div>
                {playback.epg[1] && (
                  <p className="text-[11px] text-slate-300/85 truncate">
                    التالي: {playback.epg[1].title} • {playback.epg[1].startTime}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-300/80 mt-0.5">
                {isLive
                  ? 'بث مباشر · الأسهم ▲▼ لتبديل القناة · M للكتم · F للتكبير'
                  : 'الأسهم ◀▶ للتقديم · Space للإيقاف · M للكتم · F للتكبير'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isLive && onSwitchLiveChannel && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSwitchLiveChannel(-1)}
                  aria-label="القناة السابقة"
                  title="القناة السابقة"
                  className="p-2 rounded-lg bg-[#0C1930]/90 border border-white/20 text-white hover:border-[#F5C563] cursor-pointer"
                >
                  <ChevronUp size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchLiveChannel(1)}
                  aria-label="القناة التالية"
                  title="القناة التالية"
                  className="p-2 rounded-lg bg-[#0C1930]/90 border border-white/20 text-white hover:border-[#F5C563] cursor-pointer"
                >
                  <ChevronDown size={17} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setScreenLocked(true);
                flashHud('تم قفل اللمس');
              }}
              aria-label="قفل الشاشة ضد اللمس"
              title="قفل الشاشة ضد اللمس بالخطأ"
              className="p-2.5 rounded-lg bg-[#0C1930]/90 border border-white/25 text-white hover:border-[#F5C563] hover:text-[#F5C563] transition-colors cursor-pointer"
            >
              <Lock size={17} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق ملء الشاشة"
              className="p-2.5 rounded-lg bg-[#0C1930]/90 border border-white/25 text-white hover:bg-[#0891B2] transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen / Inline Controls Bar */}
      {mode !== 'mini' && !screenLocked && (showControls || mode === 'inline') && (
        <div
          className="absolute bottom-0 inset-x-0 z-20 px-3 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-t from-black/92 via-black/75 to-transparent flex flex-col gap-2 sm:gap-2.5"
          style={
            mode === 'fullscreen'
              ? {
                  paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                  paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
                }
              : undefined
          }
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
                className="flex-1 h-1.5 accent-[#2DD4BF] cursor-pointer"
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
                className="p-2 rounded-lg bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#041824] cursor-pointer"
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
                className="hidden sm:block w-20 h-1 accent-[#2DD4BF] cursor-pointer"
              />
              {isLive && (
                <span className="ml-2 px-2 py-0.5 rounded bg-red-600 text-[10px] text-white font-extrabold">
                  LIVE
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Quick Episodes Drawer Button (for series/anime) */}
              {playback.episodeQueue && playback.episodeQueue.length > 1 && onSelectEpisode && (
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'episodes' ? null : 'episodes'))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    openMenu === 'episodes'
                      ? 'bg-[#38BDF8] text-[#041824]'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title="قائمة الحلقات السريعة"
                >
                  <ListVideo size={14} />
                  <span className="hidden sm:inline">الحلقات</span>
                </button>
              )}

              {/* Commentary / Audio Tracks button ("الصوت") */}
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'audio' ? null : 'audio'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  openMenu === 'audio'
                    ? 'bg-[#F5C563] text-[#041824]'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title="التعليق ومسار الصوت"
              >
                <AudioLines size={14} />
                <span className="hidden sm:inline">الصوت</span>
              </button>

              {/* Subtitles / AI Translation button ("الترجمة") */}
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'subtitles' ? null : 'subtitles'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  openMenu === 'subtitles' || subtitleMode !== 'off'
                    ? 'bg-[#2DD4BF] text-[#041824]'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title="الترجمة بالذكاء الاصطناعي والإنترنت"
              >
                <Subtitles size={14} />
                <span className="hidden sm:inline">الترجمة</span>
              </button>

              {!isLive && (
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white font-tabular cursor-pointer"
                >
                  {SPEEDS[speedIdx]}x
                </button>
              )}

              {/* Quality Picker (only shown when HLS provides multiple qualities) */}
              {qualityLevels.length > 1 && (
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'quality' ? null : 'quality'))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold font-tabular cursor-pointer ${
                    openMenu === 'quality' || selectedLevel >= 0
                      ? 'bg-[#38BDF8] text-[#041824]'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title="جودة البث"
                >
                  <SlidersHorizontal size={13} />
                  <span className="hidden md:inline">
                    {selectedLevel >= 0
                      ? qualityLevels.find((q) => q.index === selectedLevel)?.label || 'HD'
                      : 'Auto'}
                  </span>
                </button>
              )}

              {/* Sleep Timer Button */}
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'sleep' ? null : 'sleep'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold font-tabular cursor-pointer ${
                  openMenu === 'sleep' || sleepRemainingSec !== null
                    ? 'bg-[#F5C563] text-[#041824]'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title="مؤقت النوم"
                aria-label="مؤقت النوم"
              >
                <Moon size={13} />
                {sleepRemainingSec !== null && (
                  <span className="text-[11px]">{Math.ceil(sleepRemainingSec / 60)}m</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleCycleAspect}
                title="تغيير أبعاد الصورة"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer whitespace-nowrap"
              >
                {ASPECT_LABELS[aspectMode]}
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
