"use client";

import { useSyncExternalStore } from "react";

/**
 * Heure courante arrondie au pas demandé, rafraîchie automatiquement.
 * `serverValue` est utilisé au rendu serveur et à l'hydratation (pas d'écart).
 */
export function useClock(stepMs: number, serverValue: number | null = null): number | null {
  return useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, Math.min(stepMs, 1000));
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / stepMs) * stepMs,
    () => serverValue,
  );
}
