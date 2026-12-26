import { useState } from 'react';
import { Film, Tv, Sparkles, Radio } from 'lucide-react';
import type { MediaItem, MediaKind } from '../types';

const TONE_CLASSES: Record<NonNullable<MediaItem['fallbackTone']>, string> = {
  navy: 'from-[#0C1438] via-[#131F54] to-[#070A1C]',
  purple: 'from-[#2A115A] via-[#1B1347] to-[#0A081E]',
  blue: 'from-[#0D2A66] via-[#121D4C] to-[#070B1E]',
  gold: 'from-[#3D2E12] via-[#1C1B38] to-[#090B1A]',
  emerald: 'from-[#0C332B] via-[#121F3E] to-[#070A1C]',
  slate: 'from-[#1B223D] via-[#141936] to-[#070A1C]',
};

interface MediaPosterProps {
  src?: string;
  alt: string;
  kind: MediaKind;
  tone?: MediaItem['fallbackTone'];
  className?: string;
  iconSize?: number;
}

export function MediaPoster({
  src,
  alt,
  kind,
  tone = 'navy',
  className = '',
  iconSize = 32,
}: MediaPosterProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && !failed);

  const Icon =
    kind === 'live' ? Radio : kind === 'vod' ? Film : kind === 'anime' ? Sparkles : Tv;

  if (showImage) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${TONE_CLASSES[tone]} flex flex-col items-center justify-center p-4 text-center ${className}`}
    >
      <Icon size={iconSize} className="text-[#C9A24B]/80 mb-2 shrink-0" />
      <span className="text-xs text-slate-300/80 line-clamp-2 leading-relaxed">{alt}</span>
    </div>
  );
}
