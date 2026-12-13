import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test.describe("application installable (PWA)", () => {
  test("manifeste, icônes et service worker publics", async ({ request }) => {
    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.status()).toBe(200);
    const body = await manifest.json();
    expect(body).toMatchObject({ name: "Baby 360", lang: "fr", display: "standalone", start_url: "/tableau-de-bord" });
    expect(body.icons.map((i: { purpose?: string }) => i.purpose ?? "any")).toContain("maskable");
    for (const icon of body.icons as { src: string }[]) {
      const res = await request.get(icon.src);
      expect(res.status(), icon.src).toBe(200);
      expect(res.headers()["content-type"]).toBe("image/png");
    }
    const sw = await request.get("/sw.js", { maxRedirects: 0 });
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toContain("javascript");
    expect(sw.headers()["cache-control"]).toContain("no-cache");
    expect((await request.get("/apple-icon.png")).status()).toBe(200);
  });

  test("sans réseau : page « Hors ligne », et aucune page privée gardée en cache", async ({ page, context }) => {
    await signUp(page);
    await page.goto("/tableau-de-bord");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    // Service worker actif et maître de la page
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname);
      return urls;
    });
    expect(cached).toContain("/hors-ligne");
    expect(cached.filter((p) => !p.startsWith("/_next/static/") && !p.startsWith("/icons/") && p !== "/hors-ligne")).toEqual([]);

    await context.setOffline(true);
    await page.goto("/suivi");
    await expect(page.getByRole("heading", { name: "Pas de connexion" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
    await context.setOffline(false);
    // Réseau revenu : « Réessayer » recharge la page demandée
    await expect(async () => {
      await page.getByRole("button", { name: "Réessayer" }).click();
      await expect(page.getByRole("heading", { name: "Pas de connexion" })).toBeHidden({ timeout: 3_000 });
    }).toPass({ timeout: 15_000 });
  });
});
