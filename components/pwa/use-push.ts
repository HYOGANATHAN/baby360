"use client";

import { useCallback, useEffect, useState } from "react";
import { type PushPrefs, deletePushSubscription, getPushPrefs, savePushSubscription, updatePushPrefs } from "@/app/(app)/parametres/push-actions";

/** Clé publique VAPID du site (vide : notifications pas configurées). */
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushStatus =
  | "loading"
  | "unsupported" // navigateur sans notifications
  | "needs-install" // iPhone : seulement une fois installée sur l'écran d'accueil
  | "unconfigured" // clés absentes sur le serveur
  | "no-worker" // pas de service worker (mode développement)
  | "denied" // bloquées dans les réglages
  | "off"
  | "on";

export const ALL_PREFS: PushPrefs = { feed: true, diaper: true, medication: true, stock: true };

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function detect(): Promise<{ status: PushStatus; prefs: PushPrefs | null; endpoint: string | null }> {
  const none = { prefs: null, endpoint: null };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return { status: isIos() && !isStandalone() ? "needs-install" : "unsupported", ...none };
  }
  if (!PUBLIC_KEY) return { status: "unconfigured", ...none };
  if (Notification.permission === "denied") return { status: "denied", ...none };
  // Le service worker s'enregistre au chargement de la page : on lui laisse quelques secondes.
  const reg =
    (await navigator.serviceWorker.getRegistration()) ??
    (await Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((resolve) => setTimeout(resolve, 4000))]));
  if (!reg) return { status: "no-worker", ...none };
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return { status: "off", ...none };
  const prefs = await getPushPrefs(sub.endpoint);
  return prefs ? { status: "on", prefs, endpoint: sub.endpoint } : { status: "off", prefs: null, endpoint: sub.endpoint };
}

/** État des notifications sur cet appareil, et gestes pour les activer, régler ou désactiver. */
export function usePush() {
  const [state, setState] = useState<{ status: PushStatus; prefs: PushPrefs | null; endpoint: string | null }>({ status: "loading", prefs: null, endpoint: null });
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => setState(await detect()), []);
  useEffect(() => {
    let alive = true;
    detect().then((s) => alive && setState(s), () => alive && setState({ status: "unsupported", prefs: null, endpoint: null }));
    return () => {
      alive = false;
    };
  }, []);

  /** Demande l'autorisation, abonne l'appareil et l'enregistre pour ce compte. */
  const enable = useCallback(
    async (prefs: PushPrefs): Promise<{ ok: boolean; message: string }> => {
      setBusy(true);
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          await refresh();
          return { ok: false, message: "Notifications refusées : autorisez-les dans les réglages du navigateur." };
        }
        const reg = await navigator.serviceWorker.ready;
        const applicationServerKey = keyBytes(PUBLIC_KEY);
        let sub = await reg.pushManager.getSubscription();
        try {
          sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
        } catch {
          // Abonnement fait avec une autre clé du site : on le remplace
          await sub?.unsubscribe();
          sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
        }
        const keys = sub.toJSON().keys ?? {};
        const clean = (v?: string) => (v ?? "").replace(/=+$/, "");
        const result = await savePushSubscription({ endpoint: sub.endpoint, p256dh: clean(keys.p256dh), auth: clean(keys.auth) }, prefs);
        await refresh();
        return result;
      } catch (error) {
        console.error(error);
        return { ok: false, message: "Les notifications n'ont pas pu être activées sur cet appareil." };
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const update = useCallback(
    async (prefs: PushPrefs): Promise<{ ok: boolean; message: string }> => {
      setState((s) => ({ ...s, prefs }));
      // Pas encore abonné : simple choix, enregistré à l'activation
      if (state.status !== "on" || !state.endpoint) return { ok: true, message: "" };
      return updatePushPrefs(state.endpoint, prefs);
    },
    [state.status, state.endpoint],
  );

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      const endpoint = sub?.endpoint ?? state.endpoint;
      await sub?.unsubscribe();
      const result = await deletePushSubscription(endpoint);
      await refresh();
      return result;
    } finally {
      setBusy(false);
    }
  }, [refresh, state.endpoint]);

  return { ...state, busy, enable, update, disable };
}
