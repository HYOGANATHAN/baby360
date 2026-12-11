import { BabyIcon } from "lucide-react";

/** Illustration d'accueil (originale) : cœur turquoise, bulles et étincelles. Décorative. */
export function HeroIllustration({ className = "" }: { className?: string }) {
  return (
    <div className={`relative mx-auto aspect-square w-full max-w-[280px] ${className}`} aria-hidden>
      <svg viewBox="0 0 280 280" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="b360-heart" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7fe3dc" />
            <stop offset="1" stopColor="#14a39f" />
          </linearGradient>
          <linearGradient id="b360-pink" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd9e6" />
            <stop offset="1" stopColor="#f7b8cd" />
          </linearGradient>
        </defs>
        <circle cx="222" cy="70" r="26" fill="url(#b360-pink)" opacity="0.9" />
        <circle cx="52" cy="214" r="16" fill="#cfe9fb" />
        <path
          d="M140 236c-8-6-92-58-92-122 0-30 23-52 51-52 18 0 33 9 41 24 8-15 23-24 41-24 28 0 51 22 51 52 0 64-84 116-92 122z"
          fill="url(#b360-heart)"
          transform="rotate(-8 140 150)"
        />
        <path
          d="M140 214c-7-5-72-47-72-98 0-22 17-38 37-38 15 0 27 8 35 21"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.45"
          strokeWidth="6"
          strokeLinecap="round"
          transform="rotate(-8 140 150)"
        />
        {[
          [44, 64, 10],
          [236, 168, 8],
          [70, 120, 6],
          [208, 228, 7],
        ].map(([x, y, r]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`} fill="#3cc8c5" />
        ))}
      </svg>
      <span className="absolute top-1/2 left-1/2 grid size-24 -translate-x-1/2 -translate-y-[58%] place-items-center rounded-full bg-white/90 text-[#0b7a78] shadow-[0_12px_30px_rgb(11_122_120/0.25)]">
        <BabyIcon className="size-12" strokeWidth={1.6} />
      </span>
    </div>
  );
}
