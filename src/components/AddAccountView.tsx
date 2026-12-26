import { useState } from 'react';
import { ArrowRight, Plus, Search, Upload, CheckCircle2 } from 'lucide-react';
import type { ServerConfig } from '../types';

interface AddAccountViewProps {
  activeServer: ServerConfig;
  canGoBack: boolean;
  onAddServer: (server: ServerConfig) => void;
  onEnterHome: () => void;
  onOpenSearch: () => void;
}

type AccountType = 'xt' | 'm3u' | 'stalker';

const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/;

const OPTIONS: { id: AccountType; title: string; subtitle: string }[] = [
  {
    id: 'xt',
    title: 'Xtream Codes',
    subtitle: 'السيرفر • كلمة المرور • اسم المستخدم',
  },
  {
    id: 'm3u',
    title: 'M3U',
    subtitle: 'رابط قائمة التشغيل m3u',
  },
  {
    id: 'stalker',
    title: 'Stalker Portal',
    subtitle: 'عنوان البوابة • MAC',
  },
];

export function AddAccountView({
  activeServer,
  canGoBack,
  onAddServer,
  onEnterHome,
  onOpenSearch,
}: AddAccountViewProps) {
  const [selected, setSelected] = useState<AccountType>('xt');
  const [openForm, setOpenForm] = useState<AccountType | null>(null);

  // Shared fields
  const [label, setLabel] = useState('');
  const [formError, setFormError] = useState('');

  // Xtream
  const [host, setHost] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');

  // M3U
  const [m3uUrl, setM3uUrl] = useState('');

  // Stalker
  const [portalUrl, setPortalUrl] = useState('');
  const [mac, setMac] = useState('00:1A:79:');

  const resetMessages = () => setFormError('');

  const handleChooseOption = (type: AccountType) => {
    setSelected(type);
    setOpenForm((prev) => (prev === type ? null : type));
    resetMessages();
  };

  const handleSubmitXtream = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    let cleanHost = host.trim().replace(/\/+$/, '');
    if (!cleanHost || !user.trim() || !pass.trim()) {
      setFormError('يرجى إدخال عنوان السيرفر واسم المستخدم وكلمة المرور.');
      return;
    }
    if (!/^https?:\/\//i.test(cleanHost)) cleanHost = `http://${cleanHost}`;
    onAddServer({
      id: `xt-${Date.now()}`,
      label: label.trim() || `${cleanHost.replace(/^https?:\/\//i, '')}`,
      mode: 'xt',
      host: cleanHost,
      user: user.trim(),
      pass: pass.trim(),
    });
  };

  const handleSubmitM3u = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const url = m3uUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      setFormError('يرجى إدخال رابط M3U صالح يبدأ بـ http أو https.');
      return;
    }
    onAddServer({
      id: `m3u-${Date.now()}`,
      label: label.trim() || 'قائمة M3U',
      mode: 'm3u',
      m3uUrl: url,
    });
  };

  const handleUploadM3u = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.includes('#EXT')) {
        setFormError('الملف المرفوع لا يبدو كقائمة M3U صالحة.');
        return;
      }
      onAddServer({
        id: `m3u-file-${Date.now()}`,
        label: label.trim() || file.name.replace(/\.(m3u8?|txt)$/i, ''),
        mode: 'm3u',
        m3uText: text,
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmitStalker = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    let cleanPortal = portalUrl.trim().replace(/\/+$/, '');
    const cleanMac = mac.trim().toUpperCase();
    if (!cleanPortal) {
      setFormError('يرجى إدخال عنوان بوابة Stalker Portal.');
      return;
    }
    if (!/^https?:\/\//i.test(cleanPortal)) cleanPortal = `http://${cleanPortal}`;
    if (!MAC_REGEX.test(cleanMac)) {
      setFormError('صيغة عنوان MAC غير صحيحة (مثال: 00:1A:79:AA:BB:CC).');
      return;
    }
    onAddServer({
      id: `stalker-${Date.now()}`,
      label: label.trim() || cleanPortal.replace(/^https?:\/\//i, ''),
      mode: 'stalker',
      portalUrl: cleanPortal,
      mac: cleanMac,
    });
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-40 overflow-y-auto bg-[#03061A] text-white">
      {/* Deep navy background with signature bottom-left purple radial glow */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 46% 42% at 14% 92%, rgba(92, 24, 155, 0.55) 0%, rgba(35, 16, 78, 0.25) 45%, transparent 75%), radial-gradient(ellipse 40% 35% at 88% 8%, rgba(16, 54, 118, 0.35) 0%, transparent 70%), linear-gradient(160deg, #04071D 0%, #020515 100%)',
        }}
      />

      <div className="relative min-h-dvh max-w-[1440px] mx-auto px-5 md:px-10 py-6 flex flex-col">
        {/* Top Bar matching Screenshot 1 */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {canGoBack && (
              <button
                type="button"
                onClick={onEnterHome}
                aria-label="العودة للرئيسية"
                className="p-2.5 rounded-xl bg-[#0D162C]/85 border border-white/10 hover:border-[#38BDF8]/60 text-slate-200 transition-colors cursor-pointer"
              >
                <ArrowRight size={20} />
              </button>
            )}
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-bold text-white leading-tight">
                إضافة حساب
              </h1>
              <p className="text-xs md:text-sm text-slate-300/80 mt-0.5">اختر نوع الحساب</p>
            </div>
          </div>

          {/* Center search bar */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="order-3 md:order-2 w-full md:w-[380px] lg:w-[440px] h-11 px-4 rounded-2xl bg-[#0E172E]/85 border border-white/15 hover:border-[#38BDF8]/45 flex items-center gap-3 text-sm text-slate-300/75 transition-colors cursor-pointer"
          >
            <Search size={17} className="text-slate-300 shrink-0" />
            <span>بحث في الكل ...</span>
          </button>

          {/* Left Account status card ("حسابي") -> enters Home Dashboard / demo library */}
          <button
            type="button"
            onClick={onEnterHome}
            className="order-2 md:order-3 px-4 py-2 rounded-2xl bg-[#0D162C]/90 border border-white/15 hover:border-[#38BDF8]/60 flex items-center gap-3.5 transition-colors cursor-pointer"
          >
            <div className="text-right leading-tight">
              <p className="text-sm font-bold text-[#F5C563]">حسابي</p>
              <p className="text-[11px] text-slate-300/85 font-tabular mt-0.5">
                {activeServer.mode === 'demo'
                  ? 'دخول للواجهة الرئيسية'
                  : `متصل • ${activeServer.expiry ? `ينتهي ${activeServer.expiry}` : activeServer.label}`}
              </p>
            </div>
            <span className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#10B981]/60 bg-[#042118]">
              <span className="h-3 w-3 rounded-full bg-[#10B981] shadow-[0_0_10px_#10B981]" />
            </span>
          </button>
        </header>

        {/* Centered 3 Option Cards */}
        <main className="flex-1 flex flex-col items-center justify-center py-8 md:py-12">
          <div className="w-full max-w-[780px] flex flex-col gap-5">
            {OPTIONS.map((opt) => {
              const isSelected = selected === opt.id;
              const isExpanded = openForm === opt.id;

              return (
                <div
                  key={opt.id}
                  className={`rounded-2xl transition-all duration-200 overflow-hidden ${
                    isSelected
                      ? 'bg-[#0F1B30]/92 border-2 border-[#5AB4F7] shadow-[0_0_28px_rgba(56,189,248,0.22)]'
                      : 'bg-[#0E1728]/88 border border-white/12 hover:border-[#5AB4F7]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleChooseOption(opt.id)}
                    className="w-full px-7 md:px-10 py-8 md:py-9 flex items-center justify-between gap-6 text-right cursor-pointer"
                  >
                    <div className="flex-1 min-w-0">
                      <h2
                        dir="ltr"
                        className={`font-display text-2xl md:text-3xl font-bold tracking-tight text-right ${
                          isSelected ? 'text-[#F5C563]' : 'text-white'
                        }`}
                      >
                        {opt.title}
                      </h2>
                      <p className="mt-2.5 text-sm md:text-base text-slate-300/80">{opt.subtitle}</p>
                    </div>

                    <div className="w-10 h-10 rounded-full border-2 border-[#5AB4F7] flex items-center justify-center text-[#5AB4F7] shrink-0">
                      <Plus
                        size={20}
                        className={`transition-transform duration-200 ${isExpanded ? 'rotate-45' : ''}`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-7 md:px-10 pb-8 pt-2 border-t border-white/10">
                      {opt.id === 'xt' && (
                        <form onSubmit={handleSubmitXtream} className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-4">
                          <input
                            type="text"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="اسم الحساب (مثال: حساب آدم)"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={host}
                            onChange={(e) => setHost(e.target.value)}
                            placeholder="http://server:port"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={user}
                            onChange={(e) => setUser(e.target.value)}
                            placeholder="اسم المستخدم"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                          />
                          <input
                            type="password"
                            dir="ltr"
                            value={pass}
                            onChange={(e) => setPass(e.target.value)}
                            placeholder="كلمة المرور"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                          />
                          {formError && (
                            <p className="md:col-span-2 text-xs text-red-400">{formError}</p>
                          )}
                          <button
                            type="submit"
                            className="md:col-span-2 py-3 rounded-xl bg-gradient-to-l from-[#0284C7] via-[#2563EB] to-[#6D28D9] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <CheckCircle2 size={17} />
                            إضافة وتفعيل حساب Xtream
                          </button>
                        </form>
                      )}

                      {opt.id === 'm3u' && (
                        <form onSubmit={handleSubmitM3u} className="flex flex-col gap-3.5 pt-4">
                          <input
                            type="text"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="اسم القائمة (اختياري)"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400"
                          />
                          <input
                            type="url"
                            dir="ltr"
                            value={m3uUrl}
                            onChange={(e) => setM3uUrl(e.target.value)}
                            placeholder="https://example.com/playlist.m3u"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                          />
                          <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#101C36] border border-dashed border-[#5AB4F7]/50 hover:border-[#5AB4F7] text-sm text-slate-200 cursor-pointer">
                            <Upload size={16} />
                            <span>أو رفع ملف M3U / M3U8 من جهازك</span>
                            <input
                              type="file"
                              accept=".m3u,.m3u8,.txt"
                              onChange={handleUploadM3u}
                              className="sr-only"
                            />
                          </label>
                          {formError && <p className="text-xs text-red-400">{formError}</p>}
                          <button
                            type="submit"
                            className="py-3 rounded-xl bg-gradient-to-l from-[#0284C7] via-[#2563EB] to-[#6D28D9] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <CheckCircle2 size={17} />
                            إضافة قائمة M3U
                          </button>
                        </form>
                      )}

                      {opt.id === 'stalker' && (
                        <form onSubmit={handleSubmitStalker} className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-4">
                          <input
                            type="text"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="اسم البوابة (اختياري)"
                            className="md:col-span-2 px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={portalUrl}
                            onChange={(e) => setPortalUrl(e.target.value)}
                            placeholder="http://portal.example.com/c"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={mac}
                            onChange={(e) => setMac(e.target.value.toUpperCase())}
                            placeholder="00:1A:79:XX:XX:XX"
                            className="px-4 py-3 rounded-xl bg-[#060C1E] border border-white/15 focus:border-[#5AB4F7] outline-none text-sm text-white font-tabular placeholder:text-slate-400 text-left"
                          />
                          {formError && (
                            <p className="md:col-span-2 text-xs text-red-400">{formError}</p>
                          )}
                          <button
                            type="submit"
                            className="md:col-span-2 py-3 rounded-xl bg-gradient-to-l from-[#0284C7] via-[#2563EB] to-[#6D28D9] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <CheckCircle2 size={17} />
                            إضافة بوابة Stalker Portal
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onEnterHome}
            className="mt-7 px-6 py-2.5 rounded-xl bg-white/5 border border-white/15 hover:border-[#F5C563]/60 text-sm text-slate-200 hover:text-[#F5C563] transition-colors cursor-pointer"
          >
            الدخول مباشرة إلى الواجهة الرئيسية (آدم Adam IPTV 4K)
          </button>
        </main>
      </div>
    </div>
  );
}
