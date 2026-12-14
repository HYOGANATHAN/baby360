import { execFileSync } from "node:child_process";
import { createECDH, randomUUID } from "node:crypto";
import { type IncomingHttpHeaders, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { decryptPayload } from "../push-decrypt";
import { addBaby, signUp } from "./helpers";

/** SQL sur la base locale (préparation des données du test, en administrateur). */
const psql = (sql: string) =>
  execFileSync("docker", ["exec", "-i", process.env.BABY360_DB_CONTAINER ?? "baby360-local-db-1", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-tAq"], { input: sql })
    .toString()
    .trim();
const SECRET = process.env.CRON_SECRET ?? "";
const parisClock = (d: Date) => d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
const parisDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

test.describe("notifications : rappels repas, change et médicament", () => {
  test.beforeAll(() => {
    expect(SECRET.length, "CRON_SECRET de test (scripts/e2e.mjs)").toBeGreaterThanOrEqual(32);
    psql(`insert into private.push_cron (id, secret_hash) values (1, extensions.digest('${SECRET}', 'sha256'))
          on conflict (id) do update set secret_hash = excluded.secret_hash;`);
  });

  test("la tâche planifiée refuse sans le bon secret", async ({ request }) => {
    expect((await request.post("/notifications/envoi")).status()).toBe(401);
    expect((await request.post("/notifications/envoi", { headers: { Authorization: "Bearer mauvais-secret-mauvais-secret-mauvais" } })).status()).toBe(401);
    // Même avec le bon secret, les fonctions de la base refusent un appel direct sans lui
    const direct = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/push_tick_data`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "", "Content-Type": "application/json" },
      data: { p_secret: "x".repeat(40) },
    });
    expect(direct.status()).toBeGreaterThanOrEqual(400);
  });

  test("envoie les rappels dus, chiffrés, une seule fois ; oublie un appareil désabonné", async ({ page, request }) => {
    // Faux service de notification : reçoit les envois du site
    const received: { url: string; headers: IncomingHttpHeaders; body: Buffer }[] = [];
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        received.push({ url: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks) });
        res.statusCode = req.url?.startsWith("/parti") ? 410 : 201;
        res.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;

    try {
      const { email } = await signUp(page);
      await addBaby(page, "Lina");
      const userId = psql(`select id from auth.users where email = '${email}'`);
      const [babyId, householdId] = psql(`select id || '|' || household_id from public.babies where household_id in
        (select household_id from public.household_members where user_id = '${userId}')`).split("|");

      // Lina : repas toutes les 3 h, change toutes les 2 h. Biberon il y a 3 h 15 → repas en retard de 15 min ;
      // change il y a 2 h 15 → 15 min de retard ; Vitamine D dans 15 min.
      const now = new Date();
      psql(`
        update public.babies set feed_interval_min = 180, diaper_interval_min = 120 where id = '${babyId}';
        insert into public.baby_events (household_id, baby_id, type, started_at, data) values
          ('${householdId}', '${babyId}', 'bottle', now() - interval '195 minutes', '{"volume_ml": 120}'),
          ('${householdId}', '${babyId}', 'diaper', now() - interval '135 minutes', '{"kind": "wet"}');
        insert into public.treatments (household_id, baby_id, name, dose, starts_on, morning, morning_at)
          values ('${householdId}', '${babyId}', 'Vitamine D', '1 goutte', '${parisDay(now)}', 1, '${parisClock(new Date(now.getTime() + 15 * 60_000))}');`);

      // Deux appareils : le téléphone (tous les rappels) et un ancien appareil désabonné (médicament seulement)
      const phone = createECDH("prime256v1");
      phone.generateKeys();
      const auth = Buffer.alloc(16, 3);
      const sub = (path: string, prefs: string) =>
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, feed, diaper, medication)
         values ('${userId}', 'http://127.0.0.1:${port}/${path}/${randomUUID()}', '${phone.getPublicKey().toString("base64url")}', '${auth.toString("base64url")}', ${prefs});`;
      psql(sub("telephone", "true, true, true") + sub("parti", "false, false, true"));

      const tick = () => request.post("/notifications/envoi", { headers: { Authorization: `Bearer ${SECRET}` } });
      const first = await tick();
      expect(first.status()).toBe(200);

      // Les rappels de ce test (un autre test peut lancer la même tâche en parallèle : on attend nos envois)
      const mine = () => received.filter((r) => r.url.startsWith("/telephone"));
      await expect.poll(() => mine().length).toBe(3);
      for (const r of mine()) {
        expect(r.headers["content-encoding"]).toBe("aes128gcm");
        expect(r.headers.ttl).toBe("900");
        expect(r.headers.authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
      }
      const messages = mine().map((r) => JSON.parse(decryptPayload(r.body, phone.getPrivateKey(), auth).toString()));
      expect(messages.map((m) => m.title).sort()).toEqual(["Change de Lina : 10 min de retard", "Repas de Lina : 10 min de retard", "Vitamine D dans 20 min"]);
      expect(messages.find((m) => m.title.startsWith("Vitamine D")).body).toMatch(/^Prise du matin de Lina à \d{2}:\d{2} \(1 goutte\)\.$/);
      expect(messages.every((m) => m.url === "/tableau-de-bord")).toBe(true);

      // Ancien appareil : 410 → oublié
      await expect.poll(() => received.filter((r) => r.url.startsWith("/parti")).length).toBe(1);
      await expect.poll(() => psql(`select count(*) from public.push_subscriptions where user_id = '${userId}'`)).toBe("1");

      // Deuxième passage : rien de nouveau
      expect((await tick()).status()).toBe(200);
      await page.waitForTimeout(500);
      expect(mine()).toHaveLength(3);
    } finally {
      server.close();
    }
  });

  test("réglages de l'appareil et proposition sur l'accueil", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Lina");
    await page.goto("/tableau-de-bord");
    const prompt = page.getByRole("region", { name: "Rappels" });
    await expect(prompt.getByText("Être prévenu sur ce téléphone ?")).toBeVisible();
    await prompt.getByRole("button", { name: "Plus tard" }).click();
    await expect(prompt).toBeHidden();
    await page.reload();
    await expect(page.getByText("Saisie rapide")).toBeVisible();
    await expect(page.getByRole("region", { name: "Rappels" })).toHaveCount(0);

    await page.goto("/parametres#notifications");
    const card = page.locator("#notifications");
    await expect(card.getByRole("checkbox", { name: /^Repas/ })).toBeChecked();
    await expect(card.getByRole("checkbox", { name: /^Change/ })).toBeChecked();
    await expect(card.getByRole("checkbox", { name: /^Médicament/ })).toBeChecked();
    await expect(card.getByRole("button", { name: "Activer les notifications" })).toBeVisible();
  });
});
