import type {
  EpgProgram,
  EpisodeItem,
  LiveFormat,
  MatchDetailData,
  MatchItem,
  MediaItem,
  MediaKind,
  ServerConfig,
} from '../types';
import { loadSettings } from './storage';

const TONES: NonNullable<MediaItem['fallbackTone']>[] = [
  'navy',
  'purple',
  'blue',
  'gold',
  'emerald',
  'slate',
];

function toneFor(seed: string): NonNullable<MediaItem['fallbackTone']> {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return TONES[Math.abs(h) % TONES.length];
}

function xtreamBase(server: ServerConfig): string {
  return (server.host || '').trim().replace(/\/+$/, '');
}

function xtreamApiUrl(server: ServerConfig, action?: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    username: server.user || '',
    password: server.pass || '',
    ...(action ? { action } : {}),
    ...extra,
  });
  return `${xtreamBase(server)}/player_api.php?${params.toString()}`;
}

async function fetchJsonViaProxy<T>(endpoint: '/api/xtream' | '/api/m3u', targetUrl: string): Promise<T> {
  const res = await fetch(`${endpoint}?url=${encodeURIComponent(targetUrl)}`);
  if (!res.ok) throw new Error(`تعذر الاتصال بالسيرفر (${res.status}).`);
  return (await res.json()) as T;
}

function isAnimeGroup(group: string, name: string): boolean {
  const text = `${group} ${name}`.toLowerCase();
  return /anime|أنمي|انمي|كرتون|cartoon|animation|أنيميشن|انيميشن|رسوم متحركة/.test(text);
}

