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

  test("chronomètre de sommeil partagé : démarrer puis arrêter", async ({ page }) => {
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    await page.getByRole("button", { name: "Sommeil" }).click();
    await dialog(page).getByRole("button", { name: "Sieste" }).click();
    await expect(page.getByText("Chronomètre de sommeil lancé.")).toBeVisible();
    const banner = page.getByRole("region", { name: "Chronomètres en cours" });
    await expect(banner.getByText("Sieste en cours")).toBeVisible();
    // Un second chronomètre de sommeil est refusé
    await page.getByRole("button", { name: "Sommeil", exact: true }).click();
    await expect(dialog(page).getByText("Un chronomètre est déjà en cours")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Fermer" }).click();

    await banner.getByRole("button", { name: "Arrêter : Sieste" }).click();
    await expect(page.getByText("Sommeil enregistré.")).toBeVisible();
    await expect(banner).toBeHidden();
    await expect(page.getByRole("list", { name: "Activités" }).getByText(/^Sieste · /)).toBeVisible();
  });

  test("chronomètre de biberon : démarrer, puis noter la quantité à l'arrêt", async ({ page }) => {
    await signUp(page);
    await addBaby(page);
    await page.goto("/suivi");
    // Un biberon saisi normalement ne devient pas un chronomètre
    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await dialog(page).getByRole("button", { name: "90 ml" }).click();
    await dialog(page).getByLabel("Durée (min, facultatif)").fill("12");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    const activities = page.getByRole("list", { name: "Activités" });
    await expect(activities.getByText("90 ml · Lait infantile · 12 min")).toBeVisible();
    await expect(activities.getByText("1er biberon")).toBeVisible();

    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Démarrer le chronomètre" }).click();
    await expect(page.getByText(/Chronomètre de biberon lancé/)).toBeVisible();
    const banner = page.getByRole("region", { name: "Chronomètres en cours" });
    await expect(banner.getByText("Biberon en cours")).toBeVisible();
    await expect(activities.getByText(/^En cours · /)).toBeVisible();
    // Un second biberon chronométré est refusé
    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await expect(dialog(page).getByText("Un chronomètre est déjà en cours")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Fermer" }).click();

    // Bu en plusieurs fois : une prise notée pendant le chronomètre, la dernière à l'arrêt
    await banner.getByRole("button", { name: "Noter une prise" }).click();
    await dialog(page).getByRole("button", { name: "60 ml" }).click();
    await dialog(page).getByRole("button", { name: "Noter la prise" }).click();
    await expect(page.getByText("1re prise notée : 60 ml.")).toBeVisible();
    await expect(banner.getByText(/^60 ml bu · /)).toBeVisible();

    await banner.getByRole("button", { name: "Arrêter : Biberon" }).click();
    await expect(dialog(page).getByText(/^Prises notées : \d{2}:\d{2} · 60 ml$/)).toBeVisible();
    await dialog(page).getByRole("button", { name: "90 ml" }).click();
    await expect(dialog(page).getByText("150 ml")).toBeVisible();
    await dialog(page).getByText("Lait maternel").click();
    await dialog(page).getByRole("button", { name: "Terminer le biberon" }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    await expect(banner).toBeHidden();
    await expect(activities.getByText(/^150 ml en 2 prises · Lait maternel · /)).toBeVisible();
    await expect(activities.getByText(/^Prises : \d{2}:\d{2} · 60 ml, \d{2}:\d{2} · 90 ml$/)).toBeVisible();
    // Numérotés dans la journée, dans l'ordre des heures de début
    await expect(activities.getByText("2e biberon")).toBeVisible();

    // Biberon déjà donné, saisi en deux prises : la quantité est leur total
    await page.getByRole("button", { name: "Biberon", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Plusieurs prises" }).click();
    await dialog(page).getByLabel("Quantité de la prise 1 (ml)").fill("80");
    await dialog(page).getByLabel("Quantité de la prise 2 (ml)").fill("40");
    await expect(dialog(page).getByLabel("Quantité totale (ml)")).toHaveValue("120");
    await dialog(page).getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Biberon enregistré.")).toBeVisible();
    await expect(activities.getByText("120 ml en 2 prises · Lait infantile")).toBeVisible();
    await expect(activities.getByText("3e biberon")).toBeVisible();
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
    const [download] = await Promise.all([page.waitForEvent("download"), report.getByRole("button", { name: "Télécharger" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^rapport-suivi-noe-\d{4}-\d{2}-\d{2}\.pdf$/);
    const pdf = (await readFile(await download.path())).toString("latin1");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("(Rapport de suivi de No\\351) Tj");
    expect(pdf).toContain("14 jours");
    expect(pdf).toContain("(4,35 kg) Tj");
    if (process.env.REPORT_E2E_SAMPLE) await download.saveAs(process.env.REPORT_E2E_SAMPLE);

    // Même rapport depuis la page Santé (7 jours par défaut)
    await page.goto("/sante");
    const healthReport = page.getByRole("form", { name: "Rapport de suivi en PDF" });
    await expect(healthReport.getByLabel("Rapport PDF")).toHaveValue("7");
    const [fromHealth] = await Promise.all([page.waitForEvent("download"), healthReport.getByRole("button", { name: "Télécharger" }).click()]);
    expect(fromHealth.suggestedFilename()).toMatch(/^rapport-suivi-noe-/);
    expect((await readFile(await fromHealth.path())).toString("latin1")).toContain("7 jours");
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
