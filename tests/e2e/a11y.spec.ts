import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./helpers";

const AXE = path.resolve("node_modules/axe-core/axe.min.js");

type Violation = {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[]; any: { data?: { fgColor?: string; bgColor?: string; contrastRatio?: number } | null }[] }[];
};

/** Audit axe-core (WCAG 2.1 A/AA) : les violations graves ou critiques font échouer le test. */
async function audit(page: Page, url: string) {
  const csp: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text());
  });
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await page.addScriptTag({ path: AXE });
  const violations = await page.evaluate(async () => {
    // @ts-expect-error axe est injecté dans la page
    const res = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return res.violations as Violation[];
  });
  const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const report = serious.flatMap((v) =>
    v.nodes.map((n) => {
      const d = n.any[0]?.data;
      return `${url} · ${v.id} (${v.impact}) · ${n.target.join(" ")}${d?.contrastRatio ? ` · ${d.fgColor} sur ${d.bgColor} = ${d.contrastRatio}` : ""}`;
    }),
  );
  return { report, csp: csp.map((c) => `${url} · ${c}`), minor: violations.filter((v) => !serious.includes(v)).map((v) => `${v.id} (${v.impact})`) };
}

async function auditAll(page: Page, urls: string[]) {
  const problems: string[] = [];
  for (const url of urls) {
    const r = await audit(page, url);
    problems.push(...r.report, ...r.csp);
    if (r.minor.length) console.log("MINEUR", url, r.minor.join(", "));
  }
  expect(problems, problems.join("\n")).toEqual([]);
}

const PUBLIC_PAGES = ["/connexion", "/inscription", "/mot-de-passe-oublie", "/confidentialite", "/mentions-legales", "/hors-ligne"];
const APP_PAGES = [
  "/tableau-de-bord",
  "/suivi",
  "/statistiques",
  "/bebe",
  "/sante",
  "/sante/ordonnances",
  "/sante/analyses",
  "/sante/imagerie",
  "/sante/mutuelle",
  "/sante/documents",
  "/sante/trouver?q=Lyon&rayon=5",
  "/calendrier",
  "/famille",
  "/comparateur",
  "/promotions",
  "/favoris",
  "/stocks",
  "/stocks/courses",
  "/stocks/lait",
  "/budget",
  "/parametres",
];

test.describe("accessibilité (axe-core, WCAG 2.1 AA) et CSP", () => {
  test("pages publiques", async ({ page }) => {
    await auditAll(page, PUBLIC_PAGES);
  });

  test("pages de l'application (compte démo)", async ({ page }) => {
    test.slow();
    await signIn(page, "demo@exemple.test", "Demo-bebe-2026");
    await auditAll(page, APP_PAGES);
  });

  test("console d'administration (compte admin)", async ({ page }) => {
    test.slow();
    await signIn(page, "admin@exemple.test", "Admin-demo-2026");
    await auditAll(page, ["/admin", "/admin/utilisateurs", "/admin/donnees", "/admin/donnees/babies", "/admin/donnees/household_invitations"]);
    // Fenêtres de modification ouvertes
    await page.goto("/admin/donnees/babies");
    await page.getByRole("button", { name: /^Modifier la ligne/ }).first().click();
    await page.addScriptTag({ path: AXE });
    const dialogViolations = await page.evaluate(async () => {
      // @ts-expect-error axe est injecté dans la page
      const res = await window.axe.run("[role=dialog]", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } });
      return (res.violations as { id: string; impact: string | null }[]).filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
    });
    expect(dialogViolations).toEqual([]);
  });
});
