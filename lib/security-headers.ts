/**
 * En-têtes de sécurité appliqués à toutes les réponses (next.config.ts).
 *
 * CSP : les scripts en ligne de Next.js sont autorisés par 'unsafe-inline'.
 * Une CSP à nonce imposerait un rendu entièrement dynamique (plus de pages
 * pré-rendues) ; compromis documenté dans docs/SECURITY.md. Le reste est
 * strict : aucune origine tierce hormis le projet Supabase.
 */
export function securityHeaders({ supabaseUrl, dev }: { supabaseUrl?: string; dev: boolean }) {
  const supabase = supabaseUrl ? new URL(supabaseUrl).origin : "";
  const supabaseWs = supabase.replace(/^http/, "ws");
  const https = supabase.startsWith("https://");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`.trim(),
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${supabaseWs}${dev ? " ws: wss:" : ""}`.trim(),
    "worker-src 'self' blob:",
    // Aperçu des PDF de l'application (fichier chargé en mémoire, affiché dans un cadre).
    "frame-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https && !dev ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(), usb=(), browsing-topics=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
  ];
}