function parseAddedAt(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatExpiry(raw: unknown): string | undefined {
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec <= 0) return undefined;
  return new Date(sec * 1000).toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function decodeBase64Utf8(input: string): string {
  try {
    const bin = atob(input);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return input;
  }
}

export function applyLiveFormat(url: string, format: LiveFormat, server: ServerConfig): string {
  if (!url || url.startsWith('demo://')) return url;
  if (server.mode !== 'xt') return url;
  const ext = format === 'ts' ? 'ts' : 'm3u8';
  return url.replace(/\.(m3u8|ts)(\?.*)?$/i, `.${ext}$2`);
}

export async function loadXtreamCatalog(
  server: ServerConfig,
  liveFormat: LiveFormat
): Promise<{ items: MediaItem[]; expiry?: string }> {
  const base = xtreamBase(server);
  if (!base || !server.user || !server.pass) {
    throw new Error('بيانات سيرفر Xtream غير مكتملة.');
  }

  const user = encodeURIComponent(server.user);
  const pass = encodeURIComponent(server.pass);
  const liveExt = liveFormat === 'ts' ? 'ts' : 'm3u8';

  const [authRes, liveCats, liveStreams, vodCats, vodStreams, seriesCats, seriesList] = await Promise.all([
    fetchJsonViaProxy<any>('/api/xtream', xtreamApiUrl(server)).catch(() => null),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_live_categories')).catch(() => []),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_live_streams')).catch(() => []),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_vod_categories')).catch(() => []),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_vod_streams')).catch(() => []),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_series_categories')).catch(() => []),
    fetchJsonViaProxy<any[]>('/api/xtream', xtreamApiUrl(server, 'get_series')).catch(() => []),
  ]);

  if (
    (!Array.isArray(liveStreams) || liveStreams.length === 0) &&
    (!Array.isArray(vodStreams) || vodStreams.length === 0) &&
    (!Array.isArray(seriesList) || seriesList.length === 0)
  ) {
    throw new Error('لم يتم العثور على قوائم من هذا السيرفر. تحقق من البيانات أو الاتصال.');
  }

  const catMap = (arr: any[]) => {
    const m = new Map<string, string>();
    if (Array.isArray(arr)) {
      for (const c of arr) {
        if (c?.category_id != null && c?.category_name) {
          m.set(String(c.category_id), String(c.category_name));
        }
      }
    }
    return m;
  };

  const liveCatMap = catMap(liveCats);
  const vodCatMap = catMap(vodCats);
  const seriesCatMap = catMap(seriesCats);

  const items: MediaItem[] = [];

  if (Array.isArray(liveStreams)) {
    for (const s of liveStreams) {
      const id = String(s.stream_id ?? '');
      if (!id) continue;
      const name = String(s.name || `قناة ${id}`);
      const group = liveCatMap.get(String(s.category_id)) || 'بث مباشر';
      items.push({
        id: `xt-live-${id}`,
        streamId: id,
        num: Number(s.num) || undefined,
        name,
        kind: 'live',
        group,
        url: `${base}/live/${user}/${pass}/${id}.${liveExt}`,
        image: s.stream_icon || undefined,
        fallbackTone: toneFor(name),
        addedAt: parseAddedAt(s.added),
      });
    }
  }

  if (Array.isArray(vodStreams)) {
    for (const v of vodStreams) {
      const id = String(v.stream_id ?? '');
      if (!id) continue;
      const name = String(v.name || `فيلم ${id}`);
      const group = vodCatMap.get(String(v.category_id)) || 'أفلام';
      const ext = String(v.container_extension || 'mp4');
      items.push({
        id: `xt-vod-${id}`,
        streamId: id,
        name,
        kind: isAnimeGroup(group, name) ? 'anime' : 'vod',
        group,
        url: `${base}/movie/${user}/${pass}/${id}.${ext}`,
        image: v.stream_icon || undefined,
        fallbackTone: toneFor(name),
        rating: v.rating ? String(v.rating) : undefined,
        addedAt: parseAddedAt(v.added),
      });
    }
  }

  if (Array.isArray(seriesList)) {
    for (const sr of seriesList) {
      const id = String(sr.series_id ?? '');
      if (!id) continue;
      const name = String(sr.name || `مسلسل ${id}`);
      const group = seriesCatMap.get(String(sr.category_id)) || 'مسلسلات';
      items.push({
        id: `xt-ser-${id}`,
        seriesId: id,
        name,
        kind: isAnimeGroup(group, name) ? 'anime' : 'series',
        group,
        image: sr.cover || undefined,
        fallbackTone: toneFor(name),
        rating: sr.rating ? String(sr.rating) : undefined,
        year: sr.releaseDate ? String(sr.releaseDate).slice(0, 4) : undefined,
        genre: sr.genre ? String(sr.genre) : undefined,
        plot: sr.plot ? String(sr.plot) : undefined,
        cast: sr.cast ? String(sr.cast) : undefined,
        director: sr.director ? String(sr.director) : undefined,
        addedAt: parseAddedAt(sr.last_modified),
      });
    }
  }

  return {
    items,
    expiry: formatExpiry(authRes?.user_info?.exp_date),
  };
}

function parseM3uText(text: string): MediaItem[] {
  const lines = text.split(/\r?\n/);
  const items: MediaItem[] = [];
  let pendingInfo: { name: string; group: string; logo?: string } | null = null;
  const nowSec = Math.floor(Date.now() / 1000);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const comma = line.lastIndexOf(',');
      const name = comma >= 0 ? line.slice(comma + 1).trim() : 'قناة';
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      pendingInfo = {
        name: name || 'قناة',
        group: groupMatch?.[1]?.trim() || 'عام',
        logo: logoMatch?.[1]?.trim() || undefined,
      };
    } else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
      const info = pendingInfo || { name: `بث ${items.length + 1}`, group: 'عام' };
      const lower = `${info.group} ${info.name} ${line}`.toLowerCase();
      let kind: MediaKind = 'live';
      if (isAnimeGroup(info.group, info.name)) kind = 'anime';
      else if (/\/movie\/|\.(mp4|mkv|avi|mov)$/i.test(lower)) kind = 'vod';
      else if (/\/series\/|s\d{1,2}e\d{1,2}/i.test(lower)) kind = 'series';
      items.push({
        id: `m3u-${items.length}-${info.name.slice(0, 12)}`,
        num: items.length + 1,
        name: info.name,
        kind,
        group: info.group,
        url: line,
        image: info.logo,
        fallbackTone: toneFor(info.name),
        addedAt: nowSec - items.length,
      });
      pendingInfo = null;
    }
  }
  return items;
}

