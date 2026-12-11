import { expect, type Page } from "@playwright/test";

let counter = 0;

/** Crée un compte fictif (domaine exemple.test) et arrive sur le tableau de bord. */
export async function signUp(page: Page, name = "Parent test") {
  const email = `e2e-${Date.now()}-${process.pid}-${counter++}@exemple.test`;
  const password = "bebe2026-test";
  await page.goto("/inscription");
  await page.getByLabel("Votre prénom").fill(name);
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/tableau-de-bord/);
  return { email, password };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/tableau-de-bord/);
}

/** Ajoute un bébé depuis l'écran d'accueil vide. */
export async function addBaby(page: Page, firstName = "Lina") {
  await page.getByRole("link", { name: "Ajouter mon bébé" }).click();
  await page.getByLabel("Prénom", { exact: true }).fill(firstName);
  const birth = new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Date de naissance").fill(birth);
  await page.getByLabel("Poids de naissance (kg)").fill("3,2");
  await page.getByRole("button", { name: "Ajouter ce bébé" }).click();
  await expect(page.getByText("Profil bébé créé : le suivi peut commencer.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: firstName })).toBeVisible();
}

export const dialog = (page: Page) => page.getByRole("dialog");
