export function AdamCrownLogo() {
  return (
    <div className="relative inline-flex flex-col items-center shrink-0 mt-3.5 sm:mt-4 select-none">
      {/* Royal Gold Crown with Red Ruby Jewel seated atop the frame */}
      <svg
        viewBox="0 0 88 46"
        aria-hidden="true"
        className="w-11 h-6 sm:w-14 sm:h-7 -mb-2 relative z-20 drop-shadow-[0_3px_8px_rgba(0,0,0,0.75)]"
      >
        <defs>
          <linearGradient id="adamCrownGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF7D1" />
            <stop offset="35%" stopColor="#F5C563" />
            <stop offset="72%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <linearGradient id="adamCrownTrim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF3BF" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <radialGradient id="adamRubyGrad" cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#FF9AA8" />
            <stop offset="35%" stopColor="#EF4444" />
            <stop offset="75%" stopColor="#B91C1C" />
            <stop offset="100%" stopColor="#450A0A" />
          </radialGradient>
        </defs>

        {/* Crown Body */}
        <path
          d="M12 34 L6 14 L25 23 L44 6 L63 23 L82 14 L76 34 Z"
          fill="url(#adamCrownGold)"
          stroke="#78350F"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Subtle Inner Crown Ridge Highlight */}
        <path
          d="M16 32 L11 17 L26 25 L44 10 L62 25 L77 17 L72 32 Z"
          fill="none"
          stroke="rgba(255,247,209,0.55)"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Finial Gold Pearls */}
        <circle cx="6" cy="12" r="3.4" fill="url(#adamCrownTrim)" stroke="#78350F" strokeWidth="1" />
        <circle cx="44" cy="4.5" r="3.8" fill="url(#adamCrownTrim)" stroke="#78350F" strokeWidth="1" />
        <circle cx="82" cy="12" r="3.4" fill="url(#adamCrownTrim)" stroke="#78350F" strokeWidth="1" />

        {/* Base Gold Band */}
        <rect
          x="12"
          y="33.5"
          width="64"
          height="8"
          rx="3"
          fill="url(#adamCrownGold)"
          stroke="#78350F"
          strokeWidth="1.4"
        />
        <line x1="16" y1="36" x2="72" y2="36" stroke="#FFF7D1" strokeWidth="0.9" strokeOpacity="0.65" />

        {/* Center Red Ruby Jewel */}
        <g className="adam-ruby-glow">
          <polygon
            points="44,19 50.5,26.5 44,34 37.5,26.5"
            fill="url(#adamRubyGrad)"
            stroke="#FFF3BF"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="44,21.5 47.2,25.5 44,27.5 40.8,25.5"
            fill="rgba(255,255,255,0.45)"
          />
        </g>

        {/* Side mini red accent gems on the band */}
        <circle cx="27" cy="37.5" r="2.2" fill="url(#adamRubyGrad)" stroke="#FDE68A" strokeWidth="0.8" />
        <circle cx="61" cy="37.5" r="2.2" fill="url(#adamRubyGrad)" stroke="#FDE68A" strokeWidth="0.8" />
      </svg>

      {/* Continuously Rotating Shiny Golden Border Box */}
      <div className="adam-logo-orbit">
        <div className="adam-logo-inner px-3.5 sm:px-4 pt-2 pb-1.5 leading-none text-center">
          <span aria-hidden="true" className="adam-logo-shimmer" />
          <div className="relative z-10 flex items-baseline justify-center gap-1.5 sm:gap-2">
            <span className="font-display text-xl sm:text-2xl lg:text-[26px] font-extrabold bg-gradient-to-b from-[#FFF7D1] via-[#F5C563] to-[#D97706] bg-clip-text text-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
              آدم
            </span>
            <span
              dir="ltr"
              className="font-display text-xl sm:text-2xl lg:text-[26px] font-extrabold bg-gradient-to-b from-[#FFF7D1] via-[#F5C563] to-[#D97706] bg-clip-text text-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
            >
              Adam
            </span>
          </div>
          <p
            dir="ltr"
            className="relative z-10 text-[10px] sm:text-[11px] font-extrabold tracking-[0.22em] text-center mt-0.5"
          >
            <span className="text-amber-50/95">IPTV </span>
            <span className="text-[#FDE68A] drop-shadow-[0_0_8px_rgba(245,197,99,0.75)]">4K</span>
          </p>
        </div>
      </div>
    </div>
  );
}
