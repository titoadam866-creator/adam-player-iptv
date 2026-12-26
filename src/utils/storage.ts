import type { AppSettings, HistoryEntry, ServerConfig } from '../types';

export const DEFAULT_DEMO_SERVER: ServerConfig = {
  id: 'demo',
  label: 'المكتبة التجريبية المدمجة',
  mode: 'demo',
};

const DEFAULT_SETTINGS: AppSettings = {
  player: 'hls_pro',
  buffer: 'medium',
  liveFormat: 'hls',
  clockFormat: 'device',
  autoNextEpisode: true,
  parentalPin: '',
  lockedCategories: [],
  footballDataKey: '',
  apiFootballKey: '',
  homeBgClarity: 'medium',
  tileBorderStyle: 'category',
  preferredSubtitleMode: 'off',
  preferredAudioLang: '',
  aspectMode: 'contain',
  showScoreTicker: true,
};

const KEYS = {
  servers: 'adam:servers',
  activeServer: 'adam:activeServer',
  settings: 'adam:settings',
  favorites: 'adam:favorites',
  history: 'adam:history',
  positions: 'adam:positions',
  alerts: 'adam:matchAlerts',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or unavailable
  }
}

export function loadServers(): ServerConfig[] {
  const list = readJson<ServerConfig[]>(KEYS.servers, []);
  if (!Array.isArray(list)) return [DEFAULT_DEMO_SERVER];
  const hasDemo = list.some((s) => s.id === DEFAULT_DEMO_SERVER.id);
  return hasDemo ? list : [DEFAULT_DEMO_SERVER, ...list];
}

export function saveServers(servers: ServerConfig[]): void {
  writeJson(KEYS.servers, servers);
}

export function loadActiveServerId(): string {
  try {
    return localStorage.getItem(KEYS.activeServer) || DEFAULT_DEMO_SERVER.id;
  } catch {
    return DEFAULT_DEMO_SERVER.id;
  }
}

export function saveActiveServerId(id: string): void {
  try {
    localStorage.setItem(KEYS.activeServer, id);
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  const saved = readJson<Partial<AppSettings>>(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings: AppSettings): void {
  writeJson(KEYS.settings, settings);
}

export function loadFavorites(): string[] {
  const list = readJson<string[]>(KEYS.favorites, []);
  return Array.isArray(list) ? list : [];
}

export function saveFavorites(favorites: string[]): void {
  writeJson(KEYS.favorites, favorites);
}

export function loadHistory(): HistoryEntry[] {
  const list = readJson<HistoryEntry[]>(KEYS.history, []);
  return Array.isArray(list) ? list : [];
}

export function saveHistory(history: HistoryEntry[]): void {
  writeJson(KEYS.history, history);
}

export function loadPositions(): Record<string, number> {
  const map = readJson<Record<string, number>>(KEYS.positions, {});
  return map && typeof map === 'object' ? map : {};
}

export function savePositions(positions: Record<string, number>): void {
  writeJson(KEYS.positions, positions);
}

export function loadMatchAlerts(): string[] {
  const list = readJson<string[]>(KEYS.alerts, []);
  return Array.isArray(list) ? list : [];
}

export function saveMatchAlerts(alerts: string[]): void {
  writeJson(KEYS.alerts, alerts);
}
