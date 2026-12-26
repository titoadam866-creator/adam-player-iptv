import { useState } from 'react';
import { X, Play, RotateCcw, Copy, Check, ExternalLink, Lock, CalendarClock } from 'lucide-react';
import type { EpgProgram } from '../types';
import { buildMxPlayerLink, buildVlcLink, formatDuration } from '../utils/format';

/* --- Resume or Restart Dialog --- */
interface ResumeModalProps {
  title: string;
  savedSec: number;
  durationSec?: number;
  onResume: () => void;
  onRestart: () => void;
  onClose: () => void;
}

export function ResumeModal({
  title,
  savedSec,
  durationSec,
  onResume,
  onRestart,
  onClose,
}: ResumeModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121736] border border-[#C9A24B]/45 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">متابعة المشاهدة</h2>
            <p className="mt-1 text-sm text-slate-300">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-200/90 leading-relaxed font-tabular">
          توقفت عند الدقيقة <span className="text-[#E8B94B] font-semibold">{formatDuration(savedSec)}</span>
          {durationSec && durationSec > 0 ? ` من أصل ${formatDuration(durationSec)}` : ''}. هل تريد الاستكمال من نفس الموضع أم البدء من جديد؟
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onResume}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
          >
            <Play size={15} className="fill-current" />
            استكمال من {formatDuration(savedSec)}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#171D44] border border-[#C9A24B]/35 hover:border-[#C9A24B] text-white text-sm font-semibold cursor-pointer"
          >
            <RotateCcw size={15} />
            البدء من جديد
          </button>
        </div>
      </div>
    </div>
  );
}

/* --- Parental PIN Modal --- */
interface PinModalProps {
  mode: 'create' | 'verify';
  title: string;
  expectedPin: string;
  onSuccess: (pin: string) => void;
  onClose: () => void;
}

export function PinModal({ mode, title, expectedPin, onSuccess, onClose }: PinModalProps) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'create') {
      if (pin.trim().length < 4) {
        setErr('أدخل رمزاً من 4 أرقام على الأقل');
        return;
      }
      onSuccess(pin.trim());
    } else {
      if (pin.trim() !== expectedPin) {
        setErr('الرمز السري غير صحيح');
        return;
      }
      onSuccess(pin.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-[#121736] border border-[#C9A24B]/45 p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-white">
            <Lock size={18} className="text-[#E8B94B]" />
            <h2 className="font-display text-lg font-bold">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-300/85">
          {mode === 'create'
            ? 'أنشئ رمزاً سرياً لحماية التصنيفات المقفلة.'
            : 'أدخل الرمز السري للمتابعة.'}
        </p>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setErr('');
          }}
          placeholder="••••"
          className="mt-4 w-full px-4 py-3 rounded-xl bg-[#0A0E26] border border-[#C9A24B]/35 focus:border-[#3D7BFF] outline-none text-center text-xl tracking-[0.4em] text-white font-tabular"
        />

        {err && <p className="mt-2 text-xs text-red-400">{err}</p>}

        <div className="mt-5 flex gap-2.5">
          <button
            type="submit"
            className="flex-1 py-2.5 rounded-xl bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
          >
            تأكيد
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[#171D44] border border-[#C9A24B]/30 text-slate-200 text-sm cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </form>
    </div>
  );
}

/* --- External Player Modal (VLC / MX Player / Copy URL) --- */
interface ExternalPlayerModalProps {
  url: string;
  title: string;
  onClose: () => void;
}

export function ExternalPlayerModal({ url, title, onClose }: ExternalPlayerModalProps) {
  const [copied, setCopied] = useState(false);
  const isDemo = url.startsWith('demo://');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#121736] border border-[#C9A24B]/45 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">تشغيل في مشغل خارجي</h2>
            <p className="mt-1 text-sm text-slate-300 truncate max-w-[300px]">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {isDemo ? (
          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            هذا العنصر من المكتبة التجريبية المدمجة. عند إضافة سيرفر Xtream أو قائمة M3U خاصة بك، يمكنك فتح الرابط مباشرة في VLC أو MX Player أو نسخه.
          </p>
        ) : (
          <div className="mt-5 flex flex-col gap-2.5">
            <a
              href={buildVlcLink(url)}
              className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl bg-[#171D44] border border-[#C9A24B]/35 hover:border-[#3D7BFF] text-white text-sm font-semibold"
            >
              <span>فتح في VLC Player</span>
              <ExternalLink size={15} className="text-[#E8B94B]" />
            </a>
            <a
              href={buildMxPlayerLink(url, title)}
              className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl bg-[#171D44] border border-[#C9A24B]/35 hover:border-[#3D7BFF] text-white text-sm font-semibold"
            >
              <span>فتح في MX Player</span>
              <ExternalLink size={15} className="text-[#E8B94B]" />
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl bg-[#3D7BFF] hover:bg-[#2E6AF0] text-white text-sm font-semibold cursor-pointer"
            >
              <span>{copied ? 'تم نسخ رابط البث' : 'نسخ رابط البث المباشر'}</span>
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* --- Full EPG Schedule Modal --- */
interface EpgModalProps {
  channelName: string;
  programs: EpgProgram[];
  loading: boolean;
  onClose: () => void;
}

export function EpgModal({ channelName, programs, loading, onClose }: EpgModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl max-h-[80vh] rounded-2xl bg-[#121736] border border-[#C9A24B]/45 flex flex-col overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-[#C9A24B]/20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-white min-w-0">
            <CalendarClock size={19} className="text-[#E8B94B] shrink-0" />
            <h2 className="font-display text-lg font-bold truncate">دليل برامج {channelName}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {loading ? (
            <p className="text-sm text-slate-300 text-center py-8">جارٍ تحميل جدول البرامج...</p>
          ) : programs.length === 0 ? (
            <p className="text-sm text-slate-300 text-center py-8">لا تتوفر بيانات دليل برامج لهذه القناة حالياً.</p>
          ) : (
            <div className="divide-y divide-[#C9A24B]/15">
              {programs.map((prog) => (
                <div key={prog.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-white">
                      {prog.isCurrent ? 'الآن: ' : ''}
                      {prog.title}
                    </span>
                    <span className="text-xs text-[#E8B94B] font-tabular shrink-0">
                      {prog.startTime} - {prog.endTime}
                    </span>
                  </div>
                  {prog.description && (
                    <p className="mt-1 text-xs text-slate-300/80 leading-relaxed">{prog.description}</p>
                  )}
                  {prog.isCurrent && prog.progress > 0 && (
                    <div className="mt-2 h-1.5 rounded-full bg-[#070A1C] overflow-hidden">
                      <div
                        className="h-full bg-[#3D7BFF] rounded-full"
                        style={{ width: `${Math.min(100, prog.progress)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
