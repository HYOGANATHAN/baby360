// Baby 360 - compile l'application pour la pile Supabase locale puis lance Playwright.
// Prérequis : npm run supabase:start (Docker). Arguments transmis à Playwright.
import { spawnSync } from "node:child_process";
import { LOCAL_SUPABASE_URL, localAnonKey, localPushEnv } from "./local-keys.mjs";

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: LOCAL_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localAnonKey(),
  NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
  // Notifications : clés de test publiques et envoi vers un serveur local du test
  ...localPushEnv(),
  // Codes-barres : pas de recherche dans les bases ouvertes pendant les tests
  PRODUCT_LOOKUP: "off",
};

try {
  const res = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } });
  if (!res.ok) throw new Error(String(res.status));
} catch {
  console.error("La pile Supabase locale ne répond pas : lancez d'abord « npm run supabase:start ».");
  process.exit(1);
}

const run = (cmd, args) => spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" }).status ?? 1;

if (!process.argv.includes("--no-build")) {
  const status = run("npx", ["next", "build"]);
  if (status !== 0) process.exit(status);
}
process.exit(run("npx", ["playwright", "test", ...process.argv.slice(2).filter((a) => a !== "--no-build")]));
