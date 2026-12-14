/**
 * Adresses d'envoi acceptées : celles des services de notification des
 * navigateurs, en HTTPS. Le site n'envoie jamais de requête ailleurs (une
 * adresse choisie par un tiers ne peut pas viser un service interne).
 */
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "notify.windows.com", "push.apple.com"];

/** `allowLocal` : serveur de test local (http://127.0.0.1), pour les tests de bout en bout seulement. */
export function isAllowedPushEndpoint(value: string, allowLocal = process.env.PUSH_ALLOW_LOCAL_ENDPOINTS === "1"): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password || value.length > 1000) return false;
  if (allowLocal && url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) return true;
  if (url.protocol !== "https:" || url.port !== "") return false;
  return PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}
