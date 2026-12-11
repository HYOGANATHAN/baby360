// Baby 360 - mode réseau : tester l'application depuis un téléphone sur le même Wi-Fi.
//
//   npm run dev:reseau            (adresse Wi-Fi détectée)
//   npm run dev:reseau -- 192.168.1.20   (adresse imposée)
//
// - « next dev » écoute sur le réseau local (port 3200) ;
// - la pile Supabase locale reste liée à 127.0.0.1 : un relais TCP l'expose sur
//   l'adresse Wi-Fi (port 54421) seulement tant que ce script tourne ;
// - Ctrl+C arrête les deux.
// À n'utiliser que sur un réseau de confiance (Wi-Fi personnel, partage de
// connexion du téléphone) : la pile locale utilise les clés de développement
// publiques de Supabase et des comptes de test. Le pare-feu Windows doit
// autoriser Node.js sur les réseaux privés (ports 3200 et 54421).
import { spawn, spawnSync } from "node:child_process";
import { createConnection, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { LOCAL_SUPABASE_URL, localAnonKey } from "./local-keys.mjs";

const APP_PORT = 3200;
const SUPABASE_PORT = Number(new URL(LOCAL_SUPABASE_URL).port);

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const VIRTUAL = /vethernet|virtual|vmware|virtualbox|docker|wsl|hyper-v|loopback|bluetooth|tailscale|zerotier/i;

function lanAddress() {
  const candidates = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || !isPrivate(a.address)) continue;
      candidates.push({ name, ip: a.address, score: (VIRTUAL.test(name) ? 0 : 2) + (/wi-?fi|wlan|sans fil/i.test(name) ? 1 : 0) });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return { best: candidates[0], all: candidates };
}

const portFree = (port, host) =>
  new Promise((resolve) => {
    const srv = createServer().once("error", () => resolve(false)).once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, host);
  });

const forced = process.argv.slice(2).find((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a));
const { best, all } = lanAddress();
const ip = forced ?? best?.ip;
if (!ip) {
  console.error("Aucune adresse de réseau local trouvée : le PC est-il connecté au Wi-Fi ?");
  process.exit(1);
}

const anonKey = localAnonKey();
try {
  const res = await fetch(`${LOCAL_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: anonKey } });
  if (!res.ok) throw new Error(String(res.status));
} catch {
  console.error("La pile Supabase locale ne répond pas : lancez d'abord « npm run supabase:start ».");
  process.exit(1);
}
if (!(await portFree(APP_PORT))) {
  console.error(`Le port ${APP_PORT} est déjà utilisé (application déjà lancée ?). Arrêtez-la, puis relancez « npm run dev:reseau ».`);
  process.exit(1);
}
if (!(await portFree(SUPABASE_PORT, ip))) {
  console.error(`Le port ${SUPABASE_PORT} est déjà utilisé sur ${ip}.`);
  process.exit(1);
}

// Relais TCP (HTTP et WebSocket du temps réel) : <ip>:54421 → 127.0.0.1:54421
const relay = createServer((client) => {
  const upstream = createConnection(SUPABASE_PORT, "127.0.0.1");
  client.pipe(upstream).pipe(client);
  const close = () => {
    client.destroy();
    upstream.destroy();
  };
  client.on("error", close);
  upstream.on("error", close);
});
await new Promise((resolve, reject) => relay.once("error", reject).listen(SUPABASE_PORT, ip, resolve));

const appUrl = `http://${ip}:${APP_PORT}`;
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://${ip}:${SUPABASE_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anonKey,
  NEXT_PUBLIC_SITE_URL: appUrl,
  BABY360_DEV_HOST: ip, // next.config.ts : origine autorisée en développement
};

console.log("");
console.log("  Baby 360 - mode réseau");
console.log(`  Sur le téléphone (même Wi-Fi) : ${appUrl}`);
console.log(`  Sur ce PC : ${appUrl} (pas localhost dans ce mode)`);
if (!forced && all.length > 1) console.log(`  Autres adresses possibles : ${all.slice(1).map((c) => `${c.ip} (${c.name})`).join(", ")}`);
console.log("  Réseau de confiance seulement. Ctrl+C pour arrêter.");
console.log("");

const child = spawn(`npx next dev -H 0.0.0.0 -p ${APP_PORT}`, { stdio: "inherit", env, shell: true });
// Sous Windows, tuer « cmd » ne suffit pas : on arrête toute l'arborescence (next dev compris).
const stop = () => {
  relay.close();
  if (process.platform === "win32" && child.pid) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => {
  relay.close();
  process.exit(code ?? 0);
});
