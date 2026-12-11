import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

/**
 * Annuaire de soins. Suppose les données publiques importées dans la pile locale
 * (npm run data:soins) ; sinon le test vérifie seulement le message d'absence.
 */
test.describe("santé : trouver un pédiatre, une PMI ou des urgences", () => {
  test("recherche par ville, rayon, type et position", async ({ page, context }) => {
    await signUp(page); // compte neuf : les favoris des deux formats d'écran ne se mélangent pas
    await page.goto("/sante");
    await page.getByRole("navigation", { name: "Santé" }).getByRole("link", { name: "Trouver un soin" }).click();
    await expect(page).toHaveURL(/\/sante\/trouver$/);
    await expect(page.getByRole("complementary", { name: "Numéros d'urgence" }).getByRole("link", { name: "15", exact: true })).toHaveAttribute("href", "tel:15");

    if (await page.getByText("L'annuaire n'est pas encore chargé").isVisible()) {
      test.info().annotations.push({ type: "info", description: "Annuaire non importé : recherche non testée." });
      return;
    }

    // Ville + rayon 5 km via le formulaire
    await page.getByLabel("Ville ou code postal").fill("Grenoble");
    await page.getByRole("combobox", { name: "Rayon" }).selectOption("5");
    await page.getByRole("button", { name: "Rechercher" }).click();
    await expect(page).toHaveURL(/q=Grenoble/);
    await expect(page.getByRole("status")).toHaveText(/résultats? à moins de 5 km/);
    await expect(page.getByText(/Autour de Grenoble/)).toBeVisible();

    // Filtre « Urgences pédiatriques », puis rayon 30 km : le CHU apparaît, distances croissantes
    await page.getByRole("navigation", { name: "Type" }).getByRole("link", { name: "Urgences pédiatriques" }).click();
    await expect(page).toHaveURL(/filtre=urgences-pediatriques/);
    await expect(page.getByText(/urgences pédiatriques · du plus proche/)).toBeVisible();
    await page.getByRole("navigation", { name: "Rayon" }).getByRole("link", { name: "30 km" }).click();
    await expect(page).toHaveURL(/filtre=urgences-pediatriques.*rayon=30|rayon=30.*filtre=urgences-pediatriques/);
    const results = page.getByRole("list", { name: "Lieux de soins" }).getByRole("listitem");
    await expect(results.first()).toContainText("Urgences pédiatriques");
    await expect(results.filter({ hasText: /GRENOBLE/i }).first()).toBeVisible();
    const distances = (await results.locator("span.whitespace-nowrap").allInnerTexts()).map((t) =>
      t.includes("moins") ? 0 : Number(t.replace(/[^\d,]/g, "").replace(",", ".")),
    );
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(Math.max(...distances)).toBeLessThanOrEqual(30);

    // Favori : le cœur se remplit, le lieu apparaît dans « Favoris du foyer », puis on le retire
    const chu = results.filter({ hasText: /GRENOBLE/i }).first();
    const chuName = (await chu.getByRole("heading").innerText()).trim();
    await chu.getByRole("button", { name: `Ajouter aux favoris : ${chuName}` }).click();
    await expect(chu.getByRole("button", { name: `Retirer des favoris : ${chuName}` })).toHaveAttribute("aria-pressed", "true");
    const show = page.getByRole("navigation", { name: "Afficher" });
    await expect(show.getByRole("link", { name: /Favoris du foyer/ })).toContainText("1");
    await show.getByRole("link", { name: /Favoris du foyer/ }).click();
    await expect(page).toHaveURL(/favoris=1/);
    const favs = page.getByRole("list", { name: "Lieux favoris" }).getByRole("listitem");
    await expect(favs).toHaveCount(1);
    await expect(favs.first()).toContainText(chuName);
    await expect(favs.first()).toContainText(/à \d/);
    await expect(favs.first()).toContainText("Ajouté aux favoris par Parent test");
    await expect(page.getByText("Partagés avec votre foyer")).toBeVisible();
    await favs.first().getByRole("button", { name: `Retirer des favoris : ${chuName}` }).click();
    // L'action rafraîchit la page : la carte disparaît d'elle-même, et rien ne revient après rechargement.
    await expect(page.getByText("Aucun favori pour le moment")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Aucun favori pour le moment")).toBeVisible();

    // Code postal d'arrondissement
    await page.goto("/sante/trouver?q=75015&filtre=pediatre&rayon=5");
    await expect(page.getByText(/Autour de Paris 15e Arrondissement/)).toBeVisible();
    await expect(results.first()).toContainText("Pédiatre");

    // Commune inconnue
    await page.goto("/sante/trouver?q=Zzyzxville");
    await expect(page.getByRole("status")).toContainText("Aucune commune française ne correspond");

    // Liste de villes : saisie, flèche bas, Entrée (le filtre est conservé), puis choix à la souris
    await page.goto("/sante/trouver?filtre=pmi");
    const city = page.getByRole("combobox", { name: "Ville ou code postal" });
    const options = page.getByRole("listbox", { name: "Communes proposées" }).getByRole("option");
    await city.fill("Grenob");
    await expect(options.first()).toContainText("Grenoble");
    await expect(city).toHaveAttribute("aria-expanded", "true");
    await city.press("ArrowDown");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await city.press("Enter");
    await expect(page).toHaveURL(/commune=38185/);
    await expect(page).toHaveURL(/filtre=pmi/);
    await expect(page.getByText(/Autour de Grenoble/)).toBeVisible();
    await city.fill("75015");
    await options.filter({ hasText: "Paris 15e" }).click();
    await expect(page).toHaveURL(/commune=75115/);
    await expect(page.getByText(/Autour de Paris 15e Arrondissement/)).toBeVisible();
    await city.fill("Lyo");
    await expect(options.first()).toBeVisible();
    await city.press("Escape");
    await expect(city).toHaveAttribute("aria-expanded", "false");

    // « Autour de moi » : position simulée (Nantes), arrondie à 0,01°
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 47.218371, longitude: -1.553621 });
    await page.goto("/sante/trouver?filtre=pmi&rayon=10");
    await page.getByRole("button", { name: "Autour de moi" }).click();
    await expect(page).toHaveURL(/lat=47\.22&lon=-1\.55/);
    await expect(page.getByText(/Autour de votre position/)).toBeVisible();
    await expect(results.first()).toContainText("Centre de PMI");
  });
});
