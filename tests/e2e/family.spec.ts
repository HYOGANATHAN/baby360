import { expect, type Page, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const tomorrowPlus = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d); // AAAA-MM-JJ
};

async function openUpload(page: Page) {
  await page.getByRole("button", { name: /^Ajouter un(e)? (document|ordonnance|carte de mutuelle|analyse|radio ou une écho)$/ }).click();
  await expect(dialog(page)).toBeVisible();
}

test.describe("santé, documents, calendrier et famille (pile Supabase locale)", () => {
  test("dossier de santé : ajouter, modifier, supprimer", async ({ page }) => {
    await signUp(page, "Lou-Anne");
    await addBaby(page, "Milo");
    await page.goto("/sante");
    await expect(page.getByText("Version de démonstration.")).toBeVisible();
    const vaccins = page.getByRole("region", { name: /^Vaccins/ });
    await vaccins.getByRole("button", { name: "Ajouter : vaccin" }).click();
    await dialog(page).getByLabel("Intitulé").fill("Vaccin test");
    await dialog(page).getByLabel("État").selectOption("planned");
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Ajouté au dossier.")).toBeVisible();
    await expect(vaccins.getByText("Vaccin test")).toBeVisible();
    await expect(vaccins.getByText("Prévu")).toBeVisible();

    await vaccins.getByRole("button", { name: "Modifier : Vaccin test" }).click();
    await dialog(page).getByLabel("État").selectOption("done");
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(vaccins.getByText("Fait", { exact: true })).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await vaccins.getByRole("button", { name: "Supprimer : Vaccin test" }).click();
    await expect(vaccins.getByText("Aucun vaccin noté.")).toBeVisible();
  });

  test("dossier de santé : saisie vocale d'une ou plusieurs fiches", async ({ page }) => {
    // Reconnaissance vocale simulée (le navigateur de test n'a pas de micro) : on tape la phrase.
    await page.addInitScript(() => {
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = class {
        onend: (() => void) | null = null;
        onresult = null;
        onerror = null;
        start() {
          setTimeout(() => this.onend?.(), 50);
        }
        stop() {}
        abort() {}
      };
    });
    await signUp(page, "Inès");
    await addBaby(page, "Sacha");
    await page.goto("/sante");

    // Deux vaccins dans une phrase : liste, puis tout enregistrer
    await page.getByRole("button", { name: "Dicter une fiche santé" }).click();
    await dialog(page).getByLabel("Phrase").fill("vaccin hexavalent et pneumocoque aujourd'hui");
    await dialog(page).getByRole("button", { name: "Interpréter" }).click();
    const list = dialog(page).getByRole("list", { name: "Fiches comprises" });
    await expect(list.getByText("Vaccin · Hexavalent (DTCaP-Hib-HepB) · fait · aujourd'hui")).toBeVisible();
    await expect(list.getByText("Vaccin · Pneumocoque · fait · aujourd'hui")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Tout enregistrer (2)" }).click();
    await expect(page.getByText("2 fiches ajoutées au dossier.")).toBeVisible();
    const vaccins = page.getByRole("region", { name: /^Vaccins/ });
    await expect(vaccins.getByText("Hexavalent (DTCaP-Hib-HepB)")).toBeVisible();
    await expect(vaccins.getByText("Pneumocoque")).toBeVisible();

    // Une seule fiche : le formulaire habituel s'ouvre pré-rempli
    await page.getByRole("button", { name: "Dicter une fiche santé" }).click();
    await dialog(page).getByLabel("Phrase").fill("Amoxicilline 5 ml matin et soir pendant 7 jours");
    await dialog(page).getByRole("button", { name: "Interpréter" }).click();
    await expect(dialog(page).getByLabel("Intitulé")).toHaveValue("Amoxicilline");
    await expect(dialog(page).getByLabel("Détails")).toHaveValue("5 ml · matin et soir · pendant 7 jours");
    await dialog(page).getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Ajouté au dossier.")).toBeVisible();
    await expect(page.getByRole("region", { name: /^Traitements/ }).getByText("Amoxicilline")).toBeVisible();
  });

  test("documents : envoi réel, type vérifié, ouverture privée, suppression", async ({ page, browser }) => {
    await signUp(page, "Nour");
    await page.goto("/sante/ordonnances");
    await expect(page.getByText("Aucune ordonnance pour l'instant.")).toBeVisible();

    // Un faux PDF (texte renommé) est refusé
    await openUpload(page);
    await dialog(page).getByLabel("Fichier").setInputFiles({ name: "faux.pdf", mimeType: "application/pdf", buffer: Buffer.from("ceci n'est pas un pdf") });
    await dialog(page).getByLabel("Titre").fill("Faux document");
    await dialog(page).getByRole("button", { name: "Ajouter le document" }).click();
    await expect(dialog(page).getByText("Format non accepté : PDF, JPG, PNG, WEBP uniquement.")).toBeVisible();

    await dialog(page).getByLabel("Fichier").setInputFiles({ name: "ordonnance.pdf", mimeType: "application/pdf", buffer: PDF });
    await dialog(page).getByLabel("Titre").fill("Ordonnance test");
    await expect(dialog(page).getByLabel("Type")).toHaveCount(0);
    await dialog(page).getByLabel("Valable jusqu'au").fill(tomorrowPlus(10));
    await dialog(page).getByRole("button", { name: "Ajouter le document" }).click();
    await expect(page.getByText("Document ajouté.")).toBeVisible();
    const card = page.getByRole("list", { name: "Ordonnances" }).getByRole("article", { name: "Ordonnance test" });

    // Rangée à part : absente des onglets Carte mutuelle et Documents
    await page.goto("/sante/mutuelle");
    await expect(page.getByText("Aucune carte de mutuelle enregistrée.")).toBeVisible();
    await page.goto("/sante/documents");
    await expect(page.getByText("Aucun document pour l'instant.")).toBeVisible();
    await page.getByRole("navigation", { name: "Santé" }).getByRole("link", { name: "Ordonnances" }).click();
    await expect(page).toHaveURL(/\/sante\/ordonnances$/);
    await expect(card.getByText(/^Expire dans \d+ jours$/)).toBeVisible();

    // Ouverture : lien temporaire vers le fichier privé
    const href = await card.getByRole("link", { name: /^Ouvrir/ }).getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");

    // Un autre foyer ne peut pas l'ouvrir
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signUp(otherPage, "Intrus");
    expect((await otherPage.request.get(href!, { maxRedirects: 0 })).status()).toBe(404);
    await other.close();

    page.once("dialog", (d) => d.accept());
    await card.getByRole("button", { name: "Supprimer : Ordonnance test" }).click();
    await expect(page.getByText("Document supprimé.")).toBeVisible();
    expect((await page.request.get(href!, { maxRedirects: 0 })).status()).toBe(404);

    // Radio / écho : photo prise avec l'appareil (même champ « Fichier »), rangée dans son onglet
    await page.goto("/sante/imagerie");
    await openUpload(page);
    await dialog(page).locator("input[capture]").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: JPEG });
    await expect(dialog(page).getByText("Fichier choisi : photo.jpg")).toBeVisible();
    await dialog(page).getByLabel("Titre").fill("Écho test");
    await dialog(page).getByRole("button", { name: "Ajouter le document" }).click();
    await expect(page.getByText("Document ajouté.")).toBeVisible();
    const echo = page.getByRole("list", { name: "Radio / écho" }).getByRole("article", { name: "Écho test" });
    await expect(echo.getByText(/^Radio \/ échographie/)).toBeVisible();
    await page.goto("/sante/analyses");
    await expect(page.getByText("Aucune analyse pour l'instant.")).toBeVisible();
  });

  test("calendrier : rendez-vous avec rappel, modification, rappel fait, suppression", async ({ page }) => {
    await signUp(page, "Sam");
    await page.goto("/calendrier");
    await page.getByRole("button", { name: "Nouveau rendez-vous" }).click();
    await dialog(page).getByLabel("Intitulé").fill("Pédiatre test");
    await dialog(page).getByLabel("Début").fill(`${tomorrowPlus(2)}T10:00`);
    await dialog(page).getByLabel("Fin (facultatif)").fill(`${tomorrowPlus(2)}T09:00`);
    await dialog(page).getByLabel("Rappel").selectOption("1440");
    await dialog(page).getByRole("button", { name: "Ajouter le rendez-vous" }).click();
    await expect(dialog(page).getByText("La fin doit suivre le début.")).toBeVisible();
    await expect(dialog(page).getByLabel("Rappel")).toHaveValue("1440");
    await dialog(page).getByLabel("Fin (facultatif)").fill("");
    await dialog(page).getByRole("button", { name: "Ajouter le rendez-vous" }).click();
    await expect(page.getByText("Rendez-vous ajouté.")).toBeVisible();

    if (tomorrowPlus(2).slice(0, 7) !== tomorrowPlus(0).slice(0, 7)) {
      await page.getByRole("link", { name: /^Mois suivant/ }).click();
    }
    const chip = page.getByRole("button", { name: /^10:00 Pédiatre test/ }).filter({ visible: true });
    await expect(chip).toBeVisible();
    const reminders = page.getByRole("region", { name: "Rappels" });
    await expect(reminders.getByText("Rappel : Pédiatre test")).toBeVisible();

    await chip.click();
    await dialog(page).getByLabel("Intitulé").fill("Pédiatre (modifié)");
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(page.getByText("Rendez-vous modifié.")).toBeVisible();
    await expect(reminders.getByText("Rappel : Pédiatre (modifié)")).toBeVisible();

    await reminders.getByRole("button", { name: "Marquer comme fait : Rappel : Pédiatre (modifié)" }).click();
    await expect(page.getByText("Rappel terminé.")).toBeVisible();
    await expect(reminders).toBeHidden();

    await page.getByRole("button", { name: /^10:00 Pédiatre \(modifié\)/ }).filter({ visible: true }).click();
    page.once("dialog", (d) => d.accept());
    await dialog(page).getByRole("button", { name: "Supprimer le rendez-vous" }).click();
    await expect(page.getByText("Rendez-vous supprimé.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Pédiatre \(modifié\)/ }).filter({ visible: true })).toHaveCount(0);
  });

  test("famille : invitation par lien avec rôle et droits, mauvaise adresse refusée, droits on/off, tâche partagée, retrait", async ({ page, browser }) => {
    test.slow();
    await signUp(page, "Alix");
    await page.goto("/famille");
    const invitedEmail = `e2e-invite-${Date.now()}-${Math.floor(Math.random() * 1e6)}@exemple.test`;
    await page.getByLabel("Prénom").fill("Charlie");
    await page.getByLabel("Adresse e-mail de la personne").fill(invitedEmail);
    // Grand-mère : la santé et le budget sont coupés par défaut
    await page.getByLabel("Rôle dans la famille").selectOption("maman");
    await expect(page.getByRole("switch", { name: /^Santé et documents/ })).toBeChecked();
    await page.getByLabel("Rôle dans la famille").selectOption({ label: "Grand-mère" });
    await expect(page.getByLabel("Précision (facultatif)")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: /^Santé et documents/ })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: /^Suivi du bébé/ })).toBeChecked();
    await page.getByRole("button", { name: "Créer le lien d'invitation" }).click();
    await expect(page.getByText(`Invitation créée pour Charlie (${invitedEmail}).`)).toBeVisible();
    const link = await page.getByLabel("Lien d'invitation").inputValue();
    await page.reload();
    await expect(page.getByRole("list", { name: "Invitations en attente" }).getByText("Grand-mère · en attente", { exact: false })).toBeVisible();
    expect(link).toMatch(/\/rejoindre#[0-9a-f]{64}$/);

    // Un compte avec une autre adresse ne peut pas l'utiliser
    const wrong = await browser.newContext();
    const wrongPage = await wrong.newPage();
    await signUp(wrongPage, "Autre");
    await wrongPage.goto(link);
    await wrongPage.getByRole("button", { name: "Rejoindre le foyer" }).click();
    await expect(wrongPage.getByText(/créée pour une autre adresse e-mail/)).toBeVisible();
    await wrong.close();

    // L'invité n'a pas encore de compte : inscription puis retour sur l'invitation
    const guest = await browser.newContext();
    const guestPage = await guest.newPage();
    await guestPage.goto(link);
    await guestPage.getByRole("link", { name: "Créer mon compte" }).click();
    await guestPage.getByLabel("Votre prénom").fill("Charlie");
    await guestPage.getByLabel("Adresse e-mail").fill(invitedEmail);
    await guestPage.getByLabel("Mot de passe", { exact: true }).fill("bebe2026-test");
    await guestPage.getByRole("checkbox").check();
    await guestPage.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(guestPage).toHaveURL(/\/rejoindre$/);
    await guestPage.getByRole("button", { name: "Rejoindre le foyer" }).click();
    await expect(guestPage).toHaveURL(/\/famille\?bienvenue=1/);
    await expect(guestPage.getByText(/^Bienvenue dans le foyer/)).toBeVisible();
    const guestMembers = guestPage.getByRole("list", { name: "Membres du foyer" });
    await expect(guestMembers.getByRole("listitem")).toHaveCount(2);
    await expect(guestMembers.getByText("Grand-mère")).toBeVisible();

    // Sans « Santé » : rubrique absente des menus, page refusée avec une explication
    const guestNav = guestPage.getByRole("navigation", { name: "Navigation principale" });
    await expect(guestNav.getByRole("link", { name: /^Santé/ })).toHaveCount(0);
    await guestPage.goto("/sante/ordonnances");
    await expect(guestPage).toHaveURL(/\/tableau-de-bord\?refus=sante$/);
    await expect(guestPage.getByText(/Vous n'avez pas accès à « Santé et documents »/)).toBeVisible();
    // ni inviter, ni régler les droits des autres
    await guestPage.goto("/famille");
    await expect(guestPage.getByText(/Seuls les membres qui gèrent le foyer/)).toBeVisible();
    await expect(guestPage.getByRole("button", { name: /^Modifier les droits/ })).toHaveCount(0);

    // Le créateur du foyer ouvre la santé à Charlie (interrupteur on)
    await page.reload();
    await page.getByRole("button", { name: "Modifier les droits : Charlie" }).click();
    await dialog(page).getByRole("switch", { name: /^Santé et documents/ }).check();
    await dialog(page).getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Membre mis à jour.")).toBeVisible();
    await guestPage.goto("/sante/ordonnances");
    await expect(guestPage).toHaveURL(/\/sante\/ordonnances$/);
    await expect(guestNav.getByRole("link", { name: /^Santé/ }).first()).toBeVisible();

    // Tâche assignée à Charlie, visible chez elle
    await page.getByLabel("Nouvelle tâche").fill("Acheter du sérum physiologique");
    await page.getByLabel("Pour").selectOption({ label: "Charlie" });
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText("Tâche ajoutée.")).toBeVisible();
    await guestPage.goto("/famille");
    const tasks = guestPage.getByRole("list", { name: "Tâches" });
    await expect(tasks.getByText("Acheter du sérum physiologique")).toBeVisible();
    await expect(tasks.getByText("Pour Charlie")).toBeVisible();
    const saved = guestPage.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/famille"));
    await tasks.getByRole("checkbox", { name: /Acheter du sérum/ }).click();
    await saved;
    // Côté propriétaire : mise à jour en temps réel (ou au rechargement)
    await expect(async () => {
      await expect(page.getByRole("list", { name: "Tâches" }).getByRole("checkbox", { name: /Acheter du sérum/ })).toBeChecked({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });

    // Le créateur du foyer retire Charlie : elle perd l'accès
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Retirer du foyer : Charlie" }).click();
    await expect(page.getByText("Charlie a été retiré du foyer.")).toBeVisible();
    await guestPage.goto("/famille");
    await expect(guestPage.getByRole("list", { name: "Membres du foyer" }).getByRole("listitem")).toHaveCount(1);
    await expect(guestPage.getByText("Acheter du sérum physiologique")).toBeHidden();
    await guest.close();
  });

  test("compte démo : rappels et rendez-vous au tableau de bord, dossier fictif", async ({ page }) => {
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    await expect(page.getByRole("heading", { name: "À venir" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Prochains rendez-vous" }).getByText("Visite chez le pédiatre (exemple)")).toBeVisible();
    await page.goto("/sante");
    await expect(page.getByText("Vitamine D (exemple)")).toBeVisible();
    await page.goto("/famille");
    await expect(page.getByText("Préparer le sac pour la crèche")).toBeVisible();
  });
});
