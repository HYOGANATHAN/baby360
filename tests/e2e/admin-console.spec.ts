import { expect, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

const ADMIN_EMAIL = "admin@exemple.test";
const ADMIN_PASSWORD = "Admin-demo-2026";
const NEW_PASSWORD = "Nouveau-mdp-2026";

test.describe("console d'administration (pile Supabase locale)", () => {
  test("réservée aux administrateurs", async ({ page }) => {
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    // Rendu en flux : le code HTTP est déjà parti (200) ; le contenu est la page 404.
    for (const url of ["/admin/utilisateurs", "/admin/donnees", "/admin/donnees/babies"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1, name: "Page introuvable" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Administration" })).toHaveCount(0);
    }
  });

  test("comptes : mot de passe, blocage, déblocage, suppression", async ({ browser }) => {
    test.slow();
    const user = await (await browser.newContext()).newPage();
    const { email } = await signUp(user, "Inès");
    const admin = await (await browser.newContext()).newPage();
    await signIn(admin, ADMIN_EMAIL, ADMIN_PASSWORD);

    // Son propre compte : ni blocage ni suppression proposés
    await admin.goto(`/admin/utilisateurs?q=${ADMIN_EMAIL}`);
    const self = admin.getByRole("listitem").filter({ hasText: ADMIN_EMAIL });
    await expect(self.getByText("(vous)")).toBeVisible();
    await expect(self.getByRole("button", { name: /^Bloquer/ })).toHaveCount(0);
    await expect(self.getByRole("button", { name: /^Supprimer/ })).toHaveCount(0);

    await admin.goto(`/admin/utilisateurs?q=${encodeURIComponent(email)}`);
    const card = admin.getByRole("listitem").filter({ hasText: email });
    await expect(card).toContainText("Inès");

    // Nouveau mot de passe : règle de solidité, puis connexion avec le nouveau
    await card.getByRole("button", { name: `Changer le mot de passe de ${email}` }).click();
    await dialog(admin).getByLabel("Nouveau mot de passe").fill("court");
    await dialog(admin).getByLabel("Confirmer le mot de passe").fill("court");
    await dialog(admin).getByRole("button", { name: "Enregistrer le mot de passe" }).click();
    await expect(dialog(admin).getByText("8 caractères minimum.")).toBeVisible();
    await dialog(admin).getByLabel("Nouveau mot de passe").fill(NEW_PASSWORD);
    await dialog(admin).getByLabel("Confirmer le mot de passe").fill(NEW_PASSWORD);
    await dialog(admin).getByRole("button", { name: "Enregistrer le mot de passe" }).click();
    await expect(admin.getByText("Mot de passe modifié.", { exact: false })).toBeVisible();
    await expect(dialog(admin)).toHaveCount(0);
    const again = await (await browser.newContext()).newPage();
    await signIn(again, email, NEW_PASSWORD);

    // Blocage : la session ouverte perd l'accès, la connexion est refusée
    await card.getByRole("button", { name: `Bloquer ${email}` }).click();
    await expect(card.getByText("Bloqué", { exact: true })).toBeVisible();
    await again.goto("/tableau-de-bord");
    await expect(again).toHaveURL(/\/connexion/);
    await again.goto("/connexion");
    await again.getByLabel("Adresse e-mail").fill(email);
    await again.getByLabel("Mot de passe", { exact: true }).fill(NEW_PASSWORD);
    await again.getByRole("button", { name: "Se connecter" }).click();
    await expect(again.getByRole("alert").filter({ hasText: "Ce compte est bloqué" })).toBeVisible();

    await card.getByRole("button", { name: `Débloquer ${email}` }).click();
    await expect(card.getByText("Bloqué", { exact: true })).toHaveCount(0);
    await signIn(again, email, NEW_PASSWORD);

    // Suppression : l'adresse exacte est exigée
    await card.getByRole("button", { name: `Supprimer le compte ${email}` }).click();
    await dialog(admin).getByLabel(/Pour confirmer, tapez/).fill("non");
    await dialog(admin).getByRole("button", { name: "Supprimer définitivement" }).click();
    await expect(dialog(admin).getByText("Tapez exactement l'adresse e-mail du compte.")).toBeVisible();
    await dialog(admin).getByLabel(/Pour confirmer, tapez/).fill(email);
    await dialog(admin).getByRole("button", { name: "Supprimer définitivement" }).click();
    await expect(admin.getByText("Compte et données supprimés.")).toBeVisible();
    await expect(admin.getByRole("listitem").filter({ hasText: email })).toHaveCount(0);
  });

  test("données : parcourir, modifier, supprimer ; secrets masqués, journal en lecture seule", async ({ browser }) => {
    test.slow();
    // Prénom unique : les deux projets (ordinateur, mobile) tournent en parallèle.
    const suffix = Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");
    const baby = `Maëlle ${suffix}`;
    const renamed = `${baby}-Rose`;
    const user = await (await browser.newContext()).newPage();
    await signUp(user, "Paul");
    await addBaby(user, baby);
    const admin = await (await browser.newContext()).newPage();
    await signIn(admin, ADMIN_EMAIL, ADMIN_PASSWORD);

    await admin.goto("/admin/donnees");
    await admin.getByRole("link", { name: /^Bébés/ }).click();
    await expect(admin).toHaveURL(/\/admin\/donnees\/babies/);
    await admin.getByLabel("Rechercher dans la table").fill(baby);
    await admin.getByRole("button", { name: "Rechercher" }).click();
    const row = admin.getByRole("row").filter({ hasText: baby });
    await expect(row).toHaveCount(1);

    await row.getByRole("button", { name: /^Modifier la ligne/ }).click();
    await dialog(admin).getByLabel("first_name", { exact: true }).fill(renamed);
    await dialog(admin).getByLabel("birth_weight_kg", { exact: true }).fill("abc");
    await dialog(admin).getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog(admin).getByText("Nombre attendu.")).toBeVisible();
    await dialog(admin).getByLabel("birth_weight_kg", { exact: true }).fill("3,4");
    await dialog(admin).getByRole("button", { name: "Enregistrer" }).click();
    await expect(admin.getByText("Ligne modifiée.")).toBeVisible();
    await user.goto("/bebe");
    await expect(user.getByText(renamed).first()).toBeVisible();

    // Colonne secrète jamais affichée ; journal non modifiable
    await admin.goto("/admin/donnees/household_invitations");
    await expect(admin.getByRole("columnheader", { name: "token_hash" })).toHaveCount(0);
    await admin.goto("/admin/donnees/audit_logs?q=admin_update");
    await expect(admin.getByRole("row").nth(1)).toBeVisible();
    await expect(admin.getByRole("button", { name: /^Supprimer la ligne/ })).toHaveCount(0);

    // Suppression de la ligne
    await admin.goto(`/admin/donnees/babies?q=${encodeURIComponent(renamed)}`);
    await admin.getByRole("row").filter({ hasText: renamed }).getByRole("button", { name: /^Supprimer la ligne/ }).click();
    await dialog(admin).getByRole("button", { name: "Supprimer définitivement" }).click();
    await expect(admin.getByText("Ligne supprimée.")).toBeVisible();
    await expect(admin.getByText(`Aucune ligne ne contient « ${renamed} ».`)).toBeVisible();
    await user.goto("/tableau-de-bord");
    await expect(user.getByRole("link", { name: "Ajouter mon bébé" })).toBeVisible();
  });
});
