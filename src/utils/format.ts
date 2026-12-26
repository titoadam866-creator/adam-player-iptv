import type { ClockFormat } from '../types';

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatClock(date: Date, mode: ClockFormat): string {
  const opts: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    ...(mode === '24h' ? { hour12: false } : mode === '12h' ? { hour12: true } : {}),
  };
  return date.toLocaleTimeString('en-US', opts);
}

export function formatRelativeArabic(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'الآن';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? 'منذ دقيقة' : mins === 2 ? 'منذ دقيقتين' : `منذ ${mins} دقائق`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs === 1 ? 'منذ ساعة' : hrs === 2 ? 'منذ ساعتين' : `منذ ${hrs} ساعات`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'أمس';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}

export function formatDateParam(dayOffset: number): string {
  const d = new Date(Date.now() + dayOffset * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildVlcLink(url: string): string {
  if (!isSafeHttpUrl(url)) return '#';
  return `vlc://${url}`;
}

export function buildMxPlayerLink(url: string, title: string): string {
  if (!isSafeHttpUrl(url)) return '#';
  const encodedTitle = encodeURIComponent(title || 'Video');
  return `intent:${url}#Intent;package=com.mxtech.videoplayer.ad;S.title=${encodedTitle};type=video/*;end`;
}
