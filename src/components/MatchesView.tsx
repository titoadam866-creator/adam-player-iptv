import { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, RefreshCw, Search, Tv, X } from 'lucide-react';
import type { MatchDetailData, MatchItem } from '../types';
import { formatDateParam } from '../utils/format';
import { fetchLiveMatches, matchNotices, fetchMatchDetail } from '../utils/iptv';

interface MatchesViewProps {
  alertIds: string[];
  onToggleAlert: (match: MatchItem) => void;
  onFindBroadcastChannel: (query: string, match?: MatchItem) => void;
}

const DAY_TABS = [
  { offset: -1, label: 'أمس' },
  { offset: 0, label: 'اليوم' },
  { offset: 1, label: 'غداً' },
  ...[2, 3, 4, 5, 6].map((offset) => ({
    offset,
    label: new Date(Date.now() + offset * 86400000).toLocaleDateString('ar-EG', { weekday: 'long' }),
  })),
];

const LEAGUE_TABS = [
  { id: 'all', label: 'كل البطولات' },
  { id: 'egy', label: 'المصري' },
  { id: 'eng', label: 'الإنجليزي' },
  { id: 'europe', label: 'الأوروبية' },
  { id: 'nations', label: 'المنتخبات' },
] as const;

const MODE_TABS: { id: 'all' | 'live' | 'alerts'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'live', label: 'مباشر الآن' },
  { id: 'alerts', label: 'التنبيهات' },
];

