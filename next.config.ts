import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Version déployée (commit Vercel), inscrite dans le client et le serveur : l'application
  // installée compare les deux et se recharge après une mise en ligne.
  env: { NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7) },
  // Mode réseau (npm run dev:reseau) : autorise l'adresse Wi-Fi du PC en développement.
  allowedDevOrigins: process.env.BABY360_DEV_HOST ? [process.env.BABY360_DEV_HOST] : [],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: process.env.NODE_ENV !== "production" }),
      },
      {
        // Service worker : toujours la dernière version (pas de cache HTTP)
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Documents médicaux : 10 Mo au plus (+ marge du formulaire). Contrôle réel côté serveur.
    serverActions: { bodySizeLimit: "11mb" },
    proxyClientMaxBodySize: "11mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
