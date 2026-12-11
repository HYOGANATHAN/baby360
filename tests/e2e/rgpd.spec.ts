import { expect, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

// PNG 1×1 valide (fichier fictif généré pour le test)
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test.describe("finition : en-têtes, pages légales, lait, photo, export et effacement (pile Supabase locale)", () => {
  test("en-têtes de sécurité et pages légales publiques", async ({ page }) => {
    const res = await page.request.get("/connexion");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();

    await page.goto("/connexion");
    await page.getByRole("link", { name: "Confidentialité" }).click();
    await expect(page).toHaveURL(/\/confidentialite$/);
    await expect(page.getByRole("heading", { level: 1, name: "Politique de confidentialité" })).toBeVisible();
    await expect(page.getByText(/ne vaut pas attestation de conformité/)).toBeVisible();
    await page.getByRole("link", { name: "Mentions légales" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mentions légales" })).toBeVisible();
  });

  test("lait maternel : ajouter, utiliser une partie, congeler, jeter", async ({ page }) => {
    await signUp(page, "Inès");
    await page.goto("/stocks/lait");
    await expect(page.getByText("Aucun lait en stock.")).toBeVisible();

    await page.getByRole("button", { name: "Ajouter du lait tiré" }).click();
    await dialog(page).getByLabel("Quantité (ml)").fill("1200");
    await dialog(page).getByRole("button", { name: "Ajouter au stock" }).click();
    await expect(dialog(page).getByText("1 000 ml au plus.")).toBeVisible();
    await dialog(page).getByLabel("Quantité (ml)").fill("120");
    await dialog(page).getByRole("button", { name: "Ajouter au stock" }).click();
    await expect(page.getByText("Lait ajouté au stock.")).toBeVisible();

    const list = page.getByRole("list", { name: "Contenants" });
    const card = list.getByRole("article");
    await expect(card).toHaveCount(1);
    await expect(card.getByText("Bon", { exact: true })).toBeVisible();
    await expect(card.getByText(/^À consommer avant /)).toBeVisible();

    await card.getByRole("button", { name: /^Utiliser/ }).click();
    await dialog(page).getByLabel("Quantité utilisée (ml)").fill("200");
    await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog(page).getByText("C'est plus que le lait restant dans ce contenant.").first()).toBeVisible();
    await dialog(page).getByLabel("Quantité utilisée (ml)").fill("50");
    await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("50 ml utilisés.")).toBeVisible();
    await expect(card.getByText("sur 120 ml")).toBeVisible();

    await card.getByRole("button", { name: /^Congeler/ }).click();
    await expect(page.getByText("Déplacé au congélateur.")).toBeVisible();
    const totals = page.getByRole("region", { name: "Total en stock" });
    await expect(totals.getByText("70 ml")).toBeVisible();
    await expect(card.getByText(/Congélateur/)).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await card.getByRole("button", { name: /^Jeter/ }).click();
    await expect(page.getByText("Contenant jeté.")).toBeVisible();
    await expect(page.getByText("Aucun lait en stock.")).toBeVisible();
  });

  test("photo du bébé : faux fichier refusé, envoi, affichage privé, retrait", async ({ page, browser }) => {
    await signUp(page, "Yanis");
    await addBaby(page, "Noé");
    await page.goto("/bebe");
    const card = page.locator("form").filter({ has: page.getByLabel("Ajouter une photo") });
    await card.getByLabel("Ajouter une photo").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("pas une image") });
    await card.getByRole("button", { name: "Envoyer la photo" }).click();
    await expect(page.getByText("Format non accepté : JPG, PNG, WEBP uniquement.")).toBeVisible();

    await page.getByLabel("Ajouter une photo").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Envoyer la photo" }).click();
    await expect(page.getByText("Photo enregistrée.")).toBeVisible();
    const img = page.getByRole("img", { name: "Photo de Noé" });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);

    const src = (await img.getAttribute("src"))!;
    const photo = await page.request.get(src);
    expect(photo.status()).toBe(200);
    expect(photo.headers()["content-type"]).toContain("image/png");

    // Un autre foyer n'y a pas accès
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signUp(otherPage, "Intrus");
    expect((await otherPage.request.get(src, { maxRedirects: 0 })).status()).toBe(404);
    await other.close();

    await page.goto("/tableau-de-bord");
    await expect(page.getByRole("img", { name: "Photo de Noé" })).toBeVisible();
    await page.goto("/bebe");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Retirer la photo" }).click();
    await expect(page.getByText("Photo retirée.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Photo de Noé" })).toHaveCount(0);
  });

  test("export JSON : données du foyer seulement, sans secret, limité en fréquence", async ({ page }) => {
    const { email } = await signUp(page, "Maëlle");
    await addBaby(page, "Rose");
    await page.goto("/parametres");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Télécharger mes données (JSON)" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^baby360-export-\d{4}-\d{2}-\d{2}\.json$/);
    const json = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8")));
    expect(json.format).toBe("baby360-export");
    expect(json.account.email).toBe(email);
    expect(json.data.households).toHaveLength(1);
    expect(json.data.babies.map((b: { first_name: string }) => b.first_name)).toEqual(["Rose"]);
    expect(JSON.stringify(json)).not.toContain("token_hash");

    // 5 exports par heure : le 6e est refusé
    for (let i = 0; i < 4; i++) expect((await page.request.get("/parametres/export")).status()).toBe(200);
    const limited = await page.request.get("/parametres/export");
    expect(limited.status()).toBe(429);
    expect(await limited.text()).toContain("Trop de demandes");
  });

  test("suppression du compte : confirmation exigée, fichiers et compte effacés", async ({ page }) => {
    const { email, password } = await signUp(page, "Hugo");
    await addBaby(page, "Léon");
    await page.goto("/bebe");
    await page.getByLabel("Ajouter une photo").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Envoyer la photo" }).click();
    await expect(page.getByText("Photo enregistrée.")).toBeVisible();
    const src = (await page.getByRole("img", { name: "Photo de Léon" }).getAttribute("src"))!;
    const signed = (await page.request.get(src, { maxRedirects: 0 })).headers()["location"];
    expect(signed).toBeTruthy();

    await page.goto("/parametres");
    await expect(page.getByText(/toutes ses données .* seront effacés définitivement/)).toBeVisible();
    await page.getByLabel("Pour confirmer, tapez SUPPRIMER").fill("oui");
    await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
    await expect(page.getByText("Tapez SUPPRIMER pour confirmer.")).toBeVisible();
    await page.getByLabel("Pour confirmer, tapez SUPPRIMER").fill("supprimer");
    await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
    await expect(page).toHaveURL(/\/connexion\?compte=supprime/);
    await expect(page.getByText("Votre compte a été supprimé.")).toBeVisible();

    // Le fichier n'existe plus, même avec un lien signé encore valide
    expect((await page.request.get(signed)).status()).not.toBe(200);
    // Le compte n'existe plus
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /incorrect|invalide/i })).toBeVisible();
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("compte démo : stock de lait fictif", async ({ page }) => {
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    await page.goto("/stocks/lait");
    await expect(page.getByRole("list", { name: "Contenants" }).getByRole("article").first()).toBeVisible();
  });
});
