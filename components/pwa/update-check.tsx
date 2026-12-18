"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID ?? "local";
const EVERY_MS = 15 * 60 * 1000;

async function onlineVersion(): Promise<string | null> {
  try {
    const res = await fetch("/version", { cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) return null;
    const data: unknown = await res.json();
    const v = (data as { version?: unknown }).version;
    return typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : null;
  } catch {
    return null; // hors ligne : on réessaiera
  }
}

/** Un formulaire ou une fenêtre est ouvert : ne pas recharger sous les doigts. */
const busy = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]')) || document.activeElement?.matches("input, textarea, select") === true;

/**
 * Application installée (PWA) : elle peut rester ouverte des jours en arrière-plan
 * avec l'ancienne version. À chaque retour dans l'application, et toutes les
 * 15 minutes, on compare avec la version en ligne : au retour, rechargement
 * direct ; sinon, un message propose la mise à jour.
 */
export function UpdateCheck() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || CURRENT === "local") return;
    let offered = false;
    let checking = false;

    async function check(resumed: boolean) {
      if (checking || offered) return;
      checking = true;
      const online = await onlineVersion();
      checking = false;
      if (!online || online === CURRENT) return;
      void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => undefined);
      if (resumed && !busy()) {
        window.location.reload();
        return;
      }
      offered = true;
      toast("Nouvelle version de Baby 360", {
        description: "Mettez à jour pour avoir les dernières fonctions.",
        duration: Infinity,
        action: { label: "Mettre à jour", onClick: () => window.location.reload() },
      });
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void check(true);
    };
    void check(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    const timer = window.setInterval(() => document.visibilityState === "visible" && void check(false), EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
