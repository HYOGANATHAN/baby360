import { expect, type Page, test } from "@playwright/test";
import { addBaby, signIn, signUp } from "./helpers";

/** Prix par couche affichés dans l'ordre de la liste (« 0,248 € » → 0.248). */
async function unitPrices(page: Page) {
  const texts = await page.getByRole("list", { name: "Produits" }).locator("article .text-2xl").allInnerTexts();
  return texts.map((t) => Number(t.replace(/[^\d,]/g, "").replace(",", ".")));
}

test.describe("achats : comparateur et promotions (catalogue fictif)", () => {
  test("comparateur de couches : taille, tri, moins cher, favoris", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Sacha");
    await page.goto("/comparateur");
    await expect(page.getByRole("heading", { level: 1, name: "Comparateur de couches" })).toBeVisible();
    await expect(page.getByText("fictifs de démonstration")).toBeVisible();
    // Bébé de 3,2 kg : au moins une taille conseillée, signalée sur les filtres
    await expect(page.getByText(/Pour Sacha \(3,2 kg\), taille/)).toBeVisible();

    await page.getByRole("navigation", { name: "Taille" }).getByRole("link", { name: "T3", exact: true }).click();
    await expect(page).toHaveURL(/taille=T3/);
    await expect(page.getByRole("heading", { name: /^3 produits en T3/ })).toBeVisible();
    const prices = await unitPrices(page);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    await expect(page.getByRole("list", { name: "Produits" }).getByRole("listitem").first().getByText("Le moins cher par couche")).toBeVisible();

    await page.getByRole("link", { name: "Prix livré par couche" }).click();
    await expect(page).toHaveURL(/tri=livre/);
    await expect(page.getByText(", livraison comprise").first()).toBeVisible();

    const first = page.getByRole("list", { name: "Produits" }).getByRole("listitem").first();
    await first.getByRole("button", { name: /^Ajouter aux favoris/ }).click();
    await expect(first.getByRole("button", { name: /^Retirer des favoris/ })).toBeVisible();
    await page.getByRole("link", { name: "Mes favoris" }).click();
    await expect(page.getByRole("heading", { name: /^1 produit en T3/ })).toBeVisible();

    await first.getByText(/^Comparer les \d offres$/).click();
    await expect(first.getByRole("table")).toBeVisible();
  });

  test("équipements : sécurité avant le prix", async ({ page }) => {
    await signUp(page);
    await page.goto("/comparateur/equipements?categorie=sieges-auto");
    await expect(page.getByText("Équipement de sécurité : classé par ordre alphabétique, pas par prix.")).toBeVisible();
    const table = page.getByRole("table", { name: "Comparaison : Sièges auto" });
    await expect(table.getByRole("rowheader", { name: "Norme" })).toBeVisible();
    await expect(table.getByText("R129 (i-Size)").first()).toBeVisible();
    await expect(table.getByRole("columnheader")).toHaveCount(4);
  });

  test("promotions : en cours seulement, filtres, tri, favoris", async ({ page }) => {
    await signUp(page);
    await page.goto("/promotions");
    const list = page.getByRole("list", { name: "Promotions" });
    await expect(list.getByRole("heading", { name: "Couches Coton Lune : le 2e paquet à −40 %" })).toBeVisible();
    await expect(list.getByText("Se termine demain")).toBeVisible();
    await expect(page.getByText("Promotion terminée (exemple)")).toHaveCount(0);
    await expect(page.getByText("Promotion à venir (exemple)")).toHaveCount(0);

    await page.getByRole("navigation", { name: "Catégorie" }).getByRole("link", { name: "Couches" }).click();
    await expect(list.getByRole("heading", { name: /Lingettes/ })).toHaveCount(0);
    await expect(list.getByRole("heading", { name: /Couches Coton Lune/ })).toBeVisible();

    await page.goto("/promotions?tri=reduction");
    const pcts = await list.locator("article").getByText(/^−\d+ %$/).allInnerTexts();
    const values = pcts.map((t) => Number(t.replace(/\D/g, "")));
    expect(values).toEqual([...values].sort((a, b) => b - a));

    const card = list.getByRole("article", { name: "Lingettes à l'eau, lot de 12" });
    await card.getByRole("button", { name: /^Ajouter aux favoris/ }).click();
    await expect(card.getByRole("button", { name: /^Retirer des favoris/ })).toBeVisible();
    await page.getByRole("link", { name: "Mes favoris" }).click();
    await expect(list.getByRole("article")).toHaveCount(1);
  });

  test("administration interdite à un parent", async ({ page }) => {
    await signUp(page);
    // Rendu en flux : le code HTTP est déjà parti (200) ; le contenu est la page 404.
    await page.goto("/admin/produits");
    await expect(page.getByRole("heading", { level: 1, name: "Page introuvable" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Administration" })).toHaveCount(0);
  });

  test("administrateur : marque, produit, offre et promotion", async ({ page }) => {
    const tag = `${Date.now()}${test.info().project.name === "mobile" ? "m" : "o"}`;
    await signIn(page, "admin@exemple.test", "Admin-demo-2026");

    await page.goto("/admin/marques");
    await page.getByLabel("Nouvelle marque").fill(`Marque E2E ${tag}`);
    await page.getByRole("button", { name: "Ajouter la marque" }).click();
    await expect(page.getByText("Marque ajoutée.")).toBeVisible();
    await page.getByLabel("Nouvelle marque").fill(`Marque E2E ${tag}`);
    await page.getByRole("button", { name: "Ajouter la marque" }).click();
    await expect(page.getByText(/Cette marque existe déjà/)).toBeVisible();

    // Couches sans taille : refusé avec un message par champ
    await page.goto("/admin/produits/nouveau");
    await page.getByLabel("Catégorie").selectOption({ label: "Couches" });
    await page.getByLabel("Marque").selectOption({ label: `Marque E2E ${tag}` });
    await page.getByLabel("Nom du produit").fill(`Couches test ${tag}`);
    await page.getByRole("button", { name: "Créer le produit" }).click();
    await expect(page.getByText("Taille requise pour des couches.")).toBeVisible();
    await page.getByLabel("Taille", { exact: true }).selectOption("T6");
    await page.getByLabel("Unités / paquet").fill("36");
    await page.getByLabel("Poids min. (kg)").fill("15,5");
    await page.getByRole("button", { name: "Créer le produit" }).click();
    await expect(page.getByText("Produit créé. Ajoutez maintenant ses offres.")).toBeVisible();

    const offer = page.getByRole("form", { name: "Nouvelle offre" });
    await offer.getByLabel("Enseigne").selectOption({ label: "Hyper Prairie" });
    await offer.getByLabel("Prix (€)").fill("14,40");
    await offer.getByLabel("Prix promo (€)").fill("15");
    await offer.getByRole("button", { name: "Ajouter l'offre" }).click();
    await expect(offer.getByText("Le prix promotionnel doit être inférieur au prix normal.")).toBeVisible();
    await offer.getByLabel("Prix promo (€)").fill("");
    await offer.getByLabel("Livraison (€)").fill("0");
    await offer.getByRole("button", { name: "Ajouter l'offre" }).click();
    await expect(page.getByText("Offre ajoutée.")).toBeVisible();

    await page.goto("/comparateur?taille=T6");
    const card = page.getByRole("article", { name: new RegExp(`Couches test ${tag}`) });
    await expect(card.getByText("0,40 €", { exact: true })).toBeVisible();

    await page.goto("/admin/promotions/nouveau");
    await page.getByLabel("Titre").fill(`Promo E2E ${tag}`);
    await page.getByLabel("Enseigne").selectOption({ label: "Boutique Lilas" });
    await page.getByLabel("Catégorie").selectOption({ label: "Jouets" });
    await page.getByLabel("Prix d'origine (€)").fill("10");
    await page.getByLabel("Prix promotionnel (€)").fill("7,5");
    await page.getByLabel("Fin (incluse)").fill("2020-01-01");
    await page.getByRole("button", { name: "Créer la promotion" }).click();
    await expect(page.getByText("La fin doit suivre le début.")).toBeVisible();
    const end = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Fin (incluse)").fill(end);
    await page.getByRole("button", { name: "Créer la promotion" }).click();
    await expect(page.getByText("Promotion créée.")).toBeVisible();

    await page.goto("/promotions?categorie=toys");
    await expect(page.getByRole("article", { name: `Promo E2E ${tag}` }).getByText("−25 %")).toBeVisible();
  });
});
