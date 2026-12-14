import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { addBaby, dialog, signUp } from "./helpers";

/** SQL sur la base locale (préparation des données du test, en administrateur). */
const psql = (sql: string) =>
  execFileSync("docker", ["exec", "-i", process.env.BABY360_DB_CONTAINER ?? "baby360-local-db-1", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-tAq"], { input: sql })
    .toString()
    .trim();

test.describe("soignants, envoi par e-mail, lait, essentiels", () => {
  test("ajouter son pédiatre, puis lui envoyer le rapport depuis sa messagerie", async ({ page, request }) => {
    // Les liens mailto: ouverts par l'application sont relevés au lieu d'ouvrir une messagerie
    await page.addInitScript(() => {
      const w = window as unknown as { __mail: string[] };
      w.__mail = [];
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.href.startsWith("mailto:")) w.__mail.push(this.href);
        else click.call(this);
      };
    });
    await signUp(page);
    await addBaby(page, "Lina");

    await page.goto("/sante/trouver");
    const section = page.getByRole("region", { name: "Mes soignants" });
    await expect(section.getByText("Aucun soignant enregistré.")).toBeVisible();
    await section.getByRole("button", { name: "Ajouter un pédiatre" }).click();
    const form = dialog(page);
    await form.getByLabel("Nom").fill("Dr Martin");
    await form.getByLabel("Téléphone").fill("01 23 45 67 89");
    await form.getByLabel("E-mail", { exact: true }).fill("pas-un-email");
    await form.getByRole("button", { name: "Ajouter" }).click();
    await expect(form.getByText("Adresse e-mail invalide.")).toBeVisible();
    await form.getByLabel("E-mail", { exact: true }).fill("Dr.Martin@Exemple.test");
    await form.getByRole("button", { name: "Ajouter" }).click();
    await expect(dialog(page)).toBeHidden();
    const card = section.getByRole("listitem").filter({ hasText: "Dr Martin" });
    await expect(card.getByText("Pédiatre")).toBeVisible();
    await expect(card.getByRole("link", { name: "01 23 45 67 89" })).toHaveAttribute("href", "tel:0123456789");
    await expect(card.getByRole("link", { name: "dr.martin@exemple.test" })).toHaveAttribute("href", "mailto:dr.martin@exemple.test");

    await page.goto("/statistiques");
    await page.getByRole("button", { name: "Envoyer le rapport" }).click();
    const send = dialog(page);
    await expect(send.getByRole("button", { name: "Ouvrir ma messagerie" })).toBeDisabled();
    await send.getByRole("button", { name: /Dr Martin/ }).click();
    await expect(send.getByLabel("Adresse e-mail du destinataire")).toHaveValue("dr.martin@exemple.test");
    await send.getByLabel("Période").selectOption("14");
    await send.getByRole("button", { name: "Ouvrir ma messagerie" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __mail: string[] }).__mail.length)).toBe(1);
    const href = await page.evaluate(() => (window as unknown as { __mail: string[] }).__mail[0]);
    const mail = new URL(href);
    expect(mail.pathname).toBe("dr.martin@exemple.test");
    expect(mail.searchParams.get("subject")).toBe("Rapport de suivi de Lina (14 derniers jours)");
    const body = mail.searchParams.get("body") ?? "";
    expect(body).toContain("Voici le rapport de suivi de Lina (PDF) :");
    expect(body).toMatch(/Le lien est valable jusqu'au \d{1,2} \S+ \d{4}\./);
    // Le lien ouvre le PDF sans compte (lien signé, limité dans le temps)
    const link = body.split("\n").find((l) => l.startsWith("http"))!;
    expect(link).toContain("/storage/v1/object/sign/medical-documents/");
    const pdf = await request.get(link);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  test("lait infantile déduit à chaque biberon, consommation moyenne", async ({ page }) => {
    const { email } = await signUp(page);
    await addBaby(page, "Lina");
    await page.goto("/stocks");
    await page.getByRole("button", { name: /Nouveau stock|Créer un stock/ }).first().click();
    const form = dialog(page);
    await form.getByLabel("Nom").fill("Lait 1er âge");
    await form.getByLabel("Catégorie").selectOption("formula");
    await form.getByLabel("Quantité actuelle").fill("2");
    await form.getByLabel("Ml de biberon par boîte").fill("5600");
    await form.getByLabel("Retirer chaque biberon de lait infantile noté").check();
    await form.getByRole("button", { name: "Créer le stock" }).click();
    await expect(dialog(page)).toBeHidden();

    // 140 ml de lait infantile et 2 changes notés aujourd'hui (heure de Paris), directement en base comme depuis le suivi
    const today = "date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'";
    const [babyId, householdId, userId] = psql(`select b.id || '|' || b.household_id || '|' || u.id from public.babies b
      join public.household_members m on m.household_id = b.household_id join auth.users u on u.id = m.user_id where u.email = '${email}'`).split("|");
    psql(`insert into public.baby_events (household_id, baby_id, type, started_at, data, created_by) values
      ('${householdId}', '${babyId}', 'bottle', ${today} + interval '3 seconds', '{"volume_ml": 140, "milk_type": "formula"}', '${userId}'),
      ('${householdId}', '${babyId}', 'diaper', ${today} + interval '2 seconds', '{"kind": "wet"}', '${userId}'),
      ('${householdId}', '${babyId}', 'diaper', ${today} + interval '1 second', '{"kind": "wet"}', '${userId}');`);
    await page.reload();
    const stock = page.getByRole("article", { name: "Lait 1er âge" });
    await expect(stock.getByText("1,98")).toBeVisible();
    await expect(stock.getByText(/^≈ 11\s060 ml de biberon \(5\s600 ml par boîte\)$/)).toBeVisible();
    await expect(stock.getByText("Déduit à chaque biberon")).toBeVisible();

    const table = page.getByRole("table", { name: "Consommation moyenne par jour, par semaine et par mois" });
    await expect(table.getByRole("row", { name: /Couches/ })).toContainText("2" );
    await expect(table.getByRole("row", { name: /Couches/ })).toContainText("14");
    await expect(table.getByRole("row", { name: /Couches/ })).toContainText("60");
    await expect(table.getByRole("row", { name: /Lait infantile/ })).toContainText("140 ml · moins de 0,1 boîte");
    await expect(table.getByRole("row", { name: /Lait infantile/ })).toContainText("4,2 L · 0,8 boîte");
  });

  test("essentiels 0-2 ans : liste par âge, comparaison, liste de courses", async ({ page }) => {
    await signUp(page);
    await addBaby(page, "Lina");
    await page.goto("/comparateur/essentiels");
    await expect(page.getByRole("link", { name: "Essentiels 0-2 ans" })).toHaveAttribute("aria-current", "page");
    const list = page.getByRole("list", { name: "Essentiels 0-6 mois" });
    await expect(list.getByRole("article", { name: "Siège auto dos à la route" }).getByText(/règlement R129/)).toBeVisible();
    await expect(list.getByRole("article", { name: "Couches" }).getByRole("link", { name: "Comparer", exact: true })).toHaveAttribute("href", "/comparateur");
    const prices = list.getByRole("article", { name: "Gigoteuse (turbulette)" });
    await expect(prices.getByRole("link", { name: "Comparer les prix sur idealo : Gigoteuse (turbulette) (nouvel onglet)" })).toHaveAttribute(
      "href",
      "https://www.idealo.fr/prechcat.html?q=gigoteuse%20b%C3%A9b%C3%A9",
    );
    await expect(prices.getByRole("link", { name: /leDénicheur/ })).toHaveAttribute("href", "https://ledenicheur.fr/search?search=gigoteuse%20b%C3%A9b%C3%A9");
    await expect(prices.getByRole("link", { name: /Google Shopping/ })).toHaveAttribute("target", "_blank");
    // Sans clé AZ Labs (AZLABS_API_KEY), pas de bouton de prix en supermarché
    await expect(page.getByRole("button", { name: /^Prix en supermarché/ })).toHaveCount(0);
    await list.getByRole("button", { name: "Ajouter à la liste de courses : Gigoteuse (turbulette)" }).click();
    await expect(page.getByText("Ajouté à la liste de courses.")).toBeVisible();
    await page.getByRole("link", { name: "12-24 mois" }).click();
    await expect(page.getByRole("article", { name: "Lait de croissance" })).toBeVisible();
    await page.goto("/stocks/courses");
    await expect(page.getByText("Gigoteuse (turbulette)")).toBeVisible();
  });
});
