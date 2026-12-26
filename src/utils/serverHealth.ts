import type { ServerConfig } from '../types';

export interface ExpiryStatus {
  daysLeft: number | null;
  status: 'ok' | 'soon' | 'expired' | 'unknown';
  label: string;
}

export function getServerExpiryStatus(expiry?: string): ExpiryStatus {
  if (!expiry) return { daysLeft: null, status: 'unknown', label: '' };
  const raw = expiry.trim();
  if (!raw) return { daysLeft: null, status: 'unknown', label: '' };

  let date: Date | null = null;
  if (/^\d{9,13}$/.test(raw)) {
    const num = Number(raw);
    date = new Date(raw.length === 10 ? num * 1000 : num);
  } else {
    // Handle DD/MM/YYYY or DD-MM-YYYY
    const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      date = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    } else {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) date = parsed;
    }
  }

  if (!date || Number.isNaN(date.getTime())) {
    return { daysLeft: null, status: 'unknown', label: raw };
  }

  const now = new Date();
  const diffDays = Math.ceil((date.getTime() - now.getTime()) / 86400000);
  if (diffDays < 0) {
    return { daysLeft: diffDays, status: 'expired', label: 'منتهي' };
  }
  if (diffDays === 0) {
    return { daysLeft: 0, status: 'soon', label: 'ينتهي اليوم' };
  }
  if (diffDays <= 7) {
    return { daysLeft: diffDays, status: 'soon', label: `متبقي ${diffDays} يوم` };
  }
  return { daysLeft: diffDays, status: 'ok', label: `متبقي ${diffDays} يوم` };
}

export async function pingServer(
  server: ServerConfig
): Promise<{ ok: boolean; latencyMs: number }> {
  if (server.mode === 'demo') {
    return { ok: true, latencyMs: 18 };
  }
  const targetUrl =
    server.mode === 'xt' && server.host
      ? `${server.host.replace(/\/+$/, '')}/player_api.php`
      : server.mode === 'stalker' && server.portalUrl
        ? server.portalUrl
        : server.m3uUrl || '';

  if (!targetUrl) {
    return { ok: true, latencyMs: 0 };
  }

  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    await fetch(targetUrl, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    return { ok: true, latencyMs };
  } catch {
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    return { ok: false, latencyMs };
  } finally {
    clearTimeout(timer);
  }
}
