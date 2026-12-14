/** Biberon du logo (même dessin que les icônes de l'application, scripts/make-icons.mjs). */
export function BottleMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="12 10 76 76" className={className} aria-hidden focusable="false">
      <path d="M44.5 25C44.5 18 47 12.5 50 12.5S55.5 18 55.5 25Z" fill="#fff" />
      <rect x="37" y="24" width="26" height="9" rx="3" fill="#fff" />
      <path
        d="M39 35H61C64.5 35 66 38 66 41V76C66 80.5 63 84 58.5 84H41.5C37 84 34 80.5 34 76V41C34 38 35.5 35 39 35Z"
        fill="#fff"
      />
      <path d="M39.5 46H45M39.5 55H43M39.5 64H45M39.5 73H43" stroke="#0b7a78" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
      <path
        transform="translate(46.5 53) scale(.62)"
        d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
        fill="#0b7a78"
      />
    </svg>
  );
}
