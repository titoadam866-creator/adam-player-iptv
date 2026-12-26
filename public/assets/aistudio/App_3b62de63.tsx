import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, Trophy, Clock, Search, Bell } from 'lucide-react';
import { DEMO_CATALOG } from './data/catalog';
import type {
  ActivePlayback,
  AppPage,
  AppSettings,
  EpisodeItem,
  HistoryEntry,
  MatchItem,
  MediaItem,
  MediaKind,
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
import { applyLiveFormat, fetchLiveMatches, loadM3uServer, loadXtreamCatalog } from './utils/iptv';
import { formatDateParam } from './utils/format';
import { TopBar } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { BrowserView } from './components/BrowserView';
import { DetailsModal } from './components/DetailsModal';
import { MatchesView } from './components/MatchesView';
import { HistoryView } from './components/HistoryView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { SettingsView } from './components/SettingsView';
import { PlayerSurface } from './components/PlayerSurface';
import { ExternalPlayerModal, PinModal, ResumeModal } from './components/Modals';

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [browserKind, setBrowserKind] = useState<MediaKind>('live');
  const [browserQuery, setBrowserQuery] = useState('');

  const [servers, setServers] = useState<ServerConfig[]>(() => loadServers());
  const [activeServerId, setActiveServerId] = useState<string>(() => loadActiveServerId());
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
  }, [activeServer, loadCatalogForServer]);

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
        // Silent retry next cycle
      }
    };
    poll();
    const timer = setInterval(poll, 45000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [alertIds]);

  const counts = useMemo<Record<MediaKind, number>>(() => {
    const out: Record<MediaKind, number> = { live: 0, vod: 0, series: 0, anime: 0 };
    for (const item of catalog) out[item.kind] += 1;
    return out;
  }, [catalog]);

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
      if (settings.player === 'external') {
        setExternalTarget({ url: pb.url, title: pb.name });
        return;
      }
      setPlayback(pb);
      setPlayerMode(mode);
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
    },
    [settings.player, recordHistory]
  );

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

  const handleNextEpisode = useCallback(() => {
    if (!playback?.episodeQueue || typeof playback.episodeIndex !== 'number') return;
    const nextIdx = playback.episodeIndex + 1;
    const nextEp = playback.episodeQueue[nextIdx];
    if (!nextEp) return;
    startPlayback(
      {
        key: nextEp.id,
        name: nextEp.title,
        parentTitle: nextEp.parentTitle,
        url: nextEp.url,
        kind: nextEp.kind,
        group: `الموسم ${nextEp.season}`,
        image: nextEp.image,
        durationSec: nextEp.durationSec,
        startSec: 0,
        episodeQueue: playback.episodeQueue,
        episodeIndex: nextIdx,
        seriesId: nextEp.parentId,
        isDemo: nextEp.url.startsWith('demo://'),
      },
      playerMode === 'mini' ? 'mini' : 'fullscreen'
    );
  }, [playback, startPlayback, playerMode]);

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

  const recentContinue = useMemo(
    () => history.find((h) => h.kind !== 'live' && (positions[h.url] ?? h.posSec) > 10) || null,
    [history, positions]
  );

  // Android shell: landscape/immersive fullscreen and the hardware back button
  useEffect(() => {
    (window as any).AndroidShell?.setFullscreen(page === 'home' || page === 'browser' || (Boolean(playback) && playerMode === 'fullscreen'));
  }, [page, playback, playerMode]);

  useEffect(() => {
    (window as any).__androidBack = () => {
      if (externalTarget) setExternalTarget(null);
      else if (pinDialog) setPinDialog(null);
      else if (resumePrompt) setResumePrompt(null);
      else if (playback && playerMode === 'fullscreen') {
        if (page === 'browser' && browserKind === 'live' && playback.kind === 'live') setPlayerMode('inline');
        else { setPlayback(null); setPlayerMode('inline'); }
      } else if (detailItem) setDetailItem(null);
      else if (page !== 'home') navigate('home');
      else if (playback) { setPlayback(null); setPlayerMode('inline'); }
      else return false;
      return true;
    };
  });

  const navigate = (target: AppPage) => {
    setPage(target);
    if (playback && playerMode === 'inline' && !(target === 'browser' && browserKind === 'live')) {
      setPlayerMode('mini');
    }
  };

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      <TopBar page={page} onNavigate={navigate} />

      {/* Live Match Alert Banner */}
      {alertBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl bg-[#151A3A] border border-[#E8B94B] shadow-2xl flex items-center gap-3 text-sm text-white">
          <Bell size={16} className="text-[#E8B94B] shrink-0" />
          <span>{alertBanner}</span>
          <button
            type="button"
            onClick={() => {
              setAlertBanner(null);
              navigate('matches');
            }}
            className="px-3 py-1 rounded-lg bg-[#3D7BFF] text-xs font-semibold cursor-pointer"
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

      {/* Main Views */}
      {page === 'home' && (
        <HomeView
          counts={counts}
          activeServer={activeServer}
          clockFormat={settings.clockFormat}
          loading={loadingCatalog}
          error={catalogError}
          recentContinue={recentContinue}
          onOpenKind={(kind) => {
            setBrowserKind(kind);
            setBrowserQuery('');
            navigate('browser');
          }}
          onRefresh={() => loadCatalogForServer(activeServer)}
          onOpenServers={() => navigate('servers')}
          onResumeRecent={handleResumeHistory}
        />
      )}

      {page === 'browser' && (
        <BrowserView
          onGoHome={() => navigate('home')}
          kind={browserKind}
          initialQuery={browserQuery}
          items={catalog}
          activeServer={activeServer}
          favorites={favorites}
          positions={positions}
          lockedCategories={settings.lockedCategories}
          playback={playback}
          playerMode={playerMode}
          bufferProfile={settings.buffer}
          autoNextEpisode={settings.autoNextEpisode}
          onChangeKind={(k) => {
            setBrowserKind(k);
            if (playback && playerMode === 'inline' && k !== 'live') setPlayerMode('mini');
          }}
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
          onFindBroadcastChannel={(q) => {
            setBrowserKind('live');
            setBrowserQuery(q);
            navigate('browser');
          }}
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
          onAddServer={(srv) => {
            setServers((prev) => [...prev, srv]);
            setActiveServerId(srv.id);
            showToast('تمت إضافة السيرفر الجديد');
          }}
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
        />
      )}

      {/* Persistent Fullscreen or Floating Mini-Player overlay across all pages */}
      {playback && (playerMode === 'fullscreen' || playerMode === 'mini') && (
        <PlayerSurface
          playback={playback}
          mode={playerMode}
          bufferProfile={settings.buffer}
          autoNextEpisode={settings.autoNextEpisode}
          onProgress={handleProgress}
          onComplete={handleComplete}
          onNextEpisode={handleNextEpisode}
          onSetMode={setPlayerMode}
          onOpenExternal={(url, title) => setExternalTarget({ url, title })}
          onClose={() => {
            if (playerMode === 'fullscreen' && page === 'browser' && browserKind === 'live' && playback.kind === 'live') {
              setPlayerMode('inline');
            } else {
              setPlayback(null);
              setPlayerMode('inline');
            }
          }}
        />
      )}

      {/* Details Modal */}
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
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-[#151A3A] border border-[#C9A24B]/45 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="التنقل على الهاتف"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 grid grid-cols-4 bg-[#070A1C]/95 backdrop-blur-md border-t border-[#C9A24B]/20"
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
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
                active ? 'text-[#3D7BFF] font-semibold' : 'text-slate-400'
              }`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
