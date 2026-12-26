import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Heart,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RadioStation } from '../types';
import { RADIO_CATEGORIES } from '../data/radio';

interface RadioViewProps {
  stations: RadioStation[];
  favorites: string[];
  activeStation: RadioStation | null;
  isPlaying: boolean;
  isBuffering: boolean;
  error: string | null;
  volume: number;
  muted: boolean;
  onSelectStation: (station: RadioStation) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onToggleFavorite: (id: string) => void;
  onAddCustomStation: (station: RadioStation) => void;
  onDeleteCustomStation: (id: string) => void;
  onGoHome: () => void;
}

export function RadioView({
  stations,
  favorites,
  activeStation,
  isPlaying,
  isBuffering,
  error,
  volume,
  muted,
  onSelectStation,
  onTogglePlay,
  onToggleMute,
  onChangeVolume,
  onToggleFavorite,
  onAddCustomStation,
  onDeleteCustomStation,
  onGoHome,
}: RadioViewProps) {
  const [cat, setCat] = useState<RadioStation['category'] | 'all' | 'fav'>('all');
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newError, setNewError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stations.filter((s) => {
      if (cat === 'fav' && !favorites.includes(s.id)) return false;
      if (cat !== 'all' && cat !== 'fav' && s.category !== cat) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.subtitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [stations, cat, query, favorites]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setNewError('');
    const name = newName.trim();
    const url = newUrl.trim();
    if (!name || !/^https?:\/\//i.test(url)) {
      setNewError('أدخل اسم المحطة ورابط بث صالح يبدأ بـ http أو https.');
      return;
    }
    onAddCustomStation({
      id: `radio-custom-${Date.now()}`,
      name,
      subtitle: 'محطة مضافة يدوياً',
      category: 'custom',
      url,
      accent: '#38BDF8',
      isCustom: true,
    });
    setNewName('');
    setNewUrl('');
    setShowAdd(false);
  };

  return (
    <div dir="rtl" className="min-h-dvh bg-[#04091B] text-white pb-24">
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 45% 40% at 15% 15%, rgba(168,85,247,0.22) 0%, transparent 70%), radial-gradient(ellipse 45% 40% at 85% 80%, rgba(14,165,233,0.18) 0%, transparent 70%)',
        }}
      />

      <div className="relative max-w-[1400px] mx-auto px-4 md:px-8 py-5 flex flex-col gap-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onGoHome}
              aria-label="العودة للرئيسية"
              className="p-2.5 rounded-xl bg-[#0D162C] border border-white/15 hover:border-[#38BDF8] text-slate-200 cursor-pointer"
            >
              <ArrowRight size={20} />
            </button>
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-bold flex items-center gap-2.5">
                <Radio size={26} className="text-[#38BDF8]" />
                <span>الراديو العربي والمصري</span>
              </h1>
              <p className="text-xs md:text-sm text-slate-300/80 mt-0.5">
                إذاعة القرآن الكريم • نجوم إف إم • أون سبورت • باقة نجوم الغناء
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن محطة أو فنان..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#0D172E] border border-white/15 focus:border-[#38BDF8] outline-none text-sm text-white placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="h-10 px-4 rounded-xl bg-gradient-to-l from-[#0284C7] to-[#6D28D9] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus size={16} />
              إضافة محطة
            </button>
          </div>
        </header>

        {/* Active Station Banner */}
        {activeStation && (
          <section className="p-5 rounded-2xl bg-[#0B152C]/92 border border-[#38BDF8]/40 shadow-[0_0_24px_rgba(56,189,248,0.14)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border border-white/20"
                style={{ backgroundColor: `${activeStation.accent || '#38BDF8'}25` }}
              >
                <Radio size={26} style={{ color: activeStation.accent || '#38BDF8' }} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-600/85 text-white">
                    {isBuffering ? 'جارٍ الاتصال' : error ? 'تعذر البث' : isPlaying ? 'مباشر' : 'متوقف'}
                  </span>
                  <span className="text-xs text-[#F5C563] font-semibold">آدم Adam راديو</span>
                </div>
                <h2 className="text-lg font-bold text-white truncate mt-1">{activeStation.name}</h2>
                <p className="text-xs text-slate-300/85 truncate">{error || activeStation.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onTogglePlay}
                className="w-12 h-12 rounded-full bg-[#38BDF8] hover:bg-[#0EA5E9] text-[#04091B] flex items-center justify-center cursor-pointer"
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {isPlaying ? <Pause size={22} className="fill-current" /> : <Play size={22} className="fill-current" />}
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'تشغيل الصوت' : 'كتم'}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="مستوى صوت الراديو"
                className="w-24 accent-[#38BDF8] cursor-pointer hidden sm:block"
              />
            </div>
          </section>
        )}

        {/* Add Custom Station Form */}
        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="p-4 rounded-2xl bg-[#0C162E] border border-white/15 grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-3"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم المحطة (مثال: راديو فيروز)"
              className="px-4 py-2.5 rounded-xl bg-[#050B1C] border border-white/15 outline-none text-sm text-white"
            />
            <input
              type="url"
              dir="ltr"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://stream-url/radio.mp3 or .m3u8"
              className="px-4 py-2.5 rounded-xl bg-[#050B1C] border border-white/15 outline-none text-sm text-white text-left"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-bold cursor-pointer"
            >
              حفظ
            </button>
            {newError && <p className="md:col-span-3 text-xs text-red-400">{newError}</p>}
          </form>
        )}

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[...RADIO_CATEGORIES, { id: 'fav' as const, label: 'المفضلة' }].map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-l from-[#06B6D4] to-[#0284C7] border-[#38BDF8] text-[#04101F]'
                    : 'bg-[#0C162E] border-white/10 text-slate-300 hover:border-white/30'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Stations Grid */}
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">
            لا توجد محطات مطابقة للبحث أو التصنيف المحدد.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filtered.map((st) => {
              const active = activeStation?.id === st.id;
              const fav = favorites.includes(st.id);
              return (
                <div
                  key={st.id}
                  className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#10203E] border-[#38BDF8] shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                      : 'bg-[#0B142B]/90 border-white/10 hover:border-[#38BDF8]/55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${st.accent || '#38BDF8'}25` }}
                    >
                      <Radio size={21} style={{ color: st.accent || '#38BDF8' }} />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(st.id)}
                        aria-label={fav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          fav ? 'text-rose-400' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Heart size={16} className={fav ? 'fill-current' : ''} />
                      </button>
                      {st.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomStation(st.id)}
                          aria-label={`حذف ${st.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white leading-snug">{st.name}</h3>
                    <p className="text-xs text-slate-300/75 mt-1 leading-relaxed">{st.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => (active ? onTogglePlay() : onSelectStation(st))}
                    className={`w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      active && isPlaying
                        ? 'bg-[#38BDF8] text-[#04091B]'
                        : 'bg-white/10 hover:bg-[#38BDF8]/25 text-white border border-white/10'
                    }`}
                  >
                    {active && isPlaying ? (
                      <>
                        <Pause size={15} className="fill-current" />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play size={15} className="fill-current" />
                        <span>{active ? 'متابعة الاستماع' : 'تشغيل المحطة'}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs text-slate-400 text-center pt-2">
          ملاحظة: بعض المحطات الخارجية قد تتوقف مؤقتاً أو تتطلب رابط بث محدث؛ يمكنك إضافة أي رابط راديو مباشر من زر "إضافة محطة".
        </p>
      </div>
    </div>
  );
}
