import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout. Sans base Supabase, ils vérifient le parcours
 * public (protection des routes, formulaires, validation). L'URL Supabase
 * ci-dessous pointe vers une adresse locale inexistante : aucun service
 * externe n'est contacté et aucune clé réelle n'est utilisée.
 */
const PORT = 3100;
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, locale: "fr-FR", trace: "retain-on-failure" },
  // Navigateur : Edge installé sur le poste par défaut (aucun téléchargement) ;
  // PLAYWRIGHT_CHANNEL=chromium pour utiliser le navigateur de Playwright (npx playwright install).
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], channel: CHANNEL } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: CHANNEL } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/connexion`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "cle-publiable-de-test-non-valide",
    },
  },
});
