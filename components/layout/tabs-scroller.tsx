"use client";

import { useEffect, useRef } from "react";

/** Rangée d'onglets défilante : l'onglet de la page courante est ramené dans la vue. */
export function TabsScroller({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    const left = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left) });
  });
  return (
    <nav
      ref={ref}
      aria-label={label}
      className="mb-5 flex w-fit max-w-full overflow-x-auto rounded-full glass ring-1 ring-white/70 p-1 [scrollbar-width:none]"
    >
      {children}
    </nav>
  );
}