export async function loadM3uServer(server: ServerConfig): Promise<MediaItem[]> {
  let text = server.m3uText || '';
  if (!text && server.m3uUrl) {
    const res = await fetch(`/api/m3u?url=${encodeURIComponent(server.m3uUrl)}`);
    if (!res.ok) throw new Error(`تعذر تحميل قائمة M3U (${res.status}).`);
    text = await res.text();
  }
  if (!text || !text.includes('#EXT')) {
    throw new Error('محتوى قائمة M3U غير صالح أو فارغ.');
  }
  return parseM3uText(text);
}

export async function loadStalkerCatalog(server: ServerConfig): Promise<MediaItem[]> {
  const portal = (server.portalUrl || server.host || '').trim().replace(/\/+$/, '');
  const mac = (server.mac || '').trim().toUpperCase();
  if (!portal || !mac) {
    throw new Error('بيانات بوابة Stalker Portal غير مكتملة.');
  }

  const endpointBase = portal.endsWith('.php') ? portal : `${portal}/portal.php`;
  const callStalker = async (params: Record<string, string>, token?: string) => {
    const qs = new URLSearchParams(params).toString();
    const targetUrl = `${endpointBase}?${qs}`;
    const res = await fetch(
      `/api/stalker?url=${encodeURIComponent(targetUrl)}&mac=${encodeURIComponent(mac)}`,
      { headers: token ? { 'x-stalker-token': token } : undefined }
    );
    if (!res.ok) throw new Error(`تعذر الاتصال ببوابة Stalker (${res.status}).`);
    return (await res.json()) as any;
  };

  const hs = await callStalker({ type: 'stb', action: 'handshake', JsHttpRequest: '1-xml' });
  const token: string = hs?.js?.token || '';
  if (!token) {
    throw new Error('رفضت البوابة المصادقة. تحقق من عنوان البوابة أو عنوان MAC.');
  }

  const [genresRes, chRes] = await Promise.all([
    callStalker({ type: 'itv', action: 'get_genres', JsHttpRequest: '1-xml' }, token).catch(() => null),
    callStalker({ type: 'itv', action: 'get_all_channels', JsHttpRequest: '1-xml' }, token).catch(() => null),
  ]);

  const genreMap = new Map<string, string>();
  const genres = Array.isArray(genresRes?.js) ? genresRes.js : [];
  for (const g of genres) {
    if (g?.id && g?.title) genreMap.set(String(g.id), String(g.title));
  }

  const channels = Array.isArray(chRes?.js?.data) ? chRes.js.data : [];
  if (channels.length === 0) {
    throw new Error('لم يتم العثور على قنوات في هذه البوابة.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  return channels.map((ch: any, idx: number): MediaItem => {
    const rawCmd = String(ch.cmd || '').replace(/^ffmpeg\s+/i, '').trim();
    const name = String(ch.name || `قناة ${idx + 1}`);
    const group = genreMap.get(String(ch.tv_genre_id)) || 'بث مباشر';
    return {
      id: `stalker-live-${ch.id || idx}`,
      num: Number(ch.number) || idx + 1,
      name,
      kind: 'live',
      group,
      url: rawCmd.startsWith('http') ? rawCmd : undefined,
      image: ch.logo && String(ch.logo).startsWith('http') ? String(ch.logo) : undefined,
      fallbackTone: toneFor(name),
      addedAt: nowSec - idx,
    };
  });
}

