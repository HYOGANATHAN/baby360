import { expect, test } from "@playwright/test";
import { addBaby, signIn, signUp } from "./helpers";

test.describe("achats : comparateur et promotions (catalogue fictif)", () => {
  test("comparateur : produits, marque préférée du foyer, taille, liste de courses", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Sacha");
    await page.goto("/comparateur");
    await expect(page.getByRole("heading", { level: 1, name: "Comparateur" })).toBeVisible();
    // Plus d'onglets ni de filtre par âge
    await expect(page.getByRole("link", { name: "Équipements" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Âge" })).toHaveCount(0);
    const products = page.getByRole("navigation", { name: "Produits" });
    await expect(products.getByRole("button", { name: "Couches" })).toHaveAttribute("aria-pressed", "true");
    // Sans clé AZ Labs (AZLABS_API_KEY) : pas de prix en supermarché, les comparateurs publics restent
    await expect(page.getByText("Les prix en supermarché ne sont pas activés sur ce site.")).toBeVisible();

    // Taille : conseillée d'après le poids du bébé (pesée de plus de 30 jours : poids moyen à son âge)
    await expect(page.getByText(/^Taille \d conseillée pour Sacha, d'après le poids moyen à son âge/)).toBeVisible();
    const sizes = page.getByRole("group", { name: "Taille" });
    await expect(sizes.getByRole("button", { pressed: true })).toContainText("conseillée");
    await sizes.getByRole("button", { name: /^T3/ }).click();
    await expect(sizes.getByRole("button", { name: /^T3/ })).toHaveAttribute("aria-pressed", "true");

    // Marques préférées : plusieurs (3 au plus), enregistrées pour le foyer
    const brands = page.getByRole("group", { name: /^Marques préférées/ });
    await expect(brands.getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    await brands.getByRole("button", { name: "Pampers" }).click();
    await expect(page.getByRole("link", { name: /^Comparer sur idealo : couches bébé pampers taille 3/ })).toHaveAttribute(
      "href",
      "https://www.idealo.fr/prechcat.html?q=couches%20b%C3%A9b%C3%A9%20pampers%20taille%203",
    );
    await brands.getByRole("button", { name: "Huggies" }).click();
    await brands.getByRole("button", { name: "Lotus Baby" }).click();
    for (const name of ["Pampers", "Huggies", "Lotus Baby"]) await expect(brands.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await expect(brands.getByRole("button", { name: "Biolane" })).toBeDisabled();
    await expect(page.getByText("3 marques choisies : retirez-en une pour en ajouter une autre.")).toBeVisible();
    // Plusieurs marques : les comparateurs publics cherchent sans marque
    await expect(page.getByRole("link", { name: /^Comparer sur idealo : couches bébé taille 3/ })).toBeVisible();
    await brands.getByRole("button", { name: "Huggies" }).click();
    await expect(brands.getByRole("button", { name: "Huggies" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Enregistrées pour toute la famille.")).toBeVisible();
    await page.getByRole("button", { name: "Liste de courses" }).click();
    await expect(page.getByText("« Couches Pampers ou Lotus Baby T3 » ajouté à la liste de courses.")).toBeVisible();

    // Lait infantile : ses propres marques, formule conseillée selon l'âge
    await products.getByRole("button", { name: "Lait infantile" }).click();
    await expect(page).toHaveURL(/produit=lait/);
    await expect(brands.getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "Formule" }).getByRole("button", { name: /^1er âge/ })).toContainText("conseillée");
    await brands.getByRole("button", { name: "Guigoz" }).click();
    await expect(page.getByText("Enregistrées pour toute la famille.")).toBeVisible();

    // Les préférences restent après rechargement
    await page.reload();
    await expect(products.getByRole("button", { name: "Lait infantile" })).toHaveAttribute("aria-pressed", "true");
    await expect(brands.getByRole("button", { name: "Guigoz" })).toHaveAttribute("aria-pressed", "true");
    await products.getByRole("button", { name: "Couches" }).click();
    await expect(brands.getByRole("button", { name: "Pampers" })).toHaveAttribute("aria-pressed", "true");
    await expect(brands.getByRole("button", { name: "Lotus Baby" })).toHaveAttribute("aria-pressed", "true");
    await brands.getByRole("button", { name: "Toutes" }).click();
    await expect(brands.getByRole("button", { name: "Pampers" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Enregistrées pour toute la famille.")).toBeVisible();
    await page.reload();
    await expect(brands.getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");

    await page.goto("/stocks/courses");
    await expect(page.getByText("Couches Pampers ou Lotus Baby T3")).toBeVisible();
  });

  test("anciens onglets du comparateur : redirigés", async ({ page }) => {
    await signUp(page);
    for (const old of ["/comparateur/equipements?categorie=sieges-auto", "/comparateur/essentiels"]) {
      await page.goto(old);
      await expect(page).toHaveURL(/\/comparateur$/);
      await expect(page.getByRole("heading", { level: 1, name: "Comparateur" })).toBeVisible();
    }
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
