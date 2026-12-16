// Baby 360 - mesure la vitesse des pages avec une base « lointaine ».
// Un relais local ajoute un délai à chaque requête vers Supabase (par défaut
// 80 ms, l'aller-retour Washington-Europe), compile l'application, la lance,
// se connecte au compte de démonstration et chronomètre chaque page. La
// vérification de session (/auth/v1/user) n'est pas retardée : en ligne, les
// jetons ES256 se vérifient sur place, sans appel réseau.
//   node scripts/perf.mjs [--delay=80] [--no-build] [--runs=3]
// Prérequis : pile Supabase locale (npm run supabase:start) et jeu de démonstration.
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import { chromium } from "@playwright/test";
import { LOCAL_SUPABASE_URL, localAnonKey } from "./local-keys.mjs";

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
};
const DELAY = Number(arg("delay", "80"));
const RUNS = Number(arg("runs", "3"));
const TRACE = arg("trace", null); // pages (séparées par des virgules, ou « all ») : liste leurs requêtes vers la base
let traceStart = 0;
const traced = [];
const RELAY_PORT = 54399;
const APP_PORT = 3300;
const PAGES = ["/tableau-de-bord", "/suivi", "/statistiques", "/stocks", "/sante", "/calendrier", "/famille", "/comparateur", "/comparateur/essentiels", "/budget"];

// Relais : délai fixe, puis transfert tel quel vers la pile locale ; compte les requêtes.
const upstream = new URL(LOCAL_SUPABASE_URL);
let count = 0;
const relay = http.createServer((req, res) => {
  count++;
  if (traceStart) traced.push(`${String(Date.now() - traceStart).padStart(5)} ms  ${req.method} ${decodeURIComponent(req.url ?? "").slice(0, 110)}`);
  setTimeout(() => {
    const out = http.request(
      { host: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: { ...req.headers, host: upstream.host } },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    out.on("error", () => res.writeHead(502).end());
    req.pipe(out);
  }, req.url?.startsWith("/auth/v1/user") ? 0 : DELAY);
});
await new Promise((r) => relay.listen(RELAY_PORT, "127.0.0.1", r));

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${RELAY_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localAnonKey(),
  NEXT_PUBLIC_SITE_URL: `http://localhost:${APP_PORT}`,
};
const shell = process.platform === "win32";
if (!process.argv.includes("--no-build")) {
  if ((spawnSync("npx", ["next", "build"], { stdio: "inherit", env, shell }).status ?? 1) !== 0) process.exit(1);
}
const server = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { env, shell, stdio: "ignore" });
const stop = () => {
  if (shell) spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else server.kill();
  relay.close();
};

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`http://localhost:${APP_PORT}/connexion`)).ok) break;
    } catch {}
    if (i > 120) throw new Error("Le serveur ne démarre pas.");
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage();
  await page.goto(`http://localhost:${APP_PORT}/connexion`);
  await page.getByLabel("Adresse e-mail").fill("demo@exemple.test");
  await page.getByLabel("Mot de passe", { exact: true }).fill("Demo-bebe-2026");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(/tableau-de-bord/, { timeout: 30_000 });

  const rows = [];
  for (const path of PAGES) {
    const times = [];
    let requests = 0;
    for (let r = 0; r <= RUNS; r++) {
      count = 0;
      await page.goto(`http://localhost:${APP_PORT}${path}`, { waitUntil: "load" });
      const nav = await page.evaluate(() => {
        const n = performance.getEntriesByType("navigation")[0];
        return { first: n.responseStart, done: n.responseEnd };
      });
      if (r > 0) {
        // premier passage ignoré (compilation à la volée, cache froid)
        times.push(nav);
        requests = count;
      }
    }
    const median = (k) => times.map((t) => t[k]).sort((a, b) => a - b)[Math.floor(times.length / 2)];
    rows.push({ page: path, "1er octet (ms)": Math.round(median("first")), "page complète (ms)": Math.round(median("done")), "requêtes base": requests, "≈ allers-retours": Math.round(median("done") / DELAY) });
  }
  for (const path of TRACE === "all" ? PAGES : (TRACE?.split(",") ?? [])) {
    traced.length = 0;
    traceStart = Date.now();
    await page.goto(`http://localhost:${APP_PORT}${path}`, { waitUntil: "load" });
    traceStart = 0;
    console.log(`\nRequêtes de ${path} (départ de chaque requête, hors vérification de session) :\n${traced.filter((l) => !l.includes("/auth/v1/user")).join("\n")}`);
  }
  await browser.close();
  console.log(`\nDélai simulé vers la base : ${DELAY} ms par requête (médiane de ${RUNS} passages)`);
  console.table(rows);
} finally {
  stop();
}