export async function fetchXtreamEpg(
  server: ServerConfig,
  streamId: string,
  limit = 12
): Promise<EpgProgram[]> {
  const data = await fetchJsonViaProxy<any>(
    '/api/xtream',
    xtreamApiUrl(server, 'get_short_epg', { stream_id: streamId, limit: String(limit) })
  );
  const listings = Array.isArray(data?.epg_listings) ? data.epg_listings : [];
  const nowSec = Math.floor(Date.now() / 1000);

  return listings.map((entry: any, idx: number) => {
    const start = Number(entry.start_timestamp) || 0;
    const end = Number(entry.stop_timestamp) || 0;
    const isCurrent = start > 0 && end > start && nowSec >= start && nowSec <= end;
    const progress = isCurrent ? Math.round(((nowSec - start) / (end - start)) * 100) : 0;
    const fmt = (ts: number) =>
      ts > 0 ? new Date(ts * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '--:--';
    return {
      id: String(entry.id || `epg-${idx}`),
      title: decodeBase64Utf8(String(entry.title || '')),
      description: entry.description ? decodeBase64Utf8(String(entry.description)) : undefined,
      startTime: fmt(start),
      endTime: fmt(end),
      progress,
      isCurrent,
    };
  });
}

export async function fetchXtreamVodInfo(
  server: ServerConfig,
  item: MediaItem
): Promise<Partial<MediaItem>> {
  if (!item.streamId) return {};
  const data = await fetchJsonViaProxy<any>(
    '/api/xtream',
    xtreamApiUrl(server, 'get_vod_info', { vod_id: item.streamId })
  );
  const info = data?.info || {};
  return {
    plot: info.plot || info.description || undefined,
    cast: info.cast || info.actors || undefined,
    director: info.director || undefined,
    genre: info.genre || undefined,
    rating: info.rating ? String(info.rating) : undefined,
    year: info.releasedate ? String(info.releasedate).slice(0, 4) : undefined,
    durationSec: Number(info.duration_secs) || undefined,
  };
}

export async function fetchXtreamSeriesEpisodes(
  server: ServerConfig,
  item: MediaItem
): Promise<{ info: Partial<MediaItem>; episodes: EpisodeItem[] }> {
  if (!item.seriesId) return { info: {}, episodes: [] };
  const base = xtreamBase(server);
  const user = encodeURIComponent(server.user || '');
  const pass = encodeURIComponent(server.pass || '');
  const data = await fetchJsonViaProxy<any>(
    '/api/xtream',
    xtreamApiUrl(server, 'get_series_info', { series_id: item.seriesId })
  );
  const infoObj = data?.info || {};
  const episodesObj = data?.episodes || {};
  const episodes: EpisodeItem[] = [];

  for (const [seasonKey, epArr] of Object.entries(episodesObj)) {
    const season = Number(seasonKey) || 1;
    if (!Array.isArray(epArr)) continue;
    for (const ep of epArr) {
      const epId = String(ep.id ?? '');
      if (!epId) continue;
      const ext = String(ep.container_extension || 'mp4');
      episodes.push({
        id: `xt-ep-${epId}`,
        parentId: item.id,
        parentTitle: item.name,
        kind: item.kind === 'anime' ? 'anime' : 'series',
        season,
        number: Number(ep.episode_num) || episodes.length + 1,
        title: String(ep.title || `الحلقة ${ep.episode_num || episodes.length + 1}`),
        url: `${base}/series/${user}/${pass}/${epId}.${ext}`,
        image: ep.info?.movie_image || item.image,
        durationSec: Number(ep.info?.duration_secs) || 2700,
      });
    }
  }

  episodes.sort((a, b) => a.season - b.season || a.number - b.number);

  return {
    info: {
      plot: infoObj.plot || undefined,
      cast: infoObj.cast || undefined,
      director: infoObj.director || undefined,
      genre: infoObj.genre || undefined,
      rating: infoObj.rating ? String(infoObj.rating) : undefined,
      year: infoObj.releaseDate ? String(infoObj.releaseDate).slice(0, 4) : undefined,
    },
    episodes,
  };
}

function classifyLeague(name: string): MatchItem['category'] {
  const s = name.toLowerCase();
  if (/egypt|مصري|egyptian/.test(s)) return 'egy';
  if (/premier league|england|english|fa cup|carabao|إنجليز/.test(s)) return 'eng';
  if (/champions league|europa|conference|la liga|serie a|bundesliga|ligue 1|uefa|أوروب/.test(s)) return 'europe';
  if (/world cup|euro|afcon|nations|friendly|qualif|منتخب|أفريقيا|كأس العالم/.test(s)) return 'nations';
  return 'other';
}

function ymdToIso(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

export function matchNotices(_offset: number): string[] {
  const settings = loadSettings();
  const list: string[] = [];
  if (!settings.footballDataKey) {
    list.push('لإضافة بيانات إضافية من football-data.org (الدوريات الأوروبية والبطولات الكبرى)، أضف المفتاح من صفحة الإعدادات.');
  }
  if (!settings.apiFootballKey) {
    list.push('لإظهار مباريات الدوري المصري عبر API-Football، أضف المفتاح من صفحة الإعدادات.');
  }
  return list;
}

export async function fetchLiveMatches(dateYmd: string): Promise<MatchItem[]> {
  const settings = loadSettings();
  const iso = ymdToIso(dateYmd);
  const out: MatchItem[] = [];
  const seen = new Set<string>();

  // 1) ESPN Soccer scoreboard (always works without key)
  const espnRes = await fetch(`/api/matches?date=${encodeURIComponent(dateYmd)}`);
  if (espnRes.ok) {
    const data = await espnRes.json();
    const events = Array.isArray(data?.events) ? data.events : [];
    for (const ev of events) {
      const comp = ev.competitions?.[0];
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      const home = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
      const away = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];
      if (!home || !away) continue;
      const state = ev.status?.type?.state || 'pre';
      const league = String(ev.season?.slug || comp?.notes?.[0]?.headline || ev.shortName || 'كرة قدم');
      const leagueName = String(data?.leagues?.[0]?.name || league);
      const item: MatchItem = {
        id: String(ev.id),
        league: leagueName,
        category: classifyLeague(leagueName),
        status: String(ev.status?.type?.name || state),
        live: state === 'in',
        done: state === 'post',
        clock: String(ev.status?.displayClock || ''),
        detail: String(ev.status?.type?.shortDetail || ev.status?.type?.detail || ''),
        home: String(home.team?.shortDisplayName || home.team?.displayName || 'Home'),
        away: String(away.team?.shortDisplayName || away.team?.displayName || 'Away'),
        homeScore: String(home.score ?? '-'),
        awayScore: String(away.score ?? '-'),
        venue: comp?.venue?.fullName || undefined,
      };
      const key = `${item.home.toLowerCase()}|${item.away.toLowerCase()}`;
      seen.add(key);
      out.push(item);
    }
  }

  // 2) Optional football-data.org matches
  if (settings.footballDataKey) {
    try {
      const res = await fetch(`/api/fd?from=${iso}&to=${iso}`, {
        headers: { 'X-Auth-Token': settings.footballDataKey },
      });
      if (res.ok) {
        const data = await res.json();
        for (const m of Array.isArray(data?.matches) ? data.matches : []) {
          const home = String(m.homeTeam?.shortName || m.homeTeam?.name || '');
          const away = String(m.awayTeam?.shortName || m.awayTeam?.name || '');
          const key = `${home.toLowerCase()}|${away.toLowerCase()}`;
          if (!home || !away || seen.has(key)) continue;
          seen.add(key);
          const status = String(m.status || '');
          const live = status === 'IN_PLAY' || status === 'PAUSED' || status === 'LIVE';
          const done = status === 'FINISHED';
          const league = String(m.competition?.name || 'أوروبا');
          out.push({
            id: `fd-${m.id}`,
            league,
            category: classifyLeague(league),
            status,
            live,
            done,
            clock: live ? 'مباشر' : '',
            detail: done
              ? 'انتهت'
              : new Date(m.utcDate).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            home,
            away,
            homeScore: m.score?.fullTime?.home != null ? String(m.score.fullTime.home) : '-',
            awayScore: m.score?.fullTime?.away != null ? String(m.score.fullTime.away) : '-',
          });
        }
      }
    } catch {
      // Optional provider failed silently
    }
  }

  // 3) Optional API-Football matches
  if (settings.apiFootballKey) {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
      const res = await fetch(`/api/af?date=${iso}&tz=${encodeURIComponent(tz)}`, {
        headers: { 'x-apisports-key': settings.apiFootballKey },
      });
      if (res.ok) {
        const data = await res.json();
        for (const row of Array.isArray(data?.response) ? data.response : []) {
          const home = String(row.teams?.home?.name || '');
          const away = String(row.teams?.away?.name || '');
          const key = `${home.toLowerCase()}|${away.toLowerCase()}`;
          if (!home || !away || seen.has(key)) continue;
          seen.add(key);
          const short = String(row.fixture?.status?.short || '');
          const live = ['1H', 'HT', '2H', 'ET', 'P', 'LIVE'].includes(short);
          const done = ['FT', 'AET', 'PEN'].includes(short);
          const league = String(row.league?.name || 'كرة قدم');
          out.push({
            id: `af-${row.fixture?.id}`,
            league,
            category: classifyLeague(`${row.league?.country || ''} ${league}`),
            status: short,
            live,
            done,
            clock: row.fixture?.status?.elapsed ? `${row.fixture.status.elapsed}'` : '',
            detail: done ? 'انتهت' : String(row.fixture?.status?.long || short),
            home,
            away,
            homeScore: row.goals?.home != null ? String(row.goals.home) : '-',
            awayScore: row.goals?.away != null ? String(row.goals.away) : '-',
            venue: row.fixture?.venue?.name || undefined,
          });
        }
      }
    } catch {
      // Optional provider failed silently
    }
  }

  out.sort((a, b) => Number(b.live) - Number(a.live) || Number(a.done) - Number(b.done));
  return out;
}

