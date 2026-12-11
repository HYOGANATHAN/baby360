// Baby 360 - lance « next dev » branché sur la pile Supabase locale.
// Les clés de développement sont calculées à la volée (secret public du CLI
// Supabase) et passées en variables d'environnement : rien n'est écrit sur disque.
// Prérequis : npm run supabase:start (Docker).
import { spawn } from "node:child_process";
import { LOCAL_SUPABASE_URL, localAnonKey } from "./local-keys.mjs";

const port = process.env.PORT ?? "3200";
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: LOCAL_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localAnonKey(),
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
};

try {
  const res = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } });
  if (!res.ok) throw new Error(String(res.status));
} catch {
  console.error("La pile Supabase locale ne répond pas : lancez d'abord « npm run supabase:start ».");
  process.exit(1);
}

const child = spawn("npx", ["next", "dev", "-p", port], { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
