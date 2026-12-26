import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UA = 'VLC/3.0.18 LibVLC/3.0.18';
const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/';
const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 20 * 1024 * 1024; // 20 MB cap for playlists/API responses
const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/;

const ALLOWED_MATCH_HOSTS = new Set([
  'site.api.espn.com',
  'api.football-data.org',
  'v3.football.api-sports.io',
]);

const ALLOWED_SUBTITLE_HOSTS = new Set([
  'rest.opensubtitles.org',
]);

let cachedAiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::' || norm === '::1') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // unique local
    if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
      return true; // link-local
    }
    if (norm.startsWith('::ffff:')) {
      const mapped = norm.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(raw: string, allowlist?: Set<string>): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('INVALID_URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('INVALID_SCHEME');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('BLOCKED_HOST');
  }
  if (allowlist && !allowlist.has(hostname)) {
    throw new Error('DISALLOWED_HOST');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) throw new Error('BLOCKED_IP');
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('BLOCKED_IP');
  }
  return parsed;
}

async function safeFetch(
  initialUrl: string,
  opts: { allowlist?: Set<string>; extraHeaders?: Record<string, string> } = {}
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertSafePublicUrl(currentUrl, opts.allowlist);
    const headers: Record<string, string> = { 'User-Agent': UA };
    if (hop === 0 && opts.extraHeaders) {
      Object.assign(headers, opts.extraHeaders);
    }
    const response = await fetch(validated.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('BAD_REDIRECT');
      currentUrl = new URL(location, validated).toString();
      continue;
    }
    return response;
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

async function sendProxyResponse(upstream: globalThis.Response, res: Response): Promise<void> {
  const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
  const contentLen = Number(upstream.headers.get('content-length') || '0');
  if (contentLen > MAX_RESPONSE_BYTES) {
    res.status(413).type('text/plain').send('Response too large');
    return;
  }
  const buf = Buffer.from(await upstream.arrayBuffer());
  if (buf.length > MAX_RESPONSE_BYTES) {
    res.status(413).type('text/plain').send('Response too large');
    return;
  }
  res.status(upstream.status).type(contentType).send(buf);
}

function handleProxyError(err: unknown, res: Response): void {
  const code = err instanceof Error ? err.message : '';
  if (
    code === 'INVALID_URL' ||
    code === 'INVALID_SCHEME' ||
    code === 'BLOCKED_HOST' ||
    code === 'BLOCKED_IP' ||
    code === 'DISALLOWED_HOST'
  ) {
    res.status(400).type('text/plain').send('Invalid or blocked target URL');
    return;
  }
  res.status(502).type('text/plain').send('Upstream request failed');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/matches', async (req: Request, res: Response) => {
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    if (!/^\d{8}$/.test(date)) {
      res.status(400).type('text/plain').send('Invalid date');
      return;
    }
    try {
      const upstream = await safeFetch(`${ESPN_BASE}scoreboard?dates=${date}&limit=200`, {
        allowlist: ALLOWED_MATCH_HOSTS,
      });
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get('/api/match/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^\d{3,15}$/.test(id)) {
      res.status(400).type('text/plain').send('Invalid match id');
      return;
    }
    try {
      const upstream = await safeFetch(`${ESPN_BASE}summary?event=${id}`, {
        allowlist: ALLOWED_MATCH_HOSTS,
      });
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get('/api/fd', async (req: Request, res: Response) => {
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    const token = req.get('X-Auth-Token') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || !token) {
      res.status(400).type('text/plain').send('Invalid request');
      return;
    }
    try {
      const upstream = await safeFetch(
        `https://api.football-data.org/v4/matches?dateFrom=${from}&dateTo=${to}`,
        { allowlist: ALLOWED_MATCH_HOSTS, extraHeaders: { 'X-Auth-Token': token } }
      );
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get('/api/af', async (req: Request, res: Response) => {
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    const tz = typeof req.query.tz === 'string' ? req.query.tz : '';
    const apiKey = req.get('x-apisports-key') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !tz || tz.length > 64 || !apiKey) {
      res.status(400).type('text/plain').send('Invalid request');
      return;
    }
    try {
      const upstream = await safeFetch(
        `https://v3.football.api-sports.io/fixtures?date=${date}&timezone=${encodeURIComponent(tz)}`,
        { allowlist: ALLOWED_MATCH_HOSTS, extraHeaders: { 'x-apisports-key': apiKey } }
      );
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get(['/api/xtream', '/api/m3u'], async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    if (!target) {
      res.status(400).type('text/plain').send('Missing url');
      return;
    }
    try {
      const upstream = await safeFetch(target);
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get('/api/stalker', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const mac = typeof req.query.mac === 'string' ? req.query.mac.trim().toUpperCase() : '';
    const token = typeof req.get('x-stalker-token') === 'string' ? req.get('x-stalker-token') || '' : '';
    if (!target || !MAC_REGEX.test(mac)) {
      res.status(400).json({ error: 'عنوان البوابة أو MAC غير صالح.' });
      return;
    }
    try {
      const extraHeaders: Record<string, string> = {
        Cookie: `mac=${encodeURIComponent(mac)}; stb_lang=ar; timezone=Africa/Cairo`,
        'X-User-Agent': 'Model: MAG250; Link: WiFi',
      };
      if (token && /^[A-Za-z0-9._-]{4,512}$/.test(token)) {
        extraHeaders.Authorization = `Bearer ${token}`;
      }
      const upstream = await safeFetch(target, { extraHeaders });
      await sendProxyResponse(upstream, res);
    } catch (err) {
      handleProxyError(err, res);
    }
  });

  app.get('/api/subtitles/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 160) {
      res.status(400).json({ error: 'يرجى إدخال اسم فيلم أو مسلسل للبحث.' });
      return;
    }
    try {
      const searchUrl = `https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}/sublanguageid-ara`;
      const upstream = await safeFetch(searchUrl, {
        allowlist: ALLOWED_SUBTITLE_HOSTS,
        extraHeaders: { 'X-User-Agent': 'TemporaryUserAgent' },
      });
      if (!upstream.ok) {
        res.status(200).json({
          results: [],
          note: 'خدمة البحث المباشر عن الترجمة لم تُرجع نتائج حالياً. يمكنك رفع ملف SRT أو VTT من جهازك مباشرة.',
        });
        return;
      }
      const data = (await upstream.json()) as unknown;
      const list = Array.isArray(data) ? data : [];
      const results = list.slice(0, 12).map((row: Record<string, unknown>, idx: number) => ({
        id: String(row.IDSubtitleFile || idx),
        title: String(row.MovieReleaseName || row.SubFileName || q),
        language: String(row.LanguageName || 'Arabic'),
        format: String(row.SubFormat || 'srt'),
        downloadUrl: typeof row.SubDownloadLink === 'string' ? row.SubDownloadLink : '',
        pageUrl: typeof row.SubtitlesLink === 'string' ? row.SubtitlesLink : '',
      }));
      res.json({
        results,
        note: results.length === 0 ? 'لم يتم العثور على ملفات ترجمة مطابقة. يمكنك رفع ملف SRT أو VTT مباشرة.' : '',
      });
    } catch {
      res.status(200).json({
        results: [],
        note: 'تعذر الوصول إلى خدمة البحث عن الترجمة الآن. يمكنك رفع ملف SRT أو VTT من جهازك.',
      });
    }
  });

  app.post('/api/translate-subtitles', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'ميزة الترجمة بالذكاء الاصطناعي تتطلب تهيئة مفتاح GEMINI_API_KEY على الخادم.',
      });
      return;
    }

    const body = req.body as { cues?: unknown; targetLanguage?: unknown } | undefined;
    if (!body || !Array.isArray(body.cues) || body.cues.length === 0) {
      res.status(400).json({ error: 'لا توجد أسطر ترجمة صالحة للترجمة.' });
      return;
    }
    if (body.cues.length > 100) {
      res.status(400).json({ error: 'الحد الأقصى للدفعة الواحدة هو 100 سطر ترجمة.' });
      return;
    }

    const cleanCues: { index: number; text: string }[] = [];
    for (const item of body.cues) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const index = Number(rec.index);
      const text = typeof rec.text === 'string' ? rec.text.trim() : '';
      if (!Number.isInteger(index) || !text || text.length > 600) continue;
      cleanCues.push({ index, text });
    }

    if (cleanCues.length === 0) {
      res.status(400).json({ error: 'محتوى أسطر الترجمة غير صالح.' });
      return;
    }

    try {
      const responseFormat = {
        type: 'object',
        properties: {
          translations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' },
                text: { type: 'string' },
              },
              required: ['index', 'text'],
            },
          },
        },
        required: ['translations'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a professional subtitle translator. Translate each subtitle cue accurately and naturally into clear, concise Modern Standard Arabic (or natural conversational Arabic suitable for cinema subtitles). Preserve the exact index for every cue and keep translations short enough to read easily on screen.',
        input: JSON.stringify({ cues: cleanCues }),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: responseFormat as Record<string, unknown>,
      });

      const outText = (interaction as { output_text?: string }).output_text || '';
      if (!outText) {
        res.status(502).json({ error: 'لم تُرجع خدمة الذكاء الاصطناعي نص ترجمة.' });
        return;
      }

      const parsed = JSON.parse(outText) as { translations?: { index: number; text: string }[] };
      if (!Array.isArray(parsed.translations)) {
        res.status(502).json({ error: 'تنسيق استجابة الترجمة غير متوقع.' });
        return;
      }

      res.json({ translations: parsed.translations });
    } catch (err) {
      console.error('Subtitle translation error:', err);
      res.status(502).json({ error: 'تعذر ترجمة الأسطر حالياً. حاول مرة أخرى بعد لحظات.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) res.sendFile(indexHtml);
      else res.status(404).send('Build not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adam Player IPTV server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
