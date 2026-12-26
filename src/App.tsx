import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Home, Trophy, Clock, Search, Bell } from 'lucide-react';
import { DEMO_CATALOG } from './data/catalog';
import {
  DEFAULT_RADIO_STATIONS,
  loadCustomRadioStations,
  loadRadioFavorites,
  saveCustomRadioStations,
  saveRadioFavorites,
} from './data/radio';
import type {
  ActivePlayback,
  AppPage,
  AppSettings,
  EpisodeItem,
  HistoryEntry,
  LocalAudioTrack,
  MatchItem,
  MediaItem,
  MediaKind,
  RadioStation,
  ServerConfig,
} from './types';
import {
  DEFAULT_DEMO_SERVER,
  loadActiveServerId,
  loadFavorites,
  loadHistory,
  loadMatchAlerts,
  loadPositions,
  loadServers,
  loadSettings,
  saveActiveServerId,
  saveFavorites,
  saveHistory,
  saveMatchAlerts,
  savePositions,
  saveServers,
  saveSettings,
} from './utils/storage';
import {
  applyLiveFormat,
  fetchLiveMatches,
  loadM3uServer,
  loadStalkerCatalog,
  loadXtreamCatalog,
} from './utils/iptv';
import { formatDateParam } from './utils/format';
import { TopBar } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { AddAccountView } from './components/AddAccountView';
import { RadioView } from './components/RadioView';
import { LocalAudioBar } from './components/LocalAudioBar';
import { BrowserView } from './components/BrowserView';
import { DetailsModal } from './components/DetailsModal';
import { MatchesView } from './components/MatchesView';
import { HistoryView } from './components/HistoryView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { SettingsView } from './components/SettingsView';
import { PlayerSurface } from './components/PlayerSurface';
import { ExternalPlayerModal, PinModal, ResumeModal } from './components/Modals';
import { OfflineIndicator } from './components/PWAInstallButton';
import { getServerExpiryStatus } from './utils/serverHealth';

