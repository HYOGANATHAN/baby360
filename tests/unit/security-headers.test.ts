import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/lib/security-headers";

const get = (h: { key: string; value: string }[], k: string) => h.find((x) => x.key === k)?.value ?? "";

describe("en-têtes de sécurité", () => {
  it("production : CSP stricte, seule origine tierce = Supabase, HSTS", () => {
    const h = securityHeaders({ supabaseUrl: "https://abc.supabase.co/", dev: false });
    const csp = get(h, "Content-Security-Policy");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    // Cadres : la page elle-même et les fichiers chargés en mémoire (aperçu des PDF), aucune origine tierce
    expect(csp).toContain("frame-src 'self' blob:");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    expect(get(h, "Strict-Transport-Security")).toContain("max-age=");
    expect(get(h, "X-Content-Type-Options")).toBe("nosniff");
    expect(get(h, "X-Frame-Options")).toBe("DENY");
  });

  it("développement : eval autorisé (React), pas de HSTS ni de mise à niveau forcée", () => {
    const h = securityHeaders({ supabaseUrl: "http://127.0.0.1:54421", dev: true });
    const csp = get(h, "Content-Security-Policy");
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(get(h, "Strict-Transport-Security")).toBe("");
  });
});
