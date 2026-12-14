// Baby 360 - génère les clés des notifications pour le site en ligne.
//   node scripts/notifications-keys.mjs
// Ajoute à .env.local (s'ils n'y sont pas déjà) : NEXT_PUBLIC_VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY, VAPID_SUBJECT et CRON_SECRET. Les valeurs ne sont PAS
// affichées : copiez-les vous-même de .env.local vers Vercel (Settings →
// Environment Variables), puis redéployez. Ne régénérez pas les clés VAPID
// ensuite : chaque appareil devrait réactiver ses notifications.
import { createECDH, randomBytes } from "node:crypto";
import { existsSync, readFileSync, appendFileSync } from "node:fs";

const FILE = ".env.local";
const current = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const has = (name) => new RegExp(`^${name}=`, "m").test(current);

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const site = process.argv[2] ?? "https://baby360.vercel.app";
const values = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: ecdh.getPublicKey().toString("base64url"),
  VAPID_PRIVATE_KEY: ecdh.getPrivateKey().toString("base64url"),
  VAPID_SUBJECT: site,
  CRON_SECRET: randomBytes(32).toString("base64url"),
};

if (has("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || has("VAPID_PRIVATE_KEY")) {
  console.log(`${FILE} contient déjà des clés VAPID : rien n'est changé.`);
  if (!has("CRON_SECRET")) {
    appendFileSync(FILE, `${current.endsWith("\n") || !current ? "" : "\n"}CRON_SECRET=${values.CRON_SECRET}\n`);
    console.log("CRON_SECRET ajouté.");
  }
  process.exit(0);
}

const lines = Object.entries(values).filter(([name]) => !has(name)).map(([name, value]) => `${name}=${value}`);
appendFileSync(FILE, `${current.endsWith("\n") || !current ? "" : "\n"}# Notifications (scripts/notifications-keys.mjs)\n${lines.join("\n")}\n`);
console.log(`Ajouté à ${FILE} : ${lines.map((l) => l.split("=")[0]).join(", ")}.`);
console.log("1. Copiez ces 4 lignes de .env.local dans Vercel (Settings → Environment Variables), puis redéployez.");
console.log("2. Collez la valeur de CRON_SECRET dans supabase/cron/rappels-notifications.sql et exécutez-le dans l'éditeur SQL de Supabase (sans enregistrer le fichier modifié).");
