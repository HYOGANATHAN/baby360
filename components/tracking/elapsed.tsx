"use client";

import { formatElapsed } from "@/lib/time";
import { useClock } from "@/lib/use-clock";

/** « il y a 2 h 15 », mis à jour chaque minute sans recharger la page. */
export function Elapsed({ from, serverNow }: { from: string; serverNow: string }) {
  const now = useClock(60_000, Date.parse(serverNow));
  return <time dateTime={from}>{formatElapsed(new Date(from), new Date(now ?? Date.parse(serverNow)))}</time>;
}
