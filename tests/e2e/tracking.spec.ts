import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

test.describe("suivi de bébé (pile Supabase locale)", () => {
  test("inscription, profil bébé, saisie, modification et suppression", async ({ page }) => {
    await signUp(page, "Alex");
    await expect(page.getByRole("heading", { name: "Commençons par votre bébé" })).toBeVisible();
    await addBaby(page, "Lina");

    // Biberon depuis la saisie rapide du tableau de bord
    await page.getByRole("button", { name: "Biberon" }).click();
    await dialog(page).getByRole("button", { name: "150 ml" }).click();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByText("150 ml · Lait infantile")).toBeVisible();
    // Compte à rebours du prochain repas (premier repas : repère pour l'âge)
    const kpis = page.getByRole("region", { name: "Aujourd'hui en chiffres" });
    await expect(kpis.getByText("Prochain repas")).toBeVisible();
    await expect(kpis.getByText(/^dans \d+ h( \d{2})?$/)).toBeVisible();
    await expect(kpis.getByText(/repère pour son âge/)).toBeVisible();
    await expect(kpis.getByText("Prochain change")).toHaveCount(0); // aucune couche encore

    // Couche depuis la page de suivi
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Couche" }).click();
    await dialog(page).getByText("Mixte").click();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Couche enregistrée.")).toBeVisible();
    const timeline = page.getByRole("list", { name: "Activités" });
    await expect(timeline.getByText("Mixte")).toBeVisible();

    // Modifier le biberon : 150 → 180 ml
    await timeline.getByRole("button", { name: /^Modifier : Biberon/ }).click();
    await dialog(page).getByLabel("Quantité (ml)").fill("180");
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(timeline.getByText("180 ml · Lait infantile")).toBeVisible();

    // Supprimer la couche (confirmation)
    page.once("dialog", (d) => d.accept());
    await timeline.getByRole("button", { name: /^Supprimer : Couche/ }).click();
    await expect(timeline.getByText("Mixte")).toBeHidden();
    await expect(timeline.getByRole("listitem")).toHaveCount(1);
  });

  test("les valeurs impossibles sont refusées avec un message clair", async ({ page }) => {
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Température" }).click();
    await dialog(page).getByLabel("Température (°C)").fill("45");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(dialog(page).getByText("Température : maximum 43.")).toBeVisible();
    await dialog(page).getByLabel("Température (°C)").fill("37,8");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByRole("list", { name: "Activités" }).getByText("37,8 °C")).toBeVisible();
  });

  test("chronomètre de sommeil partagé : démarrer puis arrêter", async ({ page }) => {
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Sommeil" }).click();
    await dialog(page).getByRole("button", { name: "Sieste" }).click();
    await expect(page.getByText("Chronomètre de sommeil lancé.")).toBeVisible();
    const banner = page.getByRole("region", { name: "Chronomètres en cours" });
    await expect(banner.getByText("Sieste en cours")).toBeVisible();
    // Un second chronomètre de sommeil est refusé
    await page.getByRole("button", { name: "Sommeil", exact: true }).click();
    await expect(dialog(page).getByText("Un chronomètre est déjà en cours")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Fermer" }).click();

    await banner.getByRole("button", { name: "Arrêter : Sieste" }).click();
    await expect(page.getByText("Sommeil enregistré.")).toBeVisible();
    await expect(banner).toBeHidden();
    await expect(page.getByRole("list", { name: "Activités" }).getByText(/^Sieste · /)).toBeVisible();
  });

  test("statistiques et mesure de croissance", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Noé");
    await page.goto("/statistiques");
    await expect(page.getByRole("heading", { name: "Statistiques de Noé" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Couches par jour" })).toBeVisible();
    await page.getByLabel("Poids (kg)").fill("4,35");
    await page.getByRole("button", { name: "Ajouter la mesure" }).click();
    await expect(page.getByText("Mesure enregistrée.")).toBeVisible();
    const growth = page.locator("section", { has: page.getByRole("heading", { name: "Croissance" }) });
    await growth.getByText("Voir les données en tableau").first().click();
    await expect(growth.getByRole("cell", { name: "4,35" })).toBeVisible();

    // Rapport de suivi en PDF (14 jours)
    const report = page.getByRole("form", { name: "Rapport de suivi en PDF" });
    await report.getByLabel("Rapport PDF").selectOption("14");
    const [download] = await Promise.all([page.waitForEvent("download"), report.getByRole("button", { name: "Télécharger" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^rapport-suivi-noe-\d{4}-\d{2}-\d{2}\.pdf$/);
    const pdf = (await readFile(await download.path())).toString("latin1");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("(Rapport de suivi de No\\351) Tj");
    expect(pdf).toContain("14 jours");
    expect(pdf).toContain("(4,35 kg) Tj");
    if (process.env.REPORT_E2E_SAMPLE) await download.saveAs(process.env.REPORT_E2E_SAMPLE);

    // Même rapport depuis la page Santé (7 jours par défaut)
    await page.goto("/sante");
    const healthReport = page.getByRole("form", { name: "Rapport de suivi en PDF" });
    await expect(healthReport.getByLabel("Rapport PDF")).toHaveValue("7");
    const [fromHealth] = await Promise.all([page.waitForEvent("download"), healthReport.getByRole("button", { name: "Télécharger" }).click()]);
    expect(fromHealth.suggestedFilename()).toMatch(/^rapport-suivi-noe-/);
    expect((await readFile(await fromHealth.path())).toString("latin1")).toContain("7 jours");
    await page.goto("/statistiques");
    await page.getByRole("link", { name: "30 jours" }).click();
    await expect(page.getByText("Repas / jour")).toBeVisible();
  });

  test("temps réel : un ajout apparaît sur l'autre écran sans recharger", async ({ browser, page }) => {
    const account = await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");

    const other = await browser.newContext({ locale: "fr-FR", timezoneId: "Europe/Paris" });
    const second = await other.newPage();
    await signIn(second, account.email, account.password);
    await second.getByRole("button", { name: "Biberon" }).click();
    await dialog(second).getByRole("button", { name: "90 ml" }).click();
    await dialog(second).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(second.getByText("Biberon enregistré.")).toBeVisible();

    await expect(page.getByRole("list", { name: "Activités" }).getByText("90 ml · Lait infantile")).toBeVisible({ timeout: 15_000 });
    await other.close();
  });

  test("compte de démonstration : données visibles, et invisibles pour un autre foyer", async ({ page, browser }) => {
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    await expect(page.getByRole("heading", { level: 1, name: "Lou" })).toBeVisible();
    await page.goto("/statistiques?periode=semaine");
    await expect(page.getByRole("heading", { name: "Poids (kg)" })).toBeVisible();

    const other = await browser.newContext();
    const stranger = await other.newPage();
    await signUp(stranger);
    await expect(stranger.getByRole("heading", { name: "Commençons par votre bébé" })).toBeVisible();
    await stranger.goto("/suivi");
    await expect(stranger.getByText("Lou")).toHaveCount(0);
    await other.close();
  });
});