export async function fetchMatchDetail(id: string): Promise<MatchDetailData> {
  const res = await fetch(`/api/match/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('تعذر جلب تفاصيل المباراة.');
  const data = await res.json();

  const events: MatchDetailData['events'] = [];
  for (const ev of Array.isArray(data?.keyEvents) ? data.keyEvents : []) {
    if (!ev?.text) continue;
    events.push({
      clock: String(ev.clock?.displayValue || ''),
      text: String(ev.text),
    });
  }

  const rosters: MatchDetailData['rosters'] = [];
  for (const r of Array.isArray(data?.rosters) ? data.rosters : []) {
    const players = Array.isArray(r.roster)
      ? r.roster.map((p: any) => ({
          name: String(p.athlete?.displayName || p.athlete?.shortName || ''),
          jersey: String(p.jersey || ''),
          position: String(p.position?.abbreviation || ''),
          starter: Boolean(p.starter),
        }))
      : [];
    rosters.push({
      teamName: String(r.team?.displayName || ''),
      formation: r.formation ? String(r.formation) : undefined,
      players,
    });
  }

  const stats: MatchDetailData['stats'] = [];
  const teams = Array.isArray(data?.boxscore?.teams) ? data.boxscore.teams : [];
  if (teams.length === 2) {
    const homeStats = Array.isArray(teams[0]?.statistics) ? teams[0].statistics : [];
    const awayStats = Array.isArray(teams[1]?.statistics) ? teams[1].statistics : [];
    const awayMap = new Map<string, string>();
    for (const s of awayStats) awayMap.set(String(s.name || s.label), String(s.displayValue ?? '-'));
    for (const s of homeStats) {
      const key = String(s.name || s.label);
      stats.push({
        label: String(s.label || key),
        home: String(s.displayValue ?? '-'),
        away: awayMap.get(key) ?? '-',
      });
    }
  }

  return { events, rosters, stats };
}
