import type { SubtitleCue } from '../types';

function parseTimestamp(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function parseSubtitles(raw: string): SubtitleCue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = text.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let idx = 1;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('WEBVTT') || lines[0].startsWith('NOTE')) continue;

    let timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx < 0) continue;
    const timeLine = lines[timeLineIdx];
    const [startRaw, endPart] = timeLine.split('-->');
    if (!startRaw || !endPart) continue;
    const endRaw = endPart.trim().split(/\s+/)[0];
    const startSec = parseTimestamp(startRaw);
    const endSec = parseTimestamp(endRaw);
    const content = lines
      .slice(timeLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!content) continue;
    cues.push({ index: idx++, startSec, endSec: Math.max(endSec, startSec + 1), text: content });
  }
  return cues;
}

export function findActiveCue(cues: SubtitleCue[], timeSec: number): SubtitleCue | null {
  if (!cues.length) return null;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (timeSec >= c.startSec && timeSec <= c.endSec) return c;
  }
  return null;
}

export const DEMO_SOURCE_CUES: SubtitleCue[] = [
  { index: 1, startSec: 0, endSec: 6, text: 'We have to get out of here before sunrise.' },
  { index: 2, startSec: 6, endSec: 12, text: 'Did you hear that sound coming from the north gate?' },
  { index: 3, startSec: 12, endSec: 19, text: 'Stay close to me and keep your eyes on the horizon.' },
  { index: 4, startSec: 19, endSec: 26, text: 'There is still time to save everyone if we move now.' },
  { index: 5, startSec: 26, endSec: 34, text: 'The signal is getting stronger with every single step.' },
  { index: 6, startSec: 34, endSec: 42, text: 'Whatever happens tonight, we face it together.' },
];
