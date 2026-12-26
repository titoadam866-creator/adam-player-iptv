import { Trash2, Play } from 'lucide-react';
import type { HistoryEntry } from '../types';
import { formatDuration, formatRelativeArabic } from '../utils/format';
import { MediaPoster } from './MediaPoster';

interface HistoryViewProps {
  entries: HistoryEntry[];
  positions: Record<string, number>;
  onSelectEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (url: string) => void;
  onClearAll: () => void;
}

const KIND_LABELS: Record<HistoryEntry['kind'], string> = {
  live: 'مباشر',
  vod: 'فيلم',
  series: 'مسلسل',
  anime: 'أنمي',
};

export function HistoryView({
  entries,
  positions,
  onSelectEntry,
  onDeleteEntry,
  onClearAll,
}: HistoryViewProps) {
  return (
    <main className="flex-1 w-full max-w-[1160px] mx-auto px-5 md:px-8 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">آخر المشاهدات</h1>
          <p className="mt-1 text-sm text-slate-300/80">
            استكمل من حيث توقفت أو ابدأ من جديد لأي عمل شاهدته مؤخراً
          </p>
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#151A3A] border border-[#C9A24B]/30 hover:border-red-400/60 hover:text-red-200 text-sm text-slate-200 cursor-pointer"
          >
            <Trash2 size={15} />
            مسح السجل
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#121736]/75 border border-[#C9A24B]/20 text-center">
          <p className="text-sm text-slate-300">لا توجد مشاهدات سابقة بعد.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#C9A24B]/15 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 overflow-hidden">
          {entries.map((entry) => {
            const pos = entry.kind === 'live' ? 0 : positions[entry.url] ?? entry.posSec;
            const pct =
              entry.kind !== 'live' && entry.durSec > 0 && pos > 0
                ? Math.min(100, Math.round((pos / entry.durSec) * 100))
                : 0;

            return (
              <div
                key={entry.url}
                className="p-4 flex items-center gap-4 hover:bg-white/5 transition-colors"
              >
                <div className="w-16 h-20 rounded-lg overflow-hidden border border-[#C9A24B]/25 bg-[#0B1028] shrink-0">
                  <MediaPoster
                    src={entry.image}
                    alt={entry.name}
                    kind={entry.kind}
                    tone={entry.fallbackTone}
                    iconSize={22}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs text-[#E8B94B] font-medium">
                    {KIND_LABELS[entry.kind]} · {entry.group} · {formatRelativeArabic(entry.updatedAt)}
                  </div>
                  <p className="mt-0.5 text-base font-semibold text-white truncate">
                    {entry.parentTitle ? `${entry.parentTitle} — ` : ''}
                    {entry.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-300/80 font-tabular">
                    {entry.kind === 'live'
                      ? 'قناة بث مباشر'
                      : pos > 10
                      ? `توقفت عند ${formatDuration(pos)}${entry.durSec > 0 ? ` / ${formatDuration(entry.durSec)}` : ''}`
                      : 'من البداية'}
                  </p>
                  {pct > 1 && (
                    <div className="mt-2 h-1.5 max-w-sm rounded-full bg-[#070A1C] overflow-hidden">
                      <div className="h-full bg-[#3D7BFF] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play size={13} className="fill-current" />
                    {entry.kind !== 'live' && pos > 10 ? 'استكمال' : 'تشغيل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.url)}
                    aria-label={`حذف ${entry.name} من السجل`}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
