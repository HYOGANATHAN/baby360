import { expect, type Page, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

const stockCard = (page: Page, name: string) => page.getByRole("list", { name: "Stocks" }).getByRole("article", { name });

test.describe("stocks, liste de courses et budget (pile Supabase locale)", () => {
  test("un change de couche déduit le stock ; achat, recomptage, alerte et liste de courses", async ({ page }) => {
    await signUp(page, "Camille");
    await addBaby(page, "Nino");

    await page.goto("/stocks");
    await expect(page.getByRole("heading", { name: "Aucun stock suivi" })).toBeVisible();
    await page.getByRole("button", { name: "Nouveau stock" }).first().click();
    await dialog(page).getByLabel("Nom").fill("Couches maison");
    await dialog(page).getByLabel("Taille (couches)").selectOption("T2");
    await dialog(page).getByLabel("Quantité actuelle").fill("3");
    await dialog(page).getByLabel("Déduire une couche à chaque change enregistré").check();
    await dialog(page).getByRole("button", { name: "Créer le stock" }).click();
    await expect(page.getByText("Stock créé.")).toBeVisible();
    const card = stockCard(page, "Couches maison");
    await expect(card.getByText("3 couches")).toBeVisible();
    await expect(card.getByText("Estimation indisponible", { exact: true })).toBeVisible();
    await expect(card.getByText("Déduit à chaque change")).toBeVisible();

    // Un change enregistré dans le suivi retire une couche
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Couche" }).click();
    await dialog(page).getByText("Mouillée").click();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Couche enregistrée.")).toBeVisible();
    await page.goto("/stocks");
    await expect(card.getByText("2 couches")).toBeVisible();
    await expect(card.getByText("Stock bas")).toBeVisible();
    await expect(page.getByRole("table", { name: "Derniers mouvements de stock" }).getByText("Change de couche")).toBeVisible();

    // Alerte visible sur le tableau de bord, ajout à la liste de courses (une seule fois)
    await page.goto("/tableau-de-bord");
    await expect(page.getByRole("heading", { name: "Stocks à surveiller" })).toBeVisible();
    await page.getByRole("button", { name: "Ajouter à la liste de courses : Couches maison" }).click();
    await expect(page.getByText("Ajouté à la liste de courses.")).toBeVisible();
    await page.getByRole("button", { name: "Ajouter à la liste de courses : Couches maison" }).click();
    await expect(page.getByText("Déjà sur la liste de courses.")).toBeVisible();

    // Achat avec montant : stock et budget
    await page.goto("/stocks");
    await card.getByRole("button", { name: "Ajouter un achat : Couches maison" }).click();
    await dialog(page).getByLabel(/Quantité achetée/).fill("40");
    await dialog(page).getByLabel("Montant payé (€)").fill("12,90");
    await dialog(page).getByLabel("Enseigne").fill("Magasin test");
    await dialog(page).getByRole("button", { name: "Ajouter l'achat" }).click();
    await expect(page.getByText("Achat ajouté au stock et au budget.")).toBeVisible();
    await expect(card.getByText("42 couches")).toBeVisible();

    // Recomptage : l'écart devient un ajustement
    await card.getByRole("button", { name: "Recompter : Couches maison" }).click();
    await dialog(page).getByLabel(/Quantité comptée/).fill("38");
    await dialog(page).getByRole("button", { name: "Corriger le stock" }).click();
    await expect(page.getByText("Stock corrigé (−4).").or(page.getByText("Stock corrigé (-4)."))).toBeVisible();
    await expect(card.getByText("38 couches")).toBeVisible();

    await page.goto("/budget");
    await expect(page.getByText("Couches maison (40 couches)")).toBeVisible();
    await expect(page.getByRole("list", { name: /^Dépenses de/ }).getByText("12,90 €")).toBeVisible();

    // Liste de courses : cocher, puis vider les articles achetés (confirmation)
    await page.goto("/stocks/courses");
    const toBuy = page.getByRole("list", { name: "À acheter" });
    await expect(toBuy.getByText("Couches maison (T2)")).toBeVisible();
    await page.getByLabel("Article").fill("Coton");
    await page.getByLabel("Quantité").fill("1 paquet");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(toBuy.getByText("Coton")).toBeVisible();
    await toBuy.getByRole("checkbox", { name: /Coton/ }).click();
    const bought = page.getByRole("list", { name: "Achetés" });
    await expect(bought.getByText("Coton")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Vider les articles achetés" }).click();
    await expect(page.getByText("1 article retiré.")).toBeVisible();
    await expect(bought).toBeHidden();
    await expect(toBuy.getByRole("listitem")).toHaveCount(1);
  });

  test("budget : définir le budget, ajouter, modifier et supprimer une dépense", async ({ page }) => {
    await signUp(page, "Noa");
    await page.goto("/budget");
    await expect(page.getByText("Aucun budget défini pour ce mois.")).toBeVisible();
    await page.getByLabel(/^Budget de/).fill("100");
    await page.getByRole("button", { name: "Définir" }).click();
    await expect(page.getByText("Budget du mois enregistré.")).toBeVisible();

    await page.getByRole("button", { name: "Nouvelle dépense" }).click();
    await dialog(page).getByLabel("Description").fill("Poussette d'occasion");
    await dialog(page).getByLabel("Montant (€)").fill("85");
    await dialog(page).getByLabel("Catégorie").selectOption("equipment");
    await dialog(page).getByLabel("Économie réalisée (€)").fill("40");
    await dialog(page).getByRole("button", { name: "Ajouter la dépense" }).click();
    await expect(page.getByText("Dépense ajoutée.")).toBeVisible();
    const summary = page.getByRole("region", { name: /^Résumé de/ });
    await expect(summary.getByText("85,00 €")).toBeVisible();
    await expect(summary.getByText("15,00 €")).toBeVisible();
    await expect(summary.getByText("40,00 €")).toBeVisible();
    await expect(page.getByText("Attention : plus de 80 % du budget est dépensé. 85 % dépensé.")).toBeVisible();

    // Montant invalide refusé, saisie conservée
    await page.getByRole("button", { name: "Modifier : Poussette d'occasion" }).click();
    await dialog(page).getByLabel("Montant (€)").fill("0");
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(dialog(page).getByText("Montant : entre 0,01 et 99 999 €.")).toBeVisible();
    await expect(dialog(page).getByLabel("Catégorie")).toHaveValue("equipment");
    await dialog(page).getByLabel("Montant (€)").fill("120");
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(page.getByText("Dépense modifiée.")).toBeVisible();
    await expect(page.getByText("Budget dépassé. 120 % dépensé.")).toBeVisible();
    await expect(summary.getByText("Dépassement")).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Supprimer : Poussette d'occasion" }).click();
    await expect(page.getByText("Dépense supprimée.")).toBeVisible();
    await expect(page.getByText(/^Aucune dépense en/)).toBeVisible();

    // Navigation entre les mois
    await page.getByRole("link", { name: /^Mois précédent/ }).click();
    await expect(page).toHaveURL(/mois=\d{4}-\d{2}/);
    await expect(page.getByRole("link", { name: /^Mois suivant/ })).toBeVisible();
  });

  test("compte démo : alertes de stock, liste partagée et budget fictifs", async ({ page }) => {
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    await expect(page.getByRole("heading", { name: "Stocks à surveiller" })).toBeVisible();
    await page.goto("/stocks");
    await expect(stockCard(page, "Couches Petit Nuage").getByText("À racheter bientôt")).toBeVisible();
    await expect(stockCard(page, "Lingettes à l'eau").getByText("Stock suffisant")).toBeVisible();
    await page.getByRole("link", { name: "Liste de courses" }).click();
    await expect(page.getByRole("list", { name: "À acheter" }).getByText("Sérum physiologique")).toBeVisible();
    await page.goto("/budget");
    await expect(page.getByRole("region", { name: /^Résumé de/ }).getByText("250,00 €")).toBeVisible();
  });
});
