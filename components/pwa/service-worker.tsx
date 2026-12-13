"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker (public/sw.js) en production : l'application
 * devient installable et affiche « Hors ligne » sans réseau. En développement,
 * il gênerait le rechargement à chaud : il n'est pas enregistré.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
      console.warn("Service worker non enregistré :", error);
    });
  }, []);
  return null;
}
