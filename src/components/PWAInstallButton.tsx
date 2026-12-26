import { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="تثبيت آدم Adam IPTV كتطبيق"
        className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#F5C563] to-[#D97706] hover:brightness-110 text-[#090F22] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
          compact ? 'h-9 px-2.5 text-[11px]' : 'px-4 py-2.5 text-sm'
        } ${className}`}
      >
        <Download size={compact ? 14 : 16} />
        <span>{compact ? 'تثبيت' : 'تثبيت التطبيق'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="تثبيت على iPhone / iPad"
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#F5C563]/45 bg-[#09122A]/80 hover:border-[#F5C563] text-[#F5C563] font-bold cursor-pointer whitespace-nowrap ${
            compact ? 'h-9 px-2.5 text-[11px]' : 'px-4 py-2.5 text-sm'
          } ${className}`}
        >
          <Smartphone size={compact ? 14 : 16} />
          <span>{compact ? 'تثبيت' : 'تثبيت على آيفون'}</span>
        </button>

        {showIOSGuide && (
          <div
            dir="rtl"
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm adam-glass-panel rounded-2xl p-6 text-right flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold text-[#F5C563]">
                  تثبيت على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari.
                <br />
                2. مرّر لأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-2 py-2.5 rounded-xl bg-[#2DD4BF] text-[#041824] font-bold text-sm cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      className="fixed bottom-4 left-4 z-[70] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-600/95 backdrop-blur-md border border-amber-300/50 text-xs font-bold text-white shadow-xl"
    >
      <WifiOff size={14} />
      <span>وضع بدون إنترنت — يتم عرض البيانات المحفوظة</span>
    </div>
  );
}