export function MatchesView({ alertIds, onToggleAlert, onFindBroadcastChannel }: MatchesViewProps) {
  const [dayOffset, setDayOffset] = useState(0);
  const [mode, setMode] = useState<'all' | 'live' | 'alerts'>('all');
  const [query, setQuery] = useState('');
  const [league, setLeague] = useState<(typeof LEAGUE_TABS)[number]['id']>('all');
  const [notices, setNotices] = useState<string[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [detail, setDetail] = useState<MatchDetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadMatches = (offset: number) => {
    setLoading(true);
    setError(null);
    fetchLiveMatches(formatDateParam(offset))
      .then((res) => {
        setMatches(res);
        setNotices(matchNotices(offset));
      })
      .catch(() => setError('تعذر جلب جدول المباريات المباشرة حالياً. تأكد من الاتصال ثم أعد المحاولة.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMatches(dayOffset);
  }, [dayOffset]);

  const openDetail = (match: MatchItem) => {
    setSelectedMatch(match);
    setDetail(null);
    setDetailLoading(true);
    fetchMatchDetail(match.id)
      .then((d) => setDetail(d))
      .catch(() => setDetail({ events: [], rosters: [], stats: [] }))
      .finally(() => setDetailLoading(false));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return matches.filter((m) => {
      if (league !== 'all' && m.category !== league) return false;
      if (mode === 'live' && !m.live) return false;
      if (mode === 'alerts' && !alertIds.includes(m.id)) return false;
      if (q && !`${m.home} ${m.away} ${m.league}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [matches, mode, query, alertIds, league]);

  return (
    <main className="flex-1 w-full max-w-[1280px] mx-auto px-5 md:px-8 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">
            المباريات والنتائج
          </h1>
          <p className="mt-1 text-sm text-slate-300/80">
            نتائج لحظية وتشكيلات وأحداث وتنبيهات الأهداف
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadMatches(dayOffset)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#151A3A] border border-[#C9A24B]/35 hover:border-[#C9A24B] text-sm text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          تحديث النتائج
        </button>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1028] border border-[#C9A24B]/22 max-w-full overflow-x-auto">
          {DAY_TABS.map((d) => (
            <button
              key={d.offset}
              type="button"
              onClick={() => setDayOffset(d.offset)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap ${
                dayOffset === d.offset ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1028] border border-[#C9A24B]/22">
          {MODE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap ${
                mode === t.id ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن فريق أو بطولة..."
            className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#121736] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {LEAGUE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setLeague(t.id)}
            className={`px-3.5 py-1.5 rounded-full text-sm border cursor-pointer ${
              league === t.id
                ? 'bg-[#C9A24B] border-[#C9A24B] text-[#070A1C] font-semibold'
                : 'bg-[#121736] border-[#C9A24B]/30 text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!loading && notices.map((n) => (
        <p key={n} className="px-4 py-2.5 rounded-xl bg-[#C9A24B]/10 border border-[#C9A24B]/30 text-xs text-[#E8B94B]">{n}</p>
      ))}

      {/* Matches List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-[#121736]/60 border border-[#C9A24B]/15 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-xl bg-[#121736]/80 border border-red-400/30 text-center text-sm text-red-100">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#121736]/75 border border-[#C9A24B]/20 text-center text-sm text-slate-300">
          {mode === 'alerts'
            ? 'لم تفعّل أي تنبيهات مباريات بعد. اضغط على أيقونة الجرس بجانب أي مباراة لتفعيل التنبيه.'
            : 'لا توجد مباريات مطابقة للفلتر الحالي.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((m) => {
            const hasAlert = alertIds.includes(m.id);
            return (
              <div
                key={m.id}
                className="adam-glass-card rounded-2xl hover:border-[#F5C563]/65 transition-all p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-[#E8B94B] font-medium truncate">
                    {m.league}
                    <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                    <span className={m.live ? 'text-[#3D7BFF] font-semibold' : 'text-slate-300'}>
                      {m.live ? `مباشر ${m.clock}` : m.detail}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleAlert(m)}
                    aria-label={hasAlert ? 'إلغاء تنبيه المباراة' : 'تفعيل تنبيه المباراة'}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      hasAlert ? 'text-[#E8B94B]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {hasAlert ? <Bell size={15} className="fill-current" /> : <BellOff size={15} />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => /^\d+$/.test(m.id) && openDetail(m)}
                  className="text-right grid grid-cols-7 items-center gap-2 cursor-pointer"
                >
                  <span className="col-span-3 text-sm md:text-base font-semibold text-white truncate">
                    {m.home}
                  </span>
                  <span className="col-span-1 text-center whitespace-nowrap font-tabular text-base font-bold text-white">
                    {m.homeScore} - {m.awayScore}
                  </span>
                  <span className="col-span-3 text-left text-sm md:text-base font-semibold text-white truncate">
                    {m.away}
                  </span>
                </button>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-400 pt-1.5 border-t border-[#F5C563]/12">
                  <span className="truncate">{m.venue || (/^\d+$/.test(m.id) ? 'عرض التشكيلات والإحصائيات' : '')}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onFindBroadcastChannel(m.category === 'egy' ? 'on sport' : 'bein', m)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#10B981]/18 border border-[#10B981]/40 text-[#6EE7B7] hover:bg-[#10B981]/30 text-[11px] font-bold cursor-pointer"
                    >
                      <Tv size={12} />
                      <span>شاهد</span>
                    </button>
                    <button
                      type="button"
                      hidden={!/^\d+$/.test(m.id)}
                      onClick={() => /^\d+$/.test(m.id) && openDetail(m)}
                      className="text-slate-200 hover:text-[#F5C563] font-medium whitespace-nowrap cursor-pointer"
                    >
                      التفاصيل
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Match Detail Modal */}
      {selectedMatch && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
          <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-[#0E1330] border border-[#C9A24B]/40 flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-[#C9A24B]/20 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#E8B94B] font-medium">
                  {selectedMatch.league} · {selectedMatch.live ? `مباشر ${selectedMatch.clock}` : selectedMatch.detail}
                </p>
                <h2 className="mt-1 font-display text-xl md:text-2xl font-bold text-white font-tabular">
                  {selectedMatch.home} ({selectedMatch.homeScore} - {selectedMatch.awayScore}) {selectedMatch.away}
                </h2>
                {selectedMatch.venue && (
                  <p className="mt-0.5 text-xs text-slate-400">{selectedMatch.venue}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                aria-label="إغلاق تفاصيل المباراة"
                className="p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={19} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-[#C9A24B]/15 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onToggleAlert(selectedMatch)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border ${
                  alertIds.includes(selectedMatch.id)
                    ? 'bg-[#C9A24B]/20 border-[#C9A24B] text-[#E8B94B]'
                    : 'bg-[#171D44] border-[#C9A24B]/30 text-white'
                }`}
              >
                <Bell size={15} />
                {alertIds.includes(selectedMatch.id) ? 'إلغاء التنبيه' : 'تفعيل تنبيه الأهداف'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedMatch;
                  setSelectedMatch(null);
                  onFindBroadcastChannel(target.category === 'egy' ? 'on sport' : 'bein', target);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
              >
                <Tv size={15} />
                فتح القناة الناقلة
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-6">
              {detailLoading ? (
                <p className="text-sm text-slate-300 text-center py-8">
                  جارٍ تحميل التشكيلات والأحداث والإحصائيات...
                </p>
              ) : (
                <>
                  {/* Events */}
                  {detail && detail.events.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-[#E8B94B] mb-2">أحداث المباراة</h3>
                      <div className="divide-y divide-[#C9A24B]/12 rounded-xl bg-[#151A3A]/70 border border-[#C9A24B]/18">
                        {detail.events.map((ev, i) => (
                          <div key={i} className="px-4 py-2.5 flex items-start gap-3 text-sm">
                            <span className="font-tabular text-xs text-[#E8B94B] w-10 shrink-0 pt-0.5">
                              {ev.clock}
                            </span>
                            <span className="text-slate-100 leading-relaxed">{ev.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Lineups */}
                  <div>
                    <h3 className="text-sm font-semibold text-[#E8B94B] mb-2">التشكيلات</h3>
                    {detail && detail.rosters.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {detail.rosters.map((team, idx) => {
                          const starters = team.players.filter((p) => p.starter);
                          const bench = team.players.filter((p) => !p.starter);
                          return (
                            <div
                              key={idx}
                              className="p-4 rounded-xl bg-[#151A3A]/70 border border-[#C9A24B]/18"
                            >
                              <p className="font-semibold text-white text-sm mb-2">
                                {team.teamName}{' '}
                                {team.formation && (
                                  <span className="text-xs text-[#E8B94B] font-tabular">({team.formation})</span>
                                )}
                              </p>
                              <div className="space-y-1 text-xs text-slate-200">
                                {starters.map((p, pi) => (
                                  <div key={pi} className="flex items-center justify-between gap-2">
                                    <span>
                                      <span className="font-tabular text-slate-400 ml-1.5">#{p.jersey}</span>
                                      {p.name}
                                    </span>
                                    <span className="text-slate-400 font-tabular">{p.position}</span>
                                  </div>
                                ))}
                              </div>
                              {bench.length > 0 && (
                                <div className="mt-3 pt-2 border-t border-[#C9A24B]/12">
                                  <p className="text-[11px] text-slate-400 mb-1">البدلاء</p>
                                  <p className="text-xs text-slate-300/80 leading-relaxed">
                                    {bench.map((b) => b.name).join(' · ')}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400">
                        التشكيلة غير متاحة حالياً (تظهر عادة قبل صافرة البداية بساعة).
                      </p>
                    )}
                  </div>

                  {/* Stats */}
                  {detail && detail.stats.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-[#E8B94B] mb-2">الإحصائيات</h3>
                      <div className="divide-y divide-[#C9A24B]/12 rounded-xl bg-[#151A3A]/70 border border-[#C9A24B]/18">
                        {detail.stats.map((row, idx) => (
                          <div key={idx} className="px-4 py-2.5 grid grid-cols-3 items-center text-sm">
                            <span className="font-tabular font-semibold text-white">{row.home}</span>
                            <span className="text-center text-xs text-slate-300">{row.label}</span>
                            <span className="text-left font-tabular font-semibold text-white">{row.away}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
