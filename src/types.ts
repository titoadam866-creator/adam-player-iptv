export type AppPage =
  | 'home'
  | 'addAccount'
  | 'radio'
  | 'browser'
  | 'matches'
  | 'history'
  | 'search'
  | 'settings'
  | 'servers';

export type MediaKind = 'live' | 'vod' | 'series' | 'anime';

export type PlayerEngine = 'hls_pro' | 'native_html5' | 'external';

export type BufferProfile = 'small' | 'medium' | 'large';

export type LiveFormat = 'hls' | 'ts';

export type ClockFormat = 'device' | '24h' | '12h';

export type SubtitleMode = 'off' | 'ai' | 'online';

export type HomeBgClarity = 'low' | 'medium' | 'high';

export type TileBorderStyle = 'category' | 'gold';

export type AspectMode = 'contain' | 'cover' | 'fill';

export interface ServerConfig {
  id: string;
  label: string;
  mode: 'demo' | 'xt' | 'm3u' | 'stalker';
  host?: string;
  user?: string;
  pass?: string;
  m3uUrl?: string;
  m3uText?: string;
  portalUrl?: string;
  mac?: string;
  expiry?: string;
}

export interface RadioStation {
  id: string;
  name: string;
  category: 'quran' | 'egypt' | 'artists' | 'arab' | 'custom';
  subtitle: string;
  url: string;
  accent?: string;
  isCustom?: boolean;
}

export interface SubtitleCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface LocalAudioTrack {
  id: string;
  name: string;
  url: string;
}

export interface AppSettings {
  player: PlayerEngine;
  buffer: BufferProfile;
  liveFormat: LiveFormat;
  clockFormat: ClockFormat;
  autoNextEpisode: boolean;
  parentalPin: string;
  lockedCategories: string[];
  footballDataKey?: string;
  apiFootballKey?: string;
  homeBgClarity?: HomeBgClarity;
  tileBorderStyle?: TileBorderStyle;
  preferredSubtitleMode?: SubtitleMode;
  preferredAudioLang?: string;
  aspectMode?: AspectMode;
  showScoreTicker?: boolean;
}

export interface EpgProgram {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  progress: number;
  isCurrent: boolean;
}

export interface EpisodeItem {
  id: string;
  parentId: string;
  parentTitle: string;
  kind: 'series' | 'anime';
  season: number;
  number: number;
  title: string;
  url: string;
  image?: string;
  durationSec: number;
}

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  group: string;
  num?: number;
  url?: string;
  image?: string;
  fallbackTone?: 'navy' | 'purple' | 'blue' | 'gold' | 'emerald' | 'slate';
  streamId?: string;
  seriesId?: string;
  durationSec?: number;
  addedAt: number;
  rating?: string;
  year?: string;
  genre?: string;
  plot?: string;
  cast?: string;
  director?: string;
  quality?: string;
  epg?: EpgProgram[];
  episodes?: EpisodeItem[];
  isDemo?: boolean;
}

export interface ActivePlayback {
  key: string;
  name: string;
  parentTitle?: string;
  url: string;
  kind: MediaKind;
  group: string;
  image?: string;
  fallbackTone?: MediaItem['fallbackTone'];
  durationSec: number;
  startSec: number;
  epg?: EpgProgram[];
  streamId?: string;
  seriesId?: string;
  episodeQueue?: EpisodeItem[];
  episodeIndex?: number;
  isDemo?: boolean;
  isLocalFile?: boolean;
}

export interface HistoryEntry {
  id: string;
  url: string;
  name: string;
  parentTitle?: string;
  group: string;
  kind: MediaKind;
  image?: string;
  fallbackTone?: MediaItem['fallbackTone'];
  posSec: number;
  durSec: number;
  seriesId?: string;
  isDemo?: boolean;
  updatedAt: number;
}

export interface MatchItem {
  id: string;
  league: string;
  category: 'egy' | 'eng' | 'europe' | 'nations' | 'other';
  status: string;
  live: boolean;
  done: boolean;
  clock: string;
  detail: string;
  home: string;
  away: string;
  homeScore: string;
  awayScore: string;
  venue?: string;
}

export interface MatchDetailData {
  events: { clock: string; text: string }[];
  rosters: {
    teamName: string;
    formation?: string;
    players: { name: string; jersey: string; position: string; starter: boolean }[];
  }[];
  stats: { label: string; home: string; away: string }[];
}
