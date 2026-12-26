import { useState } from 'react';
import { Server, Plus, Trash2, Check, Lock, Upload, Pencil } from 'lucide-react';
import type { AppSettings, BufferProfile, ClockFormat, LiveFormat, PlayerEngine, ServerConfig } from '../types';

interface SettingsViewProps {
  mode: 'settings' | 'servers';
  settings: AppSettings;
  servers: ServerConfig[];
  activeServerId: string;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onChangeMode: (mode: 'settings' | 'servers') => void;
  onSelectServer: (id: string) => void;
  onAddServer: (server: ServerConfig) => void;
  onDeleteServer: (id: string) => void;
  onUpdateServer: (server: ServerConfig) => void;
  onRequestChangePin: () => void;
}

export function SettingsView({
  mode,
  settings,
  servers,
  activeServerId,
  onUpdateSettings,
  onChangeMode,
  onSelectServer,
  onAddServer,
  onDeleteServer,
  onUpdateServer,
  onRequestChangePin,
}: SettingsViewProps) {
  const [formType, setFormType] = useState<'xt' | 'm3u'>('xt');
  const [label, setLabel] = useState('');
  const [host, setHost] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [formError, setFormError] = useState('');

  const [editing, setEditing] = useState<ServerConfig | null>(null);

  const resetForm = () => {
    setEditing(null);
    setLabel('');
    setHost('');
    setUser('');
    setPass('');
    setM3uUrl('');
    setFormError('');
  };

  const startEdit = (srv: ServerConfig) => {
    setEditing(srv);
    setFormType(srv.mode === 'xt' ? 'xt' : 'm3u');
    setLabel(srv.label);
    setHost(srv.host || '');
    setUser(srv.user || '');
    setPass(srv.pass || '');
    setM3uUrl(srv.m3uUrl || '');
    setFormError('');
    setTimeout(() => document.getElementById('server-form')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const submitServer = (server: ServerConfig) => {
    if (editing) onUpdateServer({ ...server, id: editing.id });
    else onAddServer(server);
    resetForm();
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (formType === 'xt') {
      let cleanHost = host.trim().replace(/\/+$/, '');
      if (!cleanHost || !user.trim() || !pass.trim()) {
        setFormError('يرجى إدخال عنوان السيرفر واسم المستخدم وكلمة المرور.');
        return;
      }
      if (!cleanHost.includes('://')) cleanHost = `http://${cleanHost}`;
      submitServer({
        id: `xt-${Date.now()}`,
        label: label.trim() || `${cleanHost} (${user.trim()})`,
        mode: 'xt',
        host: cleanHost,
        user: user.trim(),
        pass: pass.trim(),
      });
    } else {
      // A server created from an uploaded file keeps its content unless a URL is given
      if (editing?.m3uText && !m3uUrl.trim()) {
        submitServer({ ...editing, label: label.trim() || editing.label });
        return;
      }
      if (!m3uUrl.trim()) {
        setFormError('يرجى إدخال رابط قائمة M3U.');
        return;
      }
      submitServer({
        id: `m3u-${Date.now()}`,
        label: label.trim() || 'قائمة M3U مخصصة',
        mode: 'm3u',
        m3uUrl: m3uUrl.trim(),
      });
    }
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
        label: file.name.replace(/\.(m3u8?|txt)$/i, ''),
        mode: 'm3u',
        m3uText: text,
      });
      setFormError('');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <main className="flex-1 w-full max-w-[1040px] mx-auto px-5 md:px-8 py-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">
            {mode === 'servers' ? 'إدارة السيرفرات' : 'الإعدادات والمراقبة الأبوية'}
          </h1>
          <p className="mt-1 text-sm text-slate-300/80">
            تحكم بالمشغل والتخزين المؤقت وقفل التصنيفات وسيرفرات Xtream و M3U
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1028] border border-[#C9A24B]/25">
          <button
            type="button"
            onClick={() => onChangeMode('settings')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${
              mode === 'settings' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            الإعدادات
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('servers')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${
              mode === 'servers' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            السيرفرات
          </button>
        </div>
      </div>

      {mode === 'settings' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Player Engine */}
          <section className="p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-white">محرك المشغل</h2>
            <p className="text-xs text-slate-300/80">اختر طريقة التشغيل الافتراضية للقنوات والأفلام</p>
            {(
              [
                { id: 'hls_pro', title: 'المشغل القوي (HLS / جميع الصيغ المدعومة)' },
                { id: 'native_html5', title: 'المشغل الداخلي السريع' },
                { id: 'external', title: 'مشغل خارجي (VLC / MX Player)' },
              ] as { id: PlayerEngine; title: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ player: opt.id })}
                className={`px-4 py-3 rounded-xl border text-right text-sm font-medium flex items-center justify-between cursor-pointer ${
                  settings.player === opt.id
                    ? 'bg-[#3D7BFF]/18 border-[#3D7BFF] text-white'
                    : 'bg-[#171D44] border-[#C9A24B]/20 text-slate-300 hover:text-white'
                }`}
              >
                <span>{opt.title}</span>
                {settings.player === opt.id && <Check size={16} className="text-[#3D7BFF]" />}
              </button>
            ))}
          </section>

          {/* Streaming & Display Preferences */}
          <section className="p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-col gap-5">
            <div>
              <h2 className="font-display text-base font-bold text-white mb-2">التخزين المؤقت</h2>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'small', label: 'صغير' },
                    { id: 'medium', label: 'متوسط' },
                    { id: 'large', label: 'كبير' },
                  ] as { id: BufferProfile; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onUpdateSettings({ buffer: b.id })}
                    className={`py-2 rounded-lg text-sm border cursor-pointer ${
                      settings.buffer === b.id
                        ? 'bg-[#3D7BFF] border-[#3D7BFF] text-white font-semibold'
                        : 'bg-[#171D44] border-[#C9A24B]/25 text-slate-300 hover:text-white'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-display text-base font-bold text-white mb-2">صيغة البث المباشر</h2>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'hls', label: 'HLS (m3u8)' },
                    { id: 'ts', label: 'MPEG-TS (ts)' },
                  ] as { id: LiveFormat; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateSettings({ liveFormat: f.id })}
                    className={`py-2 rounded-lg text-sm border cursor-pointer font-tabular ${
                      settings.liveFormat === f.id
                        ? 'bg-[#3D7BFF] border-[#3D7BFF] text-white font-semibold'
                        : 'bg-[#171D44] border-[#C9A24B]/25 text-slate-300 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-display text-base font-bold text-white mb-2">تنسيق الساعة</h2>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'device', label: 'حسب الجهاز' },
                    { id: '24h', label: '24 ساعة' },
                    { id: '12h', label: '12 ساعة' },
                  ] as { id: ClockFormat; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateSettings({ clockFormat: c.id })}
                    className={`py-2 rounded-lg text-sm border cursor-pointer ${
                      settings.clockFormat === c.id
                        ? 'bg-[#3D7BFF] border-[#3D7BFF] text-white font-semibold'
                        : 'bg-[#171D44] border-[#C9A24B]/25 text-slate-300 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 pt-2 border-t border-[#C9A24B]/15 cursor-pointer">
              <span className="text-sm font-medium text-white">تشغيل الحلقة التالية تلقائياً</span>
              <input
                type="checkbox"
                checked={settings.autoNextEpisode}
                onChange={(e) => onUpdateSettings({ autoNextEpisode: e.target.checked })}
                className="w-5 h-5 accent-[#3D7BFF] cursor-pointer"
              />
            </label>
          </section>

          {/* Match data keys */}
          <section className="md:col-span-2 p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-white">مفاتيح المباريات</h2>
            <p className="text-xs text-slate-300/85">تُحفظ على هذا الجهاز فقط، وتُرسل إلى مزود البيانات عند جلب المباريات.</p>
            {(
              [
                { id: 'footballDataKey', label: 'مفتاح football-data.org (الدوريات الأوروبية وكأس العالم واليورو)' },
                { id: 'apiFootballKey', label: 'مفتاح API-Football من api-sports.io (الدوري المصري)' },
              ] as const
            ).map((k) => (
              <label key={k.id} className="flex flex-col gap-1.5 text-xs text-slate-200">
                {k.label}
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="off"
                  value={settings[k.id] || ''}
                  onChange={(e) => onUpdateSettings({ [k.id]: e.target.value.trim() })}
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white text-left"
                />
              </label>
            ))}
          </section>

          {/* Parental Controls */}
          <section className="md:col-span-2 p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock size={20} className="text-[#E8B94B] mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-bold text-white">المراقبة الأبوية</h2>
                <p className="mt-1 text-xs text-slate-300/85">
                  {settings.parentalPin
                    ? `الرمز السري مفعّل · عدد التصنيفات المقفلة: ${settings.lockedCategories.length}`
                    : 'لم يتم إنشاء رمز سري بعد. يمكنك قفل أي تصنيف من القائمة الجانبية في الأقسام.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRequestChangePin}
                className="px-4 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/35 hover:border-[#C9A24B] text-sm text-white font-medium cursor-pointer"
              >
                {settings.parentalPin ? 'تغيير الرمز السري' : 'إنشاء رمز سري'}
              </button>
              {settings.lockedCategories.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ lockedCategories: [] })}
                  className="px-4 py-2 rounded-lg bg-[#171D44] border border-[#C9A24B]/25 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  فتح جميع التصنيفات
                </button>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Saved Servers List */}
          <section className="lg:col-span-6 p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Server size={17} className="text-[#E8B94B]" />
              السيرفرات المحفوظة
            </h2>
            <div className="flex flex-col gap-2.5">
              {servers.map((srv) => {
                const active = srv.id === activeServerId;
                return (
                  <div
                    key={srv.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-[#3D7BFF]/15 border-[#3D7BFF]'
                        : 'bg-[#171D44] border-[#C9A24B]/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectServer(srv.id)}
                      className="flex-1 text-right min-w-0 cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-white truncate">{srv.label}</p>
                      <p className="text-xs text-slate-300/75 mt-0.5 truncate">
                        {srv.mode === 'demo'
                          ? 'مكتبة معاينة جاهزة'
                          : srv.mode === 'xt'
                          ? `Xtream · ${srv.host}`
                          : 'قائمة M3U'}
                      </p>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {active && (
                        <span className="text-xs font-semibold text-[#3D7BFF]">نشط</span>
                      )}
                      {srv.mode !== 'demo' && (
                        <button
                          type="button"
                          onClick={() => startEdit(srv)}
                          aria-label={`تعديل ${srv.label}`}
                          className="p-1.5 rounded-lg text-slate-300 hover:text-[#E8B94B] cursor-pointer"
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                      {srv.mode !== 'demo' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editing?.id === srv.id) resetForm();
                            onDeleteServer(srv.id);
                          }}
                          aria-label={`حذف ${srv.label}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Add New Server Form */}
          <form
            id="server-form"
            onSubmit={handleAdd}
            className="lg:col-span-6 p-5 rounded-2xl bg-[#121736]/88 border border-[#C9A24B]/28 flex flex-col gap-3.5"
          >
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Plus size={17} className="text-[#E8B94B]" />
              {editing ? 'تعديل السيرفر' : 'إضافة سيرفر جديد'}
            </h2>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070A1C]">
              <button
                type="button"
                onClick={() => setFormType('xt')}
                className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${
                  formType === 'xt' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                حساب Xtream
              </button>
              <button
                type="button"
                onClick={() => setFormType('m3u')}
                className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${
                  formType === 'm3u' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                رابط M3U
              </button>
            </div>

            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="اسم السيرفر (اختياري)"
              className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400"
            />

            {formType === 'xt' ? (
              <>
                <input
                  type="text"
                  dir="ltr"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="http://server:port"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  placeholder="اسم المستخدم"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder="كلمة المرور"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                />
              </>
            ) : (
              <>
                <input
                  type="url"
                  dir="ltr"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  placeholder="https://example.com/playlist.m3u"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                />
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#171D44] border border-dashed border-[#C9A24B]/40 hover:border-[#C9A24B] text-sm text-slate-200 cursor-pointer">
                  <Upload size={15} />
                  <span>أو رفع ملف M3U من جهازك</span>
                  <input type="file" accept=".m3u,.m3u8,.txt" onChange={handleUploadM3u} className="sr-only" />
                </label>
              </>
            )}

            {formError && <p className="text-xs text-red-400">{formError}</p>}

            <button
              type="submit"
              className="py-2.5 rounded-xl bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
            >
              {editing ? 'حفظ التعديلات' : 'إضافة وتفعيل السيرفر'}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="py-2 rounded-xl bg-[#171D44] border border-[#C9A24B]/30 text-slate-200 text-sm cursor-pointer"
              >
                إلغاء التعديل
              </button>
            )}
          </form>
        </div>
      )}
    </main>
  );
}
