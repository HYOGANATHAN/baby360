import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout contre la pile Supabase LOCALE (npm run supabase:start).
 * Lancement : npm run test:e2e (compile avec les variables locales puis teste).
 * Aucun service externe n'est contacté.
 */
const PORT = 3100;
// Edge installé sur le poste par défaut (aucun téléchargement) ;
// PLAYWRIGHT_CHANNEL=chromium pour le navigateur de Playwright (npx playwright install).
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  reporter: [["list"]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], channel: CHANNEL } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: CHANNEL } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/connexion`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
