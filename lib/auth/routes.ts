/** Pages accessibles sans être connecté. Tout le reste est privé par défaut. */
export const PUBLIC_ROUTES = ["/connexion", "/inscription", "/mot-de-passe-oublie", "/auth/confirm", "/configuration", "/rejoindre", "/confidentialite", "/mentions-legales", "/hors-ligne", "/notifications/envoi", "/version"];

/** Pages réservées aux visiteurs non connectés (redirigés vers l'application sinon). */
export const GUEST_ONLY_ROUTES = ["/connexion", "/inscription", "/mot-de-passe-oublie"];

export const HOME_ROUTE = "/tableau-de-bord";
export const LOGIN_ROUTE = "/connexion";

const matches = (pathname: string, route: string) => pathname === route || pathname.startsWith(`${route}/`);

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => matches(pathname, route));
}

export function isGuestOnlyRoute(pathname: string): boolean {
  return GUEST_ONLY_ROUTES.some((route) => matches(pathname, route));
}

/**
 * N'accepte qu'un chemin interne (« /suivi?x=1 ») pour éviter les redirections
 * ouvertes vers un site tiers (« //exemple.com », « https://… », « /\\… »).
 */
export function safeRedirectPath(value: unknown, fallback: string = HOME_ROUTE): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  return value;
}