export default function App() {
  const [servers, setServers] = useState<ServerConfig[]>(() => loadServers());
  const [activeServerId, setActiveServerId] = useState<string>(() => loadActiveServerId());

  // Open Add Account screen first when no real server has been added yet
  const [page, setPage] = useState<AppPage>(() => {
    const saved = loadServers();
    const hasRealServer = saved.some((s) => s.mode !== 'demo');
    return hasRealServer ? 'home' : 'addAccount';
  });

  const [browserKind, setBrowserKind] = useState<MediaKind>('live');
  const [browserQuery, setBrowserQuery] = useState('');
  const [browserInitialCat, setBrowserInitialCat] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [positions, setPositions] = useState<Record<string, number>>(() => loadPositions());
  const [alertIds, setAlertIds] = useState<string[]>(() => loadMatchAlerts());

  const [catalog, setCatalog] = useState<MediaItem[]>(DEMO_CATALOG);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [playback, setPlayback] = useState<ActivePlayback | null>(null);
  const [playerMode, setPlayerMode] = useState<'inline' | 'fullscreen' | 'mini'>('inline');

  // Radio & local device audio state
  const [customStations, setCustomStations] = useState<RadioStation[]>(() => loadCustomRadioStations());
  const [radioFavs, setRadioFavs] = useState<string[]>(() => loadRadioFavorites());
  const [activeRadio, setActiveRadio] = useState<RadioStation | null>(null);
  const [localAudio, setLocalAudio] = useState<LocalAudioTrack | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioBuffering, setAudioBuffering] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioVolume, setAudioVolume] = useState(0.85);
  const [audioMuted, setAudioMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const radioHlsRef = useRef<Hls | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);
  const lastLocalVideoUrlRef = useRef<string | null>(null);
  const lastLocalAudioUrlRef = useRef<string | null>(null);

  const [detailItem, setDetailItem] = useState<MediaItem | null>(null);
  const [externalTarget, setExternalTarget] = useState<{ url: string; title: string } | null>(null);
  const [resumePrompt, setResumePrompt] = useState<{
    title: string;
    savedSec: number;
    durationSec?: number;
    onResume: () => void;
    onRestart: () => void;
  } | null>(null);
  const [pinDialog, setPinDialog] = useState<{
    mode: 'create' | 'verify';
    title: string;
    onSuccess: (pin: string) => void;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [alertBanner, setAlertBanner] = useState<string | null>(null);

  const matchSnapshotRef = useRef<Map<string, string>>(new Map());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeServer = useMemo(
    () => servers.find((s) => s.id === activeServerId) || DEFAULT_DEMO_SERVER,
    [servers, activeServerId]
  );

  const allStations = useMemo(
    () => [...DEFAULT_RADIO_STATIONS, ...customStations],
    [customStations]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist changes
  useEffect(() => saveServers(servers), [servers]);
  useEffect(() => saveActiveServerId(activeServerId), [activeServerId]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveFavorites(favorites), [favorites]);
  useEffect(() => saveHistory(history), [history]);
  useEffect(() => savePositions(positions), [positions]);
  useEffect(() => saveMatchAlerts(alertIds), [alertIds]);
  useEffect(() => saveCustomRadioStations(customStations), [customStations]);
  useEffect(() => saveRadioFavorites(radioFavs), [radioFavs]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (lastLocalVideoUrlRef.current) URL.revokeObjectURL(lastLocalVideoUrlRef.current);
      if (lastLocalAudioUrlRef.current) URL.revokeObjectURL(lastLocalAudioUrlRef.current);
      if (radioHlsRef.current) {
        radioHlsRef.current.destroy();
        radioHlsRef.current = null;
      }
    };
  }, []);

  // Sync HTML5 <audio> player (with HLS.js for .m3u8 radio stations)
  const activeAudioSrc = localAudio?.url || activeRadio?.url || '';
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    if (radioHlsRef.current) {
      radioHlsRef.current.destroy();
      radioHlsRef.current = null;
    }

    if (!activeAudioSrc) {
      el.pause();
      el.removeAttribute('src');
      setAudioPlaying(false);
      setAudioBuffering(false);
      setAudioError(null);
      return;
    }

    setAudioError(null);
    setAudioBuffering(true);
    el.volume = audioVolume;
    el.muted = audioMuted;

    const isHlsAudio = /\.m3u8(\?|$)/i.test(activeAudioSrc);
    if (isHlsAudio && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      radioHlsRef.current = hls;
      hls.loadSource(activeAudioSrc);
      hls.attachMedia(el);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        el.play()
          .then(() => {
            setAudioPlaying(true);
            setAudioBuffering(false);
          })
          .catch(() => {
            setAudioPlaying(false);
            setAudioBuffering(false);
            setAudioError('اضغط تشغيل لبدء البث الإذاعي.');
          });
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setAudioBuffering(false);
          setAudioPlaying(false);
          setAudioError('تعذر تشغيل بث المحطة حالياً.');
        }
      });
      return () => {
        hls.destroy();
        if (radioHlsRef.current === hls) radioHlsRef.current = null;
      };
    }

    el.src = activeAudioSrc;
    el.play()
      .then(() => {
        setAudioPlaying(true);
        setAudioBuffering(false);
      })
      .catch(() => {
        setAudioPlaying(false);
        setAudioBuffering(false);
        setAudioError('اضغط تشغيل أو تحقق من رابط البث (قد يكون غير متاح حالياً).');
      });
  }, [activeAudioSrc]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = audioVolume;
    el.muted = audioMuted;
  }, [audioVolume, audioMuted]);

  const toggleAudioPlay = () => {
    const el = audioRef.current;
    if (!el || !activeAudioSrc) return;
    if (audioPlaying) {
      el.pause();
      setAudioPlaying(false);
    } else {
      setAudioError(null);
      el.play()
        .then(() => setAudioPlaying(true))
        .catch(() => setAudioError('تعذر تشغيل هذا الرابط حالياً.'));
    }
  };

  // Load catalog for active server
  const loadCatalogForServer = useCallback(
    async (server: ServerConfig) => {
      if (server.mode === 'demo') {
        setCatalog(DEMO_CATALOG);
        setCatalogError(null);
        setLoadingCatalog(false);
        return;
      }
      setLoadingCatalog(true);
      setCatalogError(null);
      try {
        if (server.mode === 'xt') {
          const { items, expiry } = await loadXtreamCatalog(server, settings.liveFormat);
          setCatalog(items);
          if (expiry && expiry !== server.expiry) {
            setServers((prev) => prev.map((s) => (s.id === server.id ? { ...s, expiry } : s)));
          }
        } else if (server.mode === 'stalker') {
          const items = await loadStalkerCatalog(server);
          setCatalog(items);
        } else {
          const items = await loadM3uServer(server);
          setCatalog(items);
        }
      } catch (err) {
        setCatalogError(err instanceof Error ? err.message : 'تعذر تحميل القائمة من السيرفر.');
      } finally {
        setLoadingCatalog(false);
      }
    },
    [settings.liveFormat]
  );

  useEffect(() => {
    loadCatalogForServer(activeServer);
    if (activeServer.expiry) {
      const exp = getServerExpiryStatus(activeServer.expiry);
      if (exp.status === 'soon') {
        showToast(`تنبيه: اشتراك «${activeServer.label}» ${exp.label}`);
      } else if (exp.status === 'expired') {
        showToast(`تنبيه: انتهى اشتراك «${activeServer.label}»`);
      }
    }
  }, [activeServer, loadCatalogForServer, showToast]);

  // Poll ESPN live scoreboard for subscribed match alerts
  useEffect(() => {
    if (alertIds.length === 0) return;
    let active = true;
    const poll = async () => {
      try {
        const list = await fetchLiveMatches(formatDateParam(0));
        if (!active) return;
        for (const m of list) {
          if (!alertIds.includes(m.id)) continue;
          const cur = `${m.status}:${m.homeScore}-${m.awayScore}`;
          const prev = matchSnapshotRef.current.get(m.id);
          if (prev && prev !== cur) {
            if (m.live && !prev.startsWith(m.status)) {
              setAlertBanner(`بدأت الآن: ${m.home} × ${m.away}`);
            } else if (m.done && !prev.startsWith(m.status)) {
              setAlertBanner(`انتهت: ${m.home} ${m.homeScore} - ${m.awayScore} ${m.away}`);
            } else if (!prev.endsWith(`${m.homeScore}-${m.awayScore}`)) {
              setAlertBanner(`هدف: ${m.home} ${m.homeScore} - ${m.awayScore} ${m.away}`);
            }
          }
          matchSnapshotRef.current.set(m.id, cur);
        }
      } catch {
        // Silent retry
      }
    };
    poll();
    const timer = setInterval(poll, 45000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [alertIds]);

  const recordHistory = useCallback((entry: Omit<HistoryEntry, 'updatedAt'>) => {
    setHistory((prev) => {
      const next: HistoryEntry = { ...entry, updatedAt: Date.now() };
      return [next, ...prev.filter((x) => x.url !== entry.url)].slice(0, 40);
    });
  }, []);

  const handleProgress = useCallback((url: string, posSec: number, durSec: number) => {
    setPositions((prev) => ({ ...prev, [url]: posSec }));
    setHistory((prev) =>
      prev.map((item) =>
        item.url === url ? { ...item, posSec, durSec: durSec > 0 ? durSec : item.durSec } : item
      )
    );
  }, []);

  const startPlayback = useCallback(
    (pb: ActivePlayback, mode: 'inline' | 'fullscreen' | 'mini') => {
      if (settings.player === 'external' && !pb.isLocalFile) {
        setExternalTarget({ url: pb.url, title: pb.name });
        return;
      }
      // Pause radio/local audio when starting video playback
      if (audioRef.current && audioPlaying) {
        audioRef.current.pause();
        setAudioPlaying(false);
      }
      setPlayback(pb);
      setPlayerMode(mode);
      if (!pb.isLocalFile) {
        recordHistory({
          id: pb.key,
          url: pb.url,
          name: pb.name,
          parentTitle: pb.parentTitle,
          group: pb.group,
          kind: pb.kind,
          image: pb.image,
          fallbackTone: pb.fallbackTone,
          posSec: pb.startSec,
          durSec: pb.durationSec,
          seriesId: pb.seriesId,
          isDemo: pb.isDemo,
        });
      }
    },
    [settings.player, recordHistory, audioPlaying]
  );

  const handlePickLocalVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (lastLocalVideoUrlRef.current) URL.revokeObjectURL(lastLocalVideoUrlRef.current);
    const url = URL.createObjectURL(file);
    lastLocalVideoUrlRef.current = url;
    startPlayback(
      {
        key: `local-vid-${Date.now()}`,
        name: file.name,
        url,
        kind: 'vod',
        group: 'أفلام جهازي',
        durationSec: 0,
        startSec: 0,
        isLocalFile: true,
      },
      'fullscreen'
    );
    e.target.value = '';
  };

  const handlePickLocalAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (lastLocalAudioUrlRef.current) URL.revokeObjectURL(lastLocalAudioUrlRef.current);
    const url = URL.createObjectURL(file);
    lastLocalAudioUrlRef.current = url;
    setActiveRadio(null);
    setLocalAudio({ id: `local-aud-${Date.now()}`, name: file.name, url });
    showToast(`تشغيل: ${file.name}`);
    e.target.value = '';
  };

  const handleSelectChannel = useCallback(
    (ch: MediaItem) => {
      const rawUrl = ch.url || '';
      const finalUrl = applyLiveFormat(rawUrl, settings.liveFormat, activeServer);
      startPlayback(
        {
          key: ch.id,
          name: ch.name,
          url: finalUrl,
          kind: 'live',
          group: ch.group,
          image: ch.image,
          fallbackTone: ch.fallbackTone,
          durationSec: 0,
          startSec: 0,
          epg: ch.epg,
          streamId: ch.streamId,
          isDemo: ch.isDemo,
        },
        page === 'browser' && browserKind === 'live' ? 'inline' : 'fullscreen'
      );
    },
    [settings.liveFormat, activeServer, startPlayback, page, browserKind]
  );

  const handlePlayMovie = useCallback(
    (item: MediaItem, startSec: number) => {
      if (!item.url) return;
      setDetailItem(null);
      if (startSec === 0) {
        setPositions((prev) => {
          const copy = { ...prev };
          delete copy[item.url!];
          return copy;
        });
      }
      startPlayback(
        {
          key: item.id,
          name: item.name,
          url: item.url,
          kind: 'vod',
          group: item.group,
          image: item.image,
          fallbackTone: item.fallbackTone,
          durationSec: item.durationSec || 5400,
          startSec,
          streamId: item.streamId,
          isDemo: item.isDemo,
        },
        'fullscreen'
      );
    },
    [startPlayback]
  );

  const handlePlayEpisode = useCallback(
    (ep: EpisodeItem, queue: EpisodeItem[], index: number, savedSec: number) => {
      const launch = (sec: number) => {
        setDetailItem(null);
        if (sec === 0) {
          setPositions((prev) => {
            const copy = { ...prev };
            delete copy[ep.url];
            return copy;
          });
        }
        startPlayback(
          {
            key: ep.id,
            name: ep.title,
            parentTitle: ep.parentTitle,
            url: ep.url,
            kind: ep.kind,
            group: `الموسم ${ep.season}`,
            image: ep.image,
            durationSec: ep.durationSec,
            startSec: sec,
            episodeQueue: queue,
            episodeIndex: index,
            seriesId: ep.parentId,
            isDemo: ep.url.startsWith('demo://'),
          },
          'fullscreen'
        );
      };

      if (savedSec > 10) {
        setResumePrompt({
          title: `${ep.parentTitle} · ${ep.title}`,
          savedSec,
          durationSec: ep.durationSec,
          onResume: () => {
            setResumePrompt(null);
            launch(savedSec);
          },
          onRestart: () => {
            setResumePrompt(null);
            launch(0);
          },
        });
      } else {
        launch(0);
      }
    },
    [startPlayback]
  );

  const handleSelectEpisode = useCallback(
    (episodeIndex: number) => {
      if (!playback?.episodeQueue) return;
      const targetEp = playback.episodeQueue[episodeIndex];
      if (!targetEp) return;
      startPlayback(
        {
          key: targetEp.id,
          name: targetEp.title,
          parentTitle: targetEp.parentTitle,
          url: targetEp.url,
          kind: targetEp.kind,
          group: `الموسم ${targetEp.season}`,
          image: targetEp.image,
          durationSec: targetEp.durationSec,
          startSec: positions[targetEp.url] || 0,
          episodeQueue: playback.episodeQueue,
          episodeIndex,
          seriesId: targetEp.parentId,
          isDemo: targetEp.url.startsWith('demo://'),
        },
        playerMode === 'mini' ? 'mini' : 'fullscreen'
      );
    },
    [playback, positions, startPlayback, playerMode]
  );

  const handleNextEpisode = useCallback(() => {
    if (!playback?.episodeQueue || typeof playback.episodeIndex !== 'number') return;
    handleSelectEpisode(playback.episodeIndex + 1);
  }, [playback, handleSelectEpisode]);

  const handleComplete = useCallback(
    (pb: ActivePlayback) => {
      setPositions((prev) => {
        const copy = { ...prev };
        delete copy[pb.url];
        return copy;
      });
      if (
        settings.autoNextEpisode &&
        pb.episodeQueue &&
        typeof pb.episodeIndex === 'number' &&
        pb.episodeIndex + 1 < pb.episodeQueue.length
      ) {
        handleNextEpisode();
      } else {
        setPlayerMode('inline');
        if (pb.kind !== 'live') setPlayback(null);
      }
    },
    [settings.autoNextEpisode, handleNextEpisode]
  );

  const handleResumeHistory = useCallback(
    (entry: HistoryEntry) => {
      if (entry.kind === 'live') {
        const found = catalog.find((c) => c.id === entry.id || c.url === entry.url);
        if (found) handleSelectChannel(found);
        return;
      }
      const savedSec = positions[entry.url] ?? entry.posSec;
      const launch = (sec: number) => {
        const seriesObj = entry.seriesId ? catalog.find((c) => c.id === entry.seriesId) : undefined;
        const epQueue = seriesObj?.episodes;
        const epIdx = epQueue ? epQueue.findIndex((e) => e.url === entry.url) : -1;
        startPlayback(
          {
            key: entry.id,
            name: entry.name,
            parentTitle: entry.parentTitle,
            url: entry.url,
            kind: entry.kind,
            group: entry.group,
            image: entry.image,
            fallbackTone: entry.fallbackTone,
            durationSec: entry.durSec || 2700,
            startSec: sec,
            seriesId: entry.seriesId,
            episodeQueue: epQueue,
            episodeIndex: epIdx >= 0 ? epIdx : undefined,
            isDemo: entry.isDemo || entry.url.startsWith('demo://'),
          },
          'fullscreen'
        );
      };

      if (savedSec > 10) {
        setResumePrompt({
          title: entry.parentTitle ? `${entry.parentTitle} · ${entry.name}` : entry.name,
          savedSec,
          durationSec: entry.durSec,
          onResume: () => {
            setResumePrompt(null);
            launch(savedSec);
          },
          onRestart: () => {
            setResumePrompt(null);
            setPositions((prev) => {
              const copy = { ...prev };
              delete copy[entry.url];
              return copy;
            });
            launch(0);
          },
        });
      } else {
        launch(0);
      }
    },
    [catalog, positions, handleSelectChannel, startPlayback]
  );

  const handleToggleFavorite = useCallback(
    (id: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(id);
        showToast(exists ? 'أُزيل من المفضلة' : 'أُضيف إلى المفضلة');
        return exists ? prev.filter((x) => x !== id) : [...prev, id];
      });
    },
    [showToast]
  );

  const handleToggleAlert = useCallback(
    (match: MatchItem) => {
      setAlertIds((prev) => {
        const exists = prev.includes(match.id);
        if (!exists) {
          matchSnapshotRef.current.set(match.id, `${match.status}:${match.homeScore}-${match.awayScore}`);
        }
        showToast(exists ? 'تم إلغاء تنبيه المباراة' : 'تم تفعيل تنبيه الأهداف والنتيجة');
        return exists ? prev.filter((x) => x !== match.id) : [...prev, match.id];
      });
    },
    [showToast]
  );

  const requirePin = useCallback(
    (title: string, onSuccess: () => void) => {
      if (!settings.parentalPin) {
        setPinDialog({
          mode: 'create',
          title: 'إنشاء رمز سري',
          onSuccess: (pin) => {
            setSettings((prev) => ({ ...prev, parentalPin: pin }));
            setPinDialog(null);
            onSuccess();
          },
        });
      } else {
        setPinDialog({
          mode: 'verify',
          title,
          onSuccess: () => {
            setPinDialog(null);
            onSuccess();
          },
        });
      }
    },
    [settings.parentalPin]
  );

  const handleToggleLockCategory = useCallback(
    (category: string) => {
      const isLocked = settings.lockedCategories.includes(category);
      requirePin(isLocked ? 'أدخل الرمز لإلغاء القفل' : 'أدخل الرمز لقفل التصنيف', () => {
        setSettings((prev) => ({
          ...prev,
          lockedCategories: isLocked
            ? prev.lockedCategories.filter((c) => c !== category)
            : [...prev.lockedCategories, category],
        }));
        showToast(isLocked ? `تم فتح قفل ${category}` : `تم قفل ${category}`);
      });
    },
    [settings.lockedCategories, requirePin, showToast]
  );

  const navigate = useCallback(
    (target: AppPage) => {
      setPage(target);
      if (playback && playerMode === 'inline' && !(target === 'browser' && browserKind === 'live')) {
        setPlayerMode('mini');
      }
    },
    [playback, playerMode, browserKind]
  );

  // Android shell hooks
  useEffect(() => {
    (window as any).AndroidShell?.setFullscreen(
      page === 'home' ||
        page === 'browser' ||
        page === 'addAccount' ||
        (Boolean(playback) && playerMode === 'fullscreen')
    );
  }, [page, playback, playerMode]);

  useEffect(() => {
    (window as any).__androidBack = () => {
      if (externalTarget) setExternalTarget(null);
      else if (pinDialog) setPinDialog(null);
      else if (resumePrompt) setResumePrompt(null);
      else if (playback && playerMode === 'fullscreen') {
        if (page === 'browser' && browserKind === 'live' && playback.kind === 'live') setPlayerMode('inline');
        else {
          setPlayback(null);
          setPlayerMode('inline');
        }
      } else if (detailItem) setDetailItem(null);
      else if (page !== 'home') navigate('home');
      else if (playback) {
        setPlayback(null);
        setPlayerMode('inline');
      } else return false;
      return true;
    };
  });

  const handleAddServerAndGoHome = (srv: ServerConfig) => {
    setServers((prev) => [...prev, srv]);
    setActiveServerId(srv.id);
    showToast('تمت إضافة الحساب وتفعيله');
    navigate('home');
  };

  // Switch live channel Up/Down (used by player remote/arrows & buttons)
  const handleSwitchLiveChannel = useCallback(
    (dir: -1 | 1) => {
      const liveChannels = catalog.filter((c) => c.kind === 'live');
      if (liveChannels.length === 0) return;
      const curIdx = playback
        ? liveChannels.findIndex((c) => c.id === playback.key || c.url === playback.url)
        : -1;
      const nextIdx =
        curIdx < 0
          ? 0
          : (curIdx + dir + liveChannels.length) % liveChannels.length;
      const nextCh = liveChannels[nextIdx];
      if (!nextCh) return;
      handleSelectChannel(nextCh);
      showToast(nextCh.name);
    },
    [catalog, playback, handleSelectChannel, showToast]
  );

  // Smart link from MatchesView to the matching sports live channel
  const handleFindBroadcastChannel = useCallback(
    (query: string) => {
      const liveChannels = catalog.filter((c) => c.kind === 'live');
      const qLower = query.toLowerCase();
      const matched =
        liveChannels.find((c) => c.name.toLowerCase().includes(qLower)) ||
        liveChannels.find((c) => /bein|on\s*sport|ssc|sport|رياض/i.test(`${c.name} ${c.group}`));
      if (matched && liveChannels.some((c) => !c.isDemo)) {
        setBrowserKind('live');
        setBrowserQuery(query);
        navigate('browser');
        handleSelectChannel(matched);
        showToast(`تشغيل: ${matched.name}`);
      } else {
        setBrowserKind('live');
        setBrowserQuery(query);
        navigate('browser');
      }
    },
    [catalog, navigate, handleSelectChannel, showToast]
  );

  // Backup Export / Import (JSON file)
  const handleExportBackup = useCallback(() => {
    const payload = {
      app: 'Adam IPTV 4K',
      version: 1,
      exportedAt: new Date().toISOString(),
      servers,
      activeServerId,
      settings,
      favorites,
      history,
      positions,
      alertIds,
      customStations,
      radioFavs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adam-iptv-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('تم تصدير النسخة الاحتياطية بنجاح');
  }, [servers, activeServerId, settings, favorites, history, positions, alertIds, customStations, radioFavs, showToast]);

  const handleImportBackup = useCallback(
    (jsonText: string) => {
      try {
        const data = JSON.parse(jsonText) as Record<string, unknown>;
        if (!data || typeof data !== 'object') throw new Error('invalid');
        if (Array.isArray(data.servers) && data.servers.length > 0) {
          const validServers = data.servers as ServerConfig[];
          const hasDemo = validServers.some((s) => s.id === DEFAULT_DEMO_SERVER.id);
          setServers(hasDemo ? validServers : [DEFAULT_DEMO_SERVER, ...validServers]);
        }
        if (typeof data.activeServerId === 'string') setActiveServerId(data.activeServerId);
        if (data.settings && typeof data.settings === 'object') {
          setSettings((prev) => ({ ...prev, ...(data.settings as Partial<AppSettings>) }));
        }
        if (Array.isArray(data.favorites)) setFavorites(data.favorites as string[]);
        if (Array.isArray(data.history)) setHistory(data.history as HistoryEntry[]);
        if (data.positions && typeof data.positions === 'object') {
          setPositions(data.positions as Record<string, number>);
        }
        if (Array.isArray(data.alertIds)) setAlertIds(data.alertIds as string[]);
        if (Array.isArray(data.customStations)) setCustomStations(data.customStations as RadioStation[]);
        if (Array.isArray(data.radioFavs)) setRadioFavs(data.radioFavs as string[]);
        showToast('تمت استعادة النسخة الاحتياطية بنجاح');
      } catch {
        showToast('ملف النسخة الاحتياطية غير صالح');
      }
    },
    [showToast]
  );

  // Global Smart TV / Android TV Remote keyboard navigation (Back + D-pad focus across all screens)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(target && /INPUT|TEXTAREA|SELECT/.test(target.tagName));

      const isTvBack =
        e.key === 'Escape' ||
        e.key === 'BrowserBack' ||
        e.key === 'GoBack' ||
        e.key === 'XF86Back' ||
        e.keyCode === 4 ||
        e.keyCode === 461 ||
        e.keyCode === 10009 ||
        (!inEditable && e.key === 'Backspace');

      if (isTvBack) {
        const handled = (window as any).__androidBack?.();
        if (handled) e.preventDefault();
        return;
      }

      if (inEditable) return;
      if (playback && playerMode === 'fullscreen') return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;

      const focusable = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button:not([disabled]):not([hidden]), a[href], input:not([type="hidden"]):not([disabled]):not(.sr-only), select:not([disabled]), [tabindex="0"]'
        )
      ).filter((el) => {
        if (el.offsetParent === null) return false;
        const r = el.getBoundingClientRect();
        return r.width > 4 && r.height > 4;
      });
      if (focusable.length === 0) return;

      const active = document.activeElement as HTMLElement | null;
      const curIdx = active ? focusable.indexOf(active) : -1;
      if (curIdx < 0) {
        e.preventDefault();
        focusable[0]?.focus();
        focusable[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }

      const curRect = focusable[curIdx].getBoundingClientRect();
      const cx = curRect.left + curRect.width / 2;
      const cy = curRect.top + curRect.height / 2;

      let best: { el: HTMLElement; score: number } | null = null;
      for (const el of focusable) {
        if (el === focusable[curIdx]) continue;
        const r = el.getBoundingClientRect();
        const tx = r.left + r.width / 2;
        const ty = r.top + r.height / 2;
        const dx = tx - cx;
        const dy = ty - cy;
        if (e.key === 'ArrowRight' && dx <= 10) continue;
        if (e.key === 'ArrowLeft' && dx >= -10) continue;
        if (e.key === 'ArrowDown' && dy <= 10) continue;
        if (e.key === 'ArrowUp' && dy >= -10) continue;
        const primary = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy);
        const secondary = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
        const score = primary + secondary * 2.2;
        if (!best || score < best.score) best = { el, score };
      }
      if (best) {
        e.preventDefault();
        best.el.focus();
        best.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [page, playback, playerMode]);

  const hideGlobalChrome = page === 'home' || page === 'addAccount' || page === 'browser' || page === 'radio';

  return (
    <div
      className={`min-h-dvh flex flex-col ${
        !hideGlobalChrome ? 'pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0' : ''
      }`}
    >
      {/* Hidden shared HTML5 audio element for Radio & Local device audio */}
      <audio
        ref={audioRef}
        onPlaying={() => {
          setAudioPlaying(true);
          setAudioBuffering(false);
        }}
        onPause={() => setAudioPlaying(false)}
        onWaiting={() => setAudioBuffering(true)}
        onError={() => {
          setAudioBuffering(false);
          setAudioPlaying(false);
          if (activeAudioSrc) {
            setAudioError('تعذر الاتصال بالبث الإذاعي حالياً.');
          }
        }}
      />

      {/* Hidden pickers for Local Video & Local Audio */}
      <input
        ref={localVideoInputRef}
        type="file"
        accept="video/*"
        onChange={handlePickLocalVideoFile}
        className="sr-only"
      />
      <input
        ref={localAudioInputRef}
        type="file"
        accept="audio/*"
        onChange={handlePickLocalAudioFile}
        className="sr-only"
      />

      {!hideGlobalChrome && <TopBar page={page} onNavigate={navigate} />}

      {/* Live Match Alert Banner */}
      {alertBanner && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-3 rounded-xl bg-[#0D162C] border border-[#F5C563] shadow-2xl flex items-center gap-3 text-sm text-white">
          <Bell size={16} className="text-[#F5C563] shrink-0" />
          <span>{alertBanner}</span>
          <button
            type="button"
            onClick={() => {
              setAlertBanner(null);
              navigate('matches');
            }}
            className="px-3 py-1 rounded-lg bg-[#2DD4BF] text-[#041824] text-xs font-bold cursor-pointer"
          >
            عرض
          </button>
          <button
            type="button"
            onClick={() => setAlertBanner(null)}
            className="text-slate-300 hover:text-white text-xs cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Screen 1: Add Account */}
      {page === 'addAccount' && (
        <AddAccountView
          activeServer={activeServer}
          canGoBack={servers.some((s) => s.mode !== 'demo') || true}
          onAddServer={handleAddServerAndGoHome}
          onEnterHome={() => navigate('home')}
          onOpenSearch={() => navigate('search')}
        />
      )}

      {/* Screen 2: Home Dashboard (Adam IPTV 4K) */}
      {page === 'home' && (
        <HomeView
          catalog={catalog}
          servers={servers}
          activeServer={activeServer}
          clockFormat={settings.clockFormat}
          bgClarity={settings.homeBgClarity || 'medium'}
          onChangeBgClarity={(clarity) =>
            setSettings((prev) => ({ ...prev, homeBgClarity: clarity }))
          }
          tileBorderStyle={settings.tileBorderStyle || 'category'}
          showScoreTicker={settings.showScoreTicker !== false}
          history={history}
          positions={positions}
          activeRadio={activeRadio}
          radioPlaying={audioPlaying && Boolean(activeRadio)}
          loading={loadingCatalog}
          error={catalogError}
          onOpenKind={(kind, onlyFavorites) => {
            setBrowserKind(kind);
            setBrowserQuery('');
            setBrowserInitialCat(onlyFavorites ? 'المفضلة' : null);
            navigate('browser');
          }}
          onOpenDetails={(item) => setDetailItem(item)}
          onPlayMovie={handlePlayMovie}
          onResumeHistory={handleResumeHistory}
          onOpenMatches={() => navigate('matches')}
          onOpenSettings={() => navigate('settings')}
          onOpenAddAccount={() => navigate('addAccount')}
          onOpenRadio={() => navigate('radio')}
          onOpenSearch={() => navigate('search')}
          onSelectServer={(id) => {
            setActiveServerId(id);
            showToast('تم تفعيل الحساب وتحميل القوائم');
          }}
          onPickLocalVideo={() => localVideoInputRef.current?.click()}
          onPickLocalAudio={() => localAudioInputRef.current?.click()}
          onRefresh={() => loadCatalogForServer(activeServer)}
        />
      )}

      {/* Arabic & Egyptian Radio Hub */}
      {page === 'radio' && (
        <RadioView
          stations={allStations}
          favorites={radioFavs}
          activeStation={activeRadio}
          isPlaying={audioPlaying && Boolean(activeRadio)}
          isBuffering={audioBuffering && Boolean(activeRadio)}
          error={activeRadio ? audioError : null}
          volume={audioVolume}
          muted={audioMuted}
          onSelectStation={(st) => {
            setLocalAudio(null);
            setActiveRadio(st);
          }}
          onTogglePlay={toggleAudioPlay}
          onToggleMute={() => setAudioMuted((m) => !m)}
          onChangeVolume={(v) => {
            setAudioVolume(v);
            setAudioMuted(v === 0);
          }}
          onToggleFavorite={(id) =>
            setRadioFavs((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onAddCustomStation={(st) => {
            setCustomStations((prev) => [st, ...prev]);
            showToast(`تمت إضافة محطة ${st.name}`);
          }}
          onDeleteCustomStation={(id) => {
            setCustomStations((prev) => prev.filter((s) => s.id !== id));
            if (activeRadio?.id === id) setActiveRadio(null);
            showToast('تم حذف المحطة');
          }}
          onGoHome={() => navigate('home')}
        />
      )}

      {/* Screens 3, 4, 5: Live / Movies / Series / Anime Browser */}
      {page === 'browser' && (
        <BrowserView
          kind={browserKind}
          initialQuery={browserQuery}
          initialCategory={browserInitialCat}
          items={catalog}
          history={history}
          activeServer={activeServer}
          favorites={favorites}
          positions={positions}
          lockedCategories={settings.lockedCategories}
          playback={playback}
          playerMode={playerMode}
          bufferProfile={settings.buffer}
          autoNextEpisode={settings.autoNextEpisode}
          aspectMode={settings.aspectMode}
          preferredSubtitleMode={settings.preferredSubtitleMode}
          preferredAudioLang={settings.preferredAudioLang}
          onChangeAspectMode={(m) => setSettings((prev) => ({ ...prev, aspectMode: m }))}
          onChangeSubtitlePref={(m) => setSettings((prev) => ({ ...prev, preferredSubtitleMode: m }))}
          onChangeAudioPref={(lang) => setSettings((prev) => ({ ...prev, preferredAudioLang: lang }))}
          onSwitchLiveChannel={handleSwitchLiveChannel}
          onChangeKind={(k) => {
            setBrowserKind(k);
            setBrowserInitialCat(null);
            if (playback && playerMode === 'inline' && k !== 'live') setPlayerMode('mini');
          }}
          onGoHome={() => navigate('home')}
          onOpenMatches={() => navigate('matches')}
          onOpenSettings={() => navigate('settings')}
          onOpenHistory={() => navigate('history')}
          onOpenSearch={() => navigate('search')}
          onToggleFavorite={handleToggleFavorite}
          onSelectChannel={handleSelectChannel}
          onSelectVod={(item) => setDetailItem(item)}
          onRequestUnlock={(cat, ok) => requirePin(`أدخل الرمز لفتح ${cat}`, ok)}
          onToggleLockCategory={handleToggleLockCategory}
          onProgress={handleProgress}
          onComplete={handleComplete}
          onNextEpisode={handleNextEpisode}
          onSetPlayerMode={setPlayerMode}
          onOpenExternal={(url, title) => setExternalTarget({ url, title })}
          onClosePlayer={() => {
            setPlayback(null);
            setPlayerMode('inline');
          }}
        />
      )}

      {page === 'matches' && (
        <MatchesView
          alertIds={alertIds}
          onToggleAlert={handleToggleAlert}
          onFindBroadcastChannel={handleFindBroadcastChannel}
        />
      )}

      {page === 'history' && (
        <HistoryView
          entries={history}
          positions={positions}
          onSelectEntry={handleResumeHistory}
          onDeleteEntry={(url) => setHistory((prev) => prev.filter((x) => x.url !== url))}
          onClearAll={() => {
            setHistory([]);
            showToast('تم مسح سجل آخر المشاهدات');
          }}
        />
      )}

      {page === 'search' && (
        <GlobalSearchView
          items={catalog}
          lockedCategories={settings.lockedCategories}
          onSelectChannel={(ch) => {
            setBrowserKind('live');
            navigate('browser');
            handleSelectChannel(ch);
          }}
          onSelectVod={(it) => setDetailItem(it)}
        />
      )}

      {(page === 'settings' || page === 'servers') && (
        <SettingsView
          mode={page}
          settings={settings}
          servers={servers}
          activeServerId={activeServerId}
          onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onChangeMode={(m) => navigate(m)}
          onSelectServer={(id) => {
            setActiveServerId(id);
            showToast('تم تفعيل السيرفر وتحميل القوائم');
          }}
          onAddServer={handleAddServerAndGoHome}
          onUpdateServer={(srv) => {
            setServers((prev) => prev.map((s) => (s.id === srv.id ? srv : s)));
            showToast('تم حفظ تعديلات السيرفر');
          }}
          onDeleteServer={(id) => {
            setServers((prev) => prev.filter((s) => s.id !== id));
            if (activeServerId === id) setActiveServerId(DEFAULT_DEMO_SERVER.id);
            showToast('تم حذف السيرفر');
          }}
          onRequestChangePin={() =>
            setPinDialog({
              mode: 'create',
              title: settings.parentalPin ? 'تغيير الرمز السري' : 'إنشاء رمز سري',
              onSuccess: (pin) => {
                setSettings((prev) => ({ ...prev, parentalPin: pin }));
                setPinDialog(null);
                showToast('تم حفظ الرمز السري بنجاح');
              },
            })
          }
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
        />
      )}

      {/* Persistent Audio Mini-Bar for Radio (when not on Radio page) or Local Device Songs */}
      {(localAudio || (activeRadio && page !== 'radio')) && !playback?.isLocalFile && (
        <LocalAudioBar
          title={localAudio?.name || activeRadio?.name || ''}
          subtitle={localAudio ? 'ملف صوتي من جهازك' : activeRadio?.subtitle}
          kind={localAudio ? 'local' : 'radio'}
          isPlaying={audioPlaying}
          muted={audioMuted}
          error={audioError}
          onTogglePlay={toggleAudioPlay}
          onToggleMute={() => setAudioMuted((m) => !m)}
          onOpen={activeRadio ? () => navigate('radio') : undefined}
          onClose={() => {
            setLocalAudio(null);
            setActiveRadio(null);
          }}
        />
      )}

      {/* Persistent Fullscreen or Floating Mini-Player overlay */}
      {playback && (playerMode === 'fullscreen' || playerMode === 'mini') && (
        <PlayerSurface
          playback={playback}
          mode={playerMode}
          bufferProfile={settings.buffer}
          autoNextEpisode={settings.autoNextEpisode}
          aspectMode={settings.aspectMode}
          preferredSubtitleMode={settings.preferredSubtitleMode}
          preferredAudioLang={settings.preferredAudioLang}
          onChangeAspectMode={(m) => setSettings((prev) => ({ ...prev, aspectMode: m }))}
          onChangeSubtitlePref={(m) => setSettings((prev) => ({ ...prev, preferredSubtitleMode: m }))}
          onChangeAudioPref={(lang) => setSettings((prev) => ({ ...prev, preferredAudioLang: lang }))}
          onSwitchLiveChannel={handleSwitchLiveChannel}
          onProgress={handleProgress}
          onComplete={handleComplete}
          onNextEpisode={handleNextEpisode}
          onSelectEpisode={handleSelectEpisode}
          onSetMode={setPlayerMode}
          onOpenExternal={(url, title) => setExternalTarget({ url, title })}
          onClose={() => {
            if (
              playerMode === 'fullscreen' &&
              page === 'browser' &&
              browserKind === 'live' &&
              playback.kind === 'live'
            ) {
              setPlayerMode('inline');
            } else {
              setPlayback(null);
              setPlayerMode('inline');
            }
          }}
        />
      )}

      {/* Screen 6: Series / Movie Details Screen */}
      {detailItem && (
        <DetailsModal
          item={detailItem}
          activeServer={activeServer}
          isFavorite={favorites.includes(detailItem.id)}
          positions={positions}
          onToggleFavorite={handleToggleFavorite}
          onPlayMovie={handlePlayMovie}
          onPlayEpisode={handlePlayEpisode}
          onOpenExternal={(url, title) => setExternalTarget({ url, title })}
          onOpenSearch={() => navigate('search')}
          onClose={() => setDetailItem(null)}
        />
      )}

      {/* Resume / Restart Prompt */}
      {resumePrompt && (
        <ResumeModal
          title={resumePrompt.title}
          savedSec={resumePrompt.savedSec}
          durationSec={resumePrompt.durationSec}
          onResume={resumePrompt.onResume}
          onRestart={resumePrompt.onRestart}
          onClose={() => setResumePrompt(null)}
        />
      )}

      {/* Parental PIN Dialog */}
      {pinDialog && (
        <PinModal
          mode={pinDialog.mode}
          title={pinDialog.title}
          expectedPin={settings.parentalPin}
          onSuccess={pinDialog.onSuccess}
          onClose={() => setPinDialog(null)}
        />
      )}

      {/* External Player Modal */}
      {externalTarget && (
        <ExternalPlayerModal
          url={externalTarget.url}
          title={externalTarget.title}
          onClose={() => setExternalTarget(null)}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-2.5 rounded-xl bg-[#0D162C] border border-[#38BDF8]/55 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* PWA Offline connectivity notice */}
      <OfflineIndicator />

      {/* Mobile Bottom Navigation (only on inner non-fullscreen pages) */}
      {!hideGlobalChrome && (
        <nav
          aria-label="التنقل على الهاتف"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-14 grid grid-cols-4 bg-[#070A1C]/95 backdrop-blur-md border-t border-[#C9A24B]/20 safe-bottom-pad"
        >
          {(
            [
              { id: 'home', label: 'الرئيسية', Icon: Home },
              { id: 'matches', label: 'المباريات', Icon: Trophy },
              { id: 'history', label: 'السجل', Icon: Clock },
              { id: 'search', label: 'بحث', Icon: Search },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`min-h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
                  active ? 'text-[#2DD4BF] font-semibold' : 'text-slate-400'
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
