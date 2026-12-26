import { Music, Pause, Play, Radio, Volume2, VolumeX, X } from 'lucide-react';

interface LocalAudioBarProps {
  title: string;
  subtitle?: string;
  kind: 'radio' | 'local';
  isPlaying: boolean;
  muted: boolean;
  error?: string | null;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onOpen?: () => void;
  onClose: () => void;
}

export function LocalAudioBar({
  title,
  subtitle,
  kind,
  isPlaying,
  muted,
  error,
  onTogglePlay,
  onToggleMute,
  onOpen,
  onClose,
}: LocalAudioBarProps) {
  return (
    <div
      dir="rtl"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[680px] px-4 py-2.5 rounded-2xl bg-[#0A1329]/95 backdrop-blur-md border border-[#38BDF8]/45 shadow-[0_8px_32px_rgba(0,0,0,0.65)] flex items-center justify-between gap-3"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
      >
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#06B6D4]/30 to-[#7C3AED]/30 border border-white/15 flex items-center justify-center shrink-0 text-[#38BDF8]">
          {kind === 'radio' ? <Radio size={18} /> : <Music size={18} />}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">{title}</p>
          <p className="text-[11px] text-slate-300/80 truncate">
            {error || subtitle || (kind === 'radio' ? 'بث إذاعي مباشر' : 'ملف صوتي من جهازك')}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
          className="w-9 h-9 rounded-full bg-[#38BDF8] text-[#04091B] flex items-center justify-center cursor-pointer"
        >
          {isPlaying ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'تشغيل الصوت' : 'كتم'}
          className="p-2 rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
        >
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق المشغل الصوتي"
          className="p-2 rounded-lg bg-white/10 text-slate-300 hover:bg-red-600/80 hover:text-white cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
