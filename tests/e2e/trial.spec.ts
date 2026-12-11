import { expect, test } from "@playwright/test";
import { addBaby, signIn } from "./helpers";

test.describe("essai sans compte (connexion anonyme)", () => {
  test("essayer sans compte, limites, puis créer son compte en gardant ses saisies", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByRole("button", { name: "Essayer sans compte" }).click();
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    const banner = page.getByRole("note").filter({ hasText: "Essai sans compte." });
    await expect(banner).toBeVisible();
    await addBaby(page, "Noé");

    // Limites de l'essai : pas d'invitation, pas de fichier
    await page.goto("/famille");
    await expect(page.getByText("Créez votre compte pour inviter un proche")).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail de la personne")).toHaveCount(0);
    await page.goto("/sante/ordonnances");
    await expect(page.getByText("Créez votre compte pour ajouter des documents et des photos")).toBeVisible();
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Couche" }).click();
    await expect(page.getByRole("dialog").getByText("Créez votre compte pour ajouter des documents et des photos")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Prendre une photo" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Création du compte depuis le bandeau
    await banner.getByRole("link", { name: "Créer mon compte" }).click();
    await expect(page).toHaveURL(/\/parametres/);
    const email = `essai-${Date.now()}-${process.pid}@exemple.test`;
    const password = "bebe2026-essai";
    const form = page.locator("#creer-mon-compte");
    await form.getByLabel("Votre prénom").fill("Sam");
    await form.getByLabel("Adresse e-mail").fill(email);
    await form.getByLabel("Mot de passe", { exact: true }).fill(password);
    await form.getByRole("button", { name: "Créer mon compte et garder mes saisies" }).click();
    await expect(page.getByText("Votre compte est créé : toutes les saisies de l'essai sont gardées.")).toBeVisible();
    await expect(banner).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Noé" })).toBeVisible();

    // Reconnexion avec le nouveau compte : le bébé de l'essai est là
    await page.context().clearCookies();
    await signIn(page, email, password);
    await expect(page.getByRole("heading", { level: 1, name: "Noé" })).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: "Essai sans compte." })).toHaveCount(0);
  });
});
