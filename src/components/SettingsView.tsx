import { useState } from 'react';
import { Server, Plus, Trash2, Check, Lock, Upload, Download, Pencil, HardDriveDownload, Activity } from 'lucide-react';
import type { AppSettings, BufferProfile, ClockFormat, HomeBgClarity, LiveFormat, PlayerEngine, ServerConfig, TileBorderStyle } from '../types';
import { getServerExpiryStatus, pingServer } from '../utils/serverHealth';
import { PWAInstallButton } from './PWAInstallButton';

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
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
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
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const [formType, setFormType] = useState<'xt' | 'm3u' | 'stalker'>('xt');
  const [label, setLabel] = useState('');
  const [host, setHost] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [portalUrl, setPortalUrl] = useState('');
  const [mac, setMac] = useState('00:1A:79:');
  const [formError, setFormError] = useState('');

  const [editing, setEditing] = useState<ServerConfig | null>(null);
  const [pingResults, setPingResults] = useState<Record<string, { state: 'loading' | 'ok' | 'fail'; ms?: number }>>({});

  const runServerPing = async (srv: ServerConfig) => {
    setPingResults((prev) => ({ ...prev, [srv.id]: { state: 'loading' } }));
    const res = await pingServer(srv);
    setPingResults((prev) => ({
      ...prev,
      [srv.id]: { state: res.ok ? 'ok' : 'fail', ms: res.latencyMs },
    }));
  };

  const resetForm = () => {
    setEditing(null);
    setLabel('');
    setHost('');
    setUser('');
    setPass('');
    setM3uUrl('');
    setPortalUrl('');
    setMac('00:1A:79:');
    setFormError('');
  };

  const startEdit = (srv: ServerConfig) => {
    setEditing(srv);
    setFormType(srv.mode === 'xt' ? 'xt' : srv.mode === 'stalker' ? 'stalker' : 'm3u');
    setLabel(srv.label);
    setHost(srv.host || '');
    setUser(srv.user || '');
    setPass(srv.pass || '');
    setM3uUrl(srv.m3uUrl || '');
    setPortalUrl(srv.portalUrl || '');
    setMac(srv.mac || '00:1A:79:');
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
    } else if (formType === 'stalker') {
      let cleanPortal = portalUrl.trim().replace(/\/+$/, '');
      const cleanMac = mac.trim().toUpperCase();
      if (!cleanPortal || !/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(cleanMac)) {
        setFormError('يرجى إدخال عنوان بوابة Stalker وعنوان MAC صحيح.');
        return;
      }
      if (!/^https?:\/\//i.test(cleanPortal)) cleanPortal = `http://${cleanPortal}`;
      submitServer({
        id: `stalker-${Date.now()}`,
        label: label.trim() || cleanPortal.replace(/^https?:\/\//i, ''),
        mode: 'stalker',
        portalUrl: cleanPortal,
        mac: cleanMac,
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
          <section className="p-5 rounded-2xl adam-glass-panel flex flex-col gap-3">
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
          <section className="p-5 rounded-2xl adam-glass-panel flex flex-col gap-5">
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

            <div>
              <h2 className="font-display text-base font-bold text-white mb-2">وضوح خلفية الصفحة الرئيسية</h2>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'low', label: 'خفيف' },
                    { id: 'medium', label: 'متوسط' },
                    { id: 'high', label: 'واضح جداً' },
                  ] as { id: HomeBgClarity; label: string }[]
                ).map((opt) => {
                  const active = (settings.homeBgClarity || 'medium') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ homeBgClarity: opt.id })}
                      className={`py-2 rounded-lg text-sm border cursor-pointer ${
                        active
                          ? 'bg-[#3D7BFF] border-[#3D7BFF] text-white font-semibold'
                          : 'bg-[#171D44] border-[#C9A24B]/25 text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="font-display text-base font-bold text-white mb-2">لون إطار مربعات الرئيسية</h2>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'category', label: 'ألوان الأقسام' },
                    { id: 'gold', label: 'ذهبي موحّد' },
                  ] as { id: TileBorderStyle; label: string }[]
                ).map((opt) => {
                  const active = (settings.tileBorderStyle || 'category') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ tileBorderStyle: opt.id })}
                      className={`py-2 rounded-lg text-sm border cursor-pointer ${
                        active
                          ? 'bg-[#3D7BFF] border-[#3D7BFF] text-white font-semibold'
                          : 'bg-[#171D44] border-[#C9A24B]/25 text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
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

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm font-medium text-white">إظهار شريط نتائج المباريات الحيّ</span>
              <input
                type="checkbox"
                checked={settings.showScoreTicker !== false}
                onChange={(e) => onUpdateSettings({ showScoreTicker: e.target.checked })}
                className="w-5 h-5 accent-[#10B981] cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-[#C9A24B]/15 flex items-center justify-between gap-3 flex-wrap">
              <PWAInstallButton />
            </div>
          </section>

          {/* Match data keys */}
          <section className="md:col-span-2 p-5 rounded-2xl adam-glass-panel flex flex-col gap-3">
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
          <section className="md:col-span-2 p-5 rounded-2xl adam-glass-panel flex flex-wrap items-center justify-between gap-4">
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

          {/* Backup Export & Import */}
          <section className="md:col-span-2 p-5 rounded-2xl adam-glass-panel flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <HardDriveDownload size={20} className="text-[#38BDF8] mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-bold text-white">النسخ الاحتياطي ونقل الإعدادات</h2>
                <p className="mt-1 text-xs text-slate-300/85">
                  احفظ جميع حساباتك والمفضلة وسجل المشاهدة وإذاعاتك المخصصة في ملف واحد، أو استرجعها على أي جهاز آخر.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#F5C563] to-[#D97706] hover:brightness-110 text-[#090F22] text-sm font-extrabold cursor-pointer"
              >
                <Download size={15} />
                <span>تصدير نسخة احتياطية</span>
              </button>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171D44] border border-[#38BDF8]/45 hover:border-[#38BDF8] text-sm font-semibold text-[#7DD3FC] cursor-pointer">
                <Upload size={15} />
                <span>استيراد ملف</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') onImportBackup(reader.result);
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Saved Servers List */}
          <section className="lg:col-span-6 p-5 rounded-2xl adam-glass-panel flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Server size={17} className="text-[#E8B94B]" />
              السيرفرات المحفوظة
            </h2>
            <div className="flex flex-col gap-2.5">
              {servers.map((srv) => {
                const active = srv.id === activeServerId;
                const exp = getServerExpiryStatus(srv.expiry);
                const ping = pingResults[srv.id];
                return (
                  <div
                    key={srv.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-[#3D7BFF]/15 border-[#3D7BFF]'
                        : 'bg-[#171D44]/85 border-[#C9A24B]/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectServer(srv.id)}
                      className="flex-1 text-right min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{srv.label}</p>
                        {exp.label && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 font-tabular ${
                              exp.status === 'expired'
                                ? 'bg-red-500/20 text-red-300 border border-red-400/35'
                                : exp.status === 'soon'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                            }`}
                          >
                            {exp.label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300/75 mt-0.5 truncate">
                        {srv.mode === 'demo'
                          ? 'مكتبة معاينة جاهزة'
                          : srv.mode === 'xt'
                          ? `Xtream · ${srv.host}`
                          : srv.mode === 'stalker'
                          ? `Stalker · ${srv.portalUrl}`
                          : 'قائمة M3U'}
                      </p>
                      {ping && (
                        <p
                          className={`mt-1 text-[10px] font-tabular font-bold ${
                            ping.state === 'loading'
                              ? 'text-slate-300'
                              : ping.state === 'ok'
                                ? 'text-emerald-300'
                                : 'text-red-300'
                          }`}
                        >
                          {ping.state === 'loading'
                            ? 'جارٍ فحص الاستجابة...'
                            : ping.state === 'ok'
                              ? `متاح • ${ping.ms}ms`
                              : 'تعذر الوصول للسيرفر'}
                        </p>
                      )}
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => runServerPing(srv)}
                        title="فحص سرعة واستجابة السيرفر"
                        aria-label={`فحص ${srv.label}`}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-[#38BDF8] cursor-pointer"
                      >
                        <Activity size={15} className={ping?.state === 'loading' ? 'animate-pulse text-[#38BDF8]' : ''} />
                      </button>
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

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070A1C]">
              <button
                type="button"
                onClick={() => setFormType('xt')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer ${
                  formType === 'xt' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Xtream
              </button>
              <button
                type="button"
                onClick={() => setFormType('m3u')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer ${
                  formType === 'm3u' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                M3U
              </button>
              <button
                type="button"
                onClick={() => setFormType('stalker')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-medium cursor-pointer ${
                  formType === 'stalker' ? 'bg-[#3D7BFF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Stalker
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
            ) : formType === 'stalker' ? (
              <>
                <input
                  type="text"
                  dir="ltr"
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  placeholder="http://portal.example.com/c"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white placeholder:text-slate-400 text-left"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={mac}
                  onChange={(e) => setMac(e.target.value.toUpperCase())}
                  placeholder="00:1A:79:XX:XX:XX"
                  className="px-4 py-2.5 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/25 focus:border-[#3D7BFF] outline-none text-sm text-white font-tabular placeholder:text-slate-400 text-left"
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
