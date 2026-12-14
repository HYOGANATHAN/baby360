// Baby 360 - cles de la pile Supabase LOCALE (supabase/local/docker-compose.yml).
// Le secret est la valeur de developpement publique du CLI Supabase : ces cles
// ne donnent acces qu'a la pile locale jetable. Jamais en production.
import { createECDH, createHash, createHmac } from "node:crypto";

export const LOCAL_SUPABASE_URL = "http://127.0.0.1:54421";
const LOCAL_JWT_SECRET = "super-secret-jwt-token-with-at-least-32-characters-long";

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Jeton « anon » signé pour la pile locale (équivalent de la clé publiable). */
export function localAnonKey() {
  const header = b64url({ alg: "HS256", typ: "JWT" });
  const payload = b64url({ iss: "supabase-local", role: "anon", iat: 1765411200, exp: 2081030400 });
  const signature = createHmac("sha256", LOCAL_JWT_SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

/** Jeton service_role de la pile locale : utilisé uniquement par le conteneur de stockage. */
export function localServiceKey() {
  const header = b64url({ alg: "HS256", typ: "JWT" });
  const payload = b64url({ iss: "supabase-local", role: "service_role", iat: 1765411200, exp: 2081030400 });
  const signature = createHmac("sha256", LOCAL_JWT_SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

/**
 * Notifications pour les tests locaux UNIQUEMENT : clés VAPID dérivées d'une
 * graine publique et secret de la tâche planifiée connus de tous. Jamais en
 * production (node scripts/notifications-keys.mjs génère les vraies clés).
 */
export function localPushEnv() {
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(createHash("sha256").update("baby360-tests-locaux-notifications").digest());
  return {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: ecdh.getPublicKey().toString("base64url"),
    VAPID_PRIVATE_KEY: ecdh.getPrivateKey().toString("base64url"),
    VAPID_SUBJECT: "http://localhost:3100",
    CRON_SECRET: "tests-locaux-secret-de-la-tache-planifiee-0123456789",
    PUSH_ALLOW_LOCAL_ENDPOINTS: "1",
  };
}

// node scripts/local-keys.mjs  -> lignes à coller dans .env.local pour développer contre la pile locale
if (import.meta.url === `file:///${process.argv[1]?.replaceAll("\\", "/")}`) {
  console.log(`NEXT_PUBLIC_SUPABASE_URL=${LOCAL_SUPABASE_URL}`);
  console.log(`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${localAnonKey()}`);
}
