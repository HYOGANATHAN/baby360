/*
 * Service worker de Baby 360 (application installable).
 *
 * Confidentialité : aucune page de l'application ni aucune donnée (Supabase,
 * actions serveur, photos) n'est mise en cache : elles restent privées et à
 * jour. Seuls sont gardés les fichiers statiques publics (scripts et styles
 * versionnés de Next.js, icônes) et la page « Hors ligne », affichée quand une
 * page ne peut pas être chargée faute de réseau.
 *
 * Notifications : affiche les rappels envoyés par le site (repas, change,
 * médicament) ; un toucher ouvre la page indiquée (toujours sur ce site).
 */
const VERSION = "baby360-v2";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/hors-ligne";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];
const MAX_STATIC = 300;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Fichiers statiques publics et immuables : servis depuis le cache, sinon téléchargés puis gardés. */
const isStaticAsset = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    // Les anciennes versions des fichiers s'accumulent à chaque mise à jour : on garde les plus récentes.
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) {
      if (!PRECACHE.includes(new URL(key.url).pathname)) await cache.delete(key);
    }
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase et autres : jamais interceptés

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  // Pages : toujours le réseau (données privées et à jour) ; sans réseau, la page « Hors ligne ».
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL).then((page) => page ?? Response.error())));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Baby 360", {
      body: data.body || "",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      lang: "fr",
      data: { url: data.url || "/tableau-de-bord" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/tableau-de-bord", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((w) => new URL(w.url).origin === target.origin);
      if (!open) return self.clients.openWindow(target.href);
      await open.focus();
      return open.navigate(target.href);
    }),
  );
});
