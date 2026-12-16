import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { addBaby, dialog, signIn, signUp } from "./helpers";

/** PNG de bruit (≈ 6,5 Mo, au-delà des 5 Mo admis) : n'est accepté que réduit par le navigateur. */
function noisePng(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RVB
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) randomBytes(width * 3).copy(rows, y * (width * 3 + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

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
    // Photo choisie dans la galerie : réduite dans le navigateur avant l'envoi
    const big = noisePng(1800, 1200);
    expect(big.length).toBeGreaterThan(5 * 1024 * 1024);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), dialog(page).getByRole("button", { name: "Galerie" }).click()]);
    await chooser.setFiles({ name: "couche.png", mimeType: "image/png", buffer: big });
    await expect(dialog(page).getByRole("img", { name: "Aperçu de la photo de la couche" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Couche enregistrée.")).toBeVisible();
    const timeline = page.getByRole("list", { name: "Activités" });
    await expect(timeline.getByText("Mixte")).toBeVisible();
    await timeline.getByRole("button", { name: /^Voir la photo : Couche/ }).click();
    const viewer = dialog(page).getByRole("img", { name: /^Photo de la couche/ });
    await expect(viewer).toBeVisible();
    await expect.poll(() => viewer.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1600);
    await page.keyboard.press("Escape");

    // Retirer la photo de la couche
    await timeline.getByRole("button", { name: /^Modifier : Couche/ }).click();
    await expect(dialog(page).getByRole("img", { name: "Aperçu de la photo de la couche" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Retirer la photo" }).click();
    await dialog(page).getByRole("button", { name: "Enregistrer les modifications" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(timeline.getByRole("button", { name: /^Voir la photo/ })).toHaveCount(0);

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

  test("saisie vocale : dictée interprétée, vérifiée puis enregistrée", async ({ page }) => {
    // Reconnaissance vocale simulée : le navigateur de test n'a pas de micro.
    await page.addInitScript(() => {
      const w = window as unknown as { __phrase: string; SpeechRecognition: unknown };
      w.__phrase = "biberon de cent trente millilitres il y a 5 minutes";
      w.SpeechRecognition = class {
        onresult: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        start() {
          setTimeout(() => {
            if (w.__phrase) this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: w.__phrase }], { isFinal: true })] });
            this.onend?.();
          }, 100);
        }
        stop() {}
        abort() {}
      };
    });
    await signUp(page);
    await addBaby(page, "Iris");

    // Dictée depuis le tableau de bord : le formulaire s'ouvre pré-rempli
    await page.getByRole("button", { name: "Dicter une activité" }).click();
    const form = dialog(page);
    await expect(form.getByText(/^J'ai compris : Biberon · 130 ml · à \d{2}:\d{2}/)).toBeVisible();
    await expect(form.getByLabel("Quantité (ml)")).toHaveValue("130");
    await form.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    await expect(page.getByText("130 ml · Lait infantile")).toBeVisible();

    // Phrase tapée (rien entendu), puis phrase non comprise
    await page.evaluate(() => ((window as unknown as { __phrase: string }).__phrase = ""));
    await page.getByRole("button", { name: "Dicter une activité" }).click();
    await dialog(page).getByLabel("Phrase").fill("il fait beau");
    await dialog(page).getByRole("button", { name: "Interpréter" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("Je n'ai pas reconnu l'activité");
    await dialog(page).getByLabel("Phrase").fill("couche pipi");
    await dialog(page).getByRole("button", { name: "Interpréter" }).click();
    await expect(dialog(page).getByRole("radio", { name: "Mouillée" })).toBeChecked();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Couche enregistrée.")).toBeVisible();

    // Plusieurs activités dans une phrase : heure commune, liste à confirmer
    await page.evaluate(() => ((window as unknown as { __phrase: string }).__phrase = "il y a 10 minutes biberon de 110 ml et couche mixte"));
    await page.getByRole("button", { name: "Dicter une activité" }).click();
    const list = dialog(page).getByRole("list", { name: "Activités comprises" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByText(/^Biberon · 110 ml · à \d{2}:\d{2}$/)).toBeVisible();
    await expect(list.getByText(/^Couche · mixte · à \d{2}:\d{2}$/)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Tout enregistrer (2)" }).click();
    await expect(page.getByText("2 activités enregistrées.")).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByText("110 ml · Lait infantile")).toBeVisible();

    // Une activité incomplète reste dans la liste, à compléter
    await page.evaluate(() => ((window as unknown as { __phrase: string }).__phrase = "couche et biberon de 100 ml"));
    await page.getByRole("button", { name: "Dicter une activité" }).click();
    await dialog(page).getByRole("button", { name: "Tout enregistrer (2)" }).click();
    await expect(page.getByText("1 activité enregistrée.")).toBeVisible();
    await expect(dialog(page).getByRole("alert")).toContainText("Choisissez le type de couche.");
    await dialog(page).getByRole("button", { name: /^Modifier : Couche/ }).click();
    await dialog(page).getByText("Mouillée").click();
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Couche enregistrée.")).toBeVisible();
    await expect(page.getByText("100 ml · Lait infantile")).toBeVisible();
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

  test("biberon, tétée et sommeil se saisissent à la main, sans chronomètre ; un biberon en plusieurs prises", async ({ page }) => {
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    // Plus de chronomètre dans les fenêtres de saisie
    for (const name of ["Biberon", "Tétée", "Sommeil"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(dialog(page).getByRole("button", { name: /chronomètre/i })).toHaveCount(0);
      await expect(dialog(page).getByText(/chronomètre/i)).toHaveCount(0);
      await dialog(page).getByRole("button", { name: "Fermer" }).click();
    }

    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await dialog(page).getByRole("button", { name: "90 ml" }).click();
    await dialog(page).getByLabel("Durée (min, facultatif)").fill("12");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    const activities = page.getByRole("list", { name: "Activités" });
    await expect(activities.getByText("90 ml · Lait infantile · 12 min")).toBeVisible();
    await expect(activities.getByText("1er biberon")).toBeVisible();
    await expect(page.getByRole("region", { name: "Chronomètres en cours" })).toBeHidden();

    // Biberon bu en deux prises : la quantité est leur total
    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Plusieurs prises" }).click();
    await dialog(page).getByLabel("Quantité de la prise 1 (ml)").fill("80");
    await dialog(page).getByLabel("Quantité de la prise 2 (ml)").fill("40");
    await expect(dialog(page).getByLabel("Quantité totale (ml)")).toHaveValue("120");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    await expect(activities.getByText("120 ml en 2 prises · Lait infantile")).toBeVisible();
    await expect(activities.getByText(/^Prises : \d{2}:\d{2} · 80 ml, \d{2}:\d{2} · 40 ml$/)).toBeVisible();
    await expect(activities.getByText("2e biberon")).toBeVisible();
  });

  test("traitement : médicament fréquent, 2 fois par jour, photo, fiche avec « Donné », raccourci de l'accueil et date du lait en poudre", async ({ page }) => {
    // Jour de Paris (AAAA-MM-JJ) décalé de n jours
    const parisDay = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Médicament", exact: true }).click();
    const treatments = dialog(page).getByRole("region", { name: "Traitements" });
    await treatments.getByRole("button", { name: "Nouveau traitement" }).click();
    const form = dialog(page).getByRole("form", { name: "Nouveau traitement" });
    await form.getByRole("button", { name: "Vitamine D" }).click();
    await expect(form.getByLabel("Médicament", { exact: true })).toHaveValue("Vitamine D");
    await form.getByLabel("Dose (facultatif)").fill("1 goutte");
    // Une fois par jour par défaut : une seule heure, au moment choisi
    await expect(form.getByRole("radio", { name: "1 fois par jour" })).toBeChecked();
    await expect(form.getByLabel(/^Heure : /)).toHaveCount(1);
    await form.getByText("Soir", { exact: true }).click();
    await expect(form.getByLabel("Heure : soir")).toHaveValue("19:00");
    // Deux fois par jour : matin et soir. Heures très tôt : les deux prises sont déjà passées.
    await form.getByText("2 fois par jour").click();
    await expect(form.getByLabel(/^Heure : /)).toHaveCount(2);
    await form.getByLabel("Heure : matin").fill("00:01");
    await form.getByLabel("Heure : soir").fill("00:02");
    // Photo de la boîte, prise la première fois
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), form.getByRole("button", { name: "Galerie" }).click()]);
    await chooser.setFiles({ name: "vitamine.png", mimeType: "image/png", buffer: noisePng(300, 200) });
    await expect(form.getByRole("img", { name: "Aperçu de la photo du médicament" })).toBeVisible();
    await form.getByRole("button", { name: "Enregistrer le traitement" }).click();
    await expect(page.getByText("Traitement enregistré : Vitamine D.")).toBeVisible();

    // Fiche du médicament : photo et caractéristiques
    const fiche = treatments.getByRole("article", { name: "Fiche : Vitamine D" });
    await expect(fiche.getByText("2 fois par jour")).toBeVisible();
    await expect(fiche.getByText("Matin 00:01 · Soir 00:02")).toBeVisible();
    await expect(fiche.getByText("1 goutte")).toBeVisible();
    await expect(fiche.getByText(/^Depuis le .*, sans date de fin$/)).toBeVisible();
    // La photo s'affiche vraiment (lien signé vers le fichier privé du foyer)
    await expect.poll(() => fiche.getByRole("img", { name: "Photo : Vitamine D" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(fiche.getByRole("list", { name: "Aujourd'hui : Vitamine D" }).getByRole("listitem")).toHaveCount(2);
    // Un clic : la prise du matin est notée
    await fiche.getByRole("button", { name: "Donné : Vitamine D, matin" }).click();
    await expect(page.getByText("Vitamine D (matin) : prise notée.")).toBeVisible();
    await expect(fiche.getByText("Matin 00:01 · donné")).toBeVisible();
    await expect(fiche.getByRole("button", { name: "Donné : Vitamine D, soir" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Fermer" }).click();
    await expect(page.getByRole("list", { name: "Activités" }).getByText("Vitamine D · 1 goutte · matin")).toBeVisible();

    // Prise ponctuelle : nom choisi en un geste
    await page.getByRole("button", { name: "Médicament", exact: true }).click();
    const once = dialog(page).getByRole("region", { name: "Prise ponctuelle" });
    await once.getByRole("button", { name: "Paracétamol" }).click();
    await expect(once.getByLabel("Médicament", { exact: true })).toHaveValue("Paracétamol");
    await once.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Médicament enregistré.")).toBeVisible();

    // Boîte de lait en poudre qui périme dans 3 jours
    await page.goto("/stocks");
    await page.getByRole("button", { name: "Nouveau stock" }).first().click();
    await dialog(page).getByLabel("Nom").fill("Lait 1er âge");
    await dialog(page).getByLabel("Catégorie").selectOption("formula");
    await dialog(page).getByLabel("Quantité actuelle").fill("2");
    await dialog(page).getByLabel("Date de péremption (facultatif)").fill(parisDay(3));
    await dialog(page).getByLabel("Ouverte le (facultatif)").fill(parisDay(-28));
    await dialog(page).getByRole("button", { name: "Créer le stock" }).click();
    const card = page.getByRole("article", { name: "Lait 1er âge" });
    await expect(card.getByText(/^Périme le .* \(dans 3 jours\)\.$/)).toBeVisible();
    await expect(card.getByText(/^Boîte ouverte le .* : à finir avant le .* \(dans 2 jours\)\.$/)).toBeVisible();

    // Accueil : raccourci du médicament en cours dans la saisie rapide, plus de « Rappels importants »
    await page.goto("/tableau-de-bord");
    await expect(page.getByRole("region", { name: "Rappels importants" })).toHaveCount(0);
    const shortcuts = page.getByRole("region", { name: "Médicaments en cours" });
    await expect(shortcuts.getByRole("img", { name: "Photo : Vitamine D" })).toBeVisible();
    await expect(shortcuts.getByText("Soir · 00:02 · 1 goutte")).toBeVisible();
    await shortcuts.getByRole("button", { name: "Donné : Vitamine D, soir" }).click();
    await expect(page.getByText("Vitamine D (soir) : prise notée.")).toBeVisible();
    await expect(shortcuts.getByText("Tout est donné aujourd'hui")).toBeVisible();
  });

  test("statistiques, mesures, courbes OMS et repère de lait", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Noé");

    // Mesure depuis la grille des activités
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Mesure", exact: true }).click();
    await dialog(page).getByLabel("Taille (cm)").fill("55");
    await dialog(page).getByRole("button", { name: "Ajouter la mesure" }).click();
    await expect(page.getByText("Mesure enregistrée.")).toBeVisible();
    await expect(dialog(page)).toBeHidden();

    await page.goto("/statistiques");
    await expect(page.getByRole("heading", { name: "Statistiques de Noé" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Couches par jour" })).toBeVisible();
    // Repère de lait : règle d'Appert sur le poids de naissance (3,2 kg, il y a 40 jours)
    const milk = page.getByRole("note", { name: "Repère de lait par jour" });
    await expect(milk.getByText("520 à 570 ml par jour")).toBeVisible();
    await expect(milk.getByText(/poids de plus d'un mois/)).toBeVisible();

    const growth = page.locator("section", { has: page.getByRole("heading", { name: "Croissance" }) });
    await expect(growth.getByRole("cell", { name: "55" })).toBeVisible();
    await expect(growth.getByText(/Indiquez le sexe de Noé/)).toBeVisible();
    await page.getByLabel("Poids (kg)").fill("4,35");
    await page.getByRole("button", { name: "Ajouter la mesure" }).click();
    await expect(page.getByText("Mesure enregistrée.")).toBeVisible();
    await expect(growth.getByRole("cell", { name: "4,35" })).toBeVisible();
    await expect(milk.getByText("640 à 690 ml par jour")).toBeVisible();

    // Avec le sexe : zones de référence et percentile de chaque mesure
    await page.goto("/bebe");
    await page.getByRole("radio", { name: "Garçon" }).check();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Profil enregistré.")).toBeVisible();
    await page.goto("/statistiques");
    await expect(growth.getByText("Médiane OMS").first()).toBeVisible();
    await expect(growth.getByRole("cell", { name: /percentile$/ }).first()).toBeVisible();

    // Suppression d'une mesure erronée
    const list = page.getByRole("list", { name: "Mesures enregistrées" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    page.once("dialog", (d) => d.accept());
    await list.getByRole("listitem").filter({ hasText: "55 cm" }).getByRole("button", { name: /^Supprimer la mesure/ }).click();
    await expect(page.getByText("Mesure supprimée.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(1);

    // Rapport de suivi en PDF (14 jours)
    const report = page.getByRole("form", { name: "Rapport de suivi en PDF" });
    await report.getByLabel("Rapport PDF").selectOption("14");
    // Aperçu dans l'application (jamais une page PDF sans retour), puis « Enregistrer »
    await report.getByRole("button", { name: "Télécharger" }).click();
    const preview = page.getByRole("dialog", { name: "Aperçu : Rapport de suivi : 14 derniers jours" });
    // Pages affichées en images, sur tous les appareils (pas de lecteur PDF nécessaire)
    const pages = preview.getByRole("list", { name: "Pages du rapport" });
    await expect(pages.getByRole("img", { name: /^Page 1 sur \d$/ })).toBeVisible();
    expect(await pages.getByRole("img").first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const [download] = await Promise.all([page.waitForEvent("download"), preview.getByRole("button", { name: "Enregistrer" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^rapport-suivi-noe-\d{4}-\d{2}-\d{2}\.pdf$/);
    const pdf = (await readFile(await download.path())).toString("latin1");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("(Rapport de suivi de No\\351) Tj");
    expect(pdf).toContain("14 jours");
    expect(pdf).toContain("(4,35 kg) Tj");
    if (process.env.REPORT_E2E_SAMPLE) await download.saveAs(process.env.REPORT_E2E_SAMPLE);
    // « Quitter » ramène à la page, sans la quitter ; le retour du téléphone aussi
    await preview.getByRole("button", { name: "Quitter" }).click();
    await expect(preview).toHaveCount(0);
    await expect(page).toHaveURL(/\/statistiques/);
    await report.getByRole("button", { name: "Télécharger" }).click();
    await expect(preview).toBeVisible();
    await page.goBack();
    await expect(preview).toHaveCount(0);
    await expect(page).toHaveURL(/\/statistiques/);

    // Même rapport depuis la page Santé (7 jours par défaut)
    await page.goto("/sante");
    const healthReport = page.getByRole("form", { name: "Rapport de suivi en PDF" });
    await expect(healthReport.getByLabel("Rapport PDF")).toHaveValue("7");
    await healthReport.getByRole("button", { name: "Télécharger" }).click();
    const healthPreview = page.getByRole("dialog", { name: "Aperçu : Rapport de suivi : 7 derniers jours" });
    const [fromHealth] = await Promise.all([page.waitForEvent("download"), healthPreview.getByRole("button", { name: "Enregistrer" }).click()]);
    expect(fromHealth.suggestedFilename()).toMatch(/^rapport-suivi-noe-/);
    expect((await readFile(await fromHealth.path())).toString("latin1")).toContain("7 jours");
    await page.keyboard.press("Escape");
    await expect(healthPreview).toHaveCount(0);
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
