import { expect, test } from "@playwright/test";

test.describe("accès non connecté", () => {
  test("une page privée renvoie vers la connexion en gardant la destination", async ({ page }) => {
    await page.goto("/parametres");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fparametres$/);
    await expect(page.getByRole("heading", { name: "Bon retour parmi nous" })).toBeVisible();
  });

  test("l'espace administrateur n'est pas accessible", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("une destination externe est ignorée", async ({ page }) => {
    await page.goto("/connexion?next=//exemple.com");
    await expect(page.locator('input[name="next"]')).toHaveValue("/tableau-de-bord");
  });
});

test.describe("formulaires", () => {
  test("la connexion valide les champs avant tout envoi", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill("pas-une-adresse");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
    await expect(page.getByText("Mot de passe requis.")).toBeVisible();
    await expect(page.getByLabel("Adresse e-mail")).toHaveValue("pas-une-adresse");
  });

  test("l'inscription exige un mot de passe solide et l'accord « données fictives »", async ({ page }) => {
    await page.goto("/inscription");
    await page.getByLabel("Votre prénom").fill("Camille");
    await page.getByLabel("Adresse e-mail").fill("camille@exemple.test");
    await page.getByLabel("Mot de passe").fill("court");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("8 caractères minimum.")).toBeVisible();
    await expect(page.getByText(/n'utiliserez que des données fictives/)).toBeVisible();
  });

  test("les liens entre pages d'authentification fonctionnent", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
    await expect(page.getByRole("heading", { name: "Mot de passe oublié" })).toBeVisible();
    await page.getByRole("link", { name: "Retour à la connexion" }).click();
    await page.getByRole("link", { name: "Créer un compte" }).click();
    await expect(page.getByRole("heading", { name: "Créer votre compte" })).toBeVisible();
  });

  test("la page est en français et ne déborde pas horizontalement", async ({ page }) => {
    await page.goto("/connexion");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
});
