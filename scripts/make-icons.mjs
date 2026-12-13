// Génère les icônes de l'application installable (PWA) à partir du logo :
// cœur blanc sur dégradé vert d'eau. Rejouable : node scripts/make-icons.mjs
import { chromium } from "@playwright/test";

const HEART = "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z";

/** radius : arrondi du fond en % ; heart : taille du cœur en % (zone sûre des icônes « maskable » : 80 %). */
const svg = (size, { radius, heart }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fd8d3"/><stop offset="1" stop-color="#0b7a78"/></linearGradient></defs>
  <rect width="100" height="100" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(${50 - heart / 2} ${50 - heart / 2 + heart * 0.04}) scale(${heart / 24})">
    <path d="${HEART}" fill="#fff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
  </g>
</svg>`;

const icons = [
  { file: "public/icons/icon-192.png", size: 192, radius: 22, heart: 50 },
  { file: "public/icons/icon-512.png", size: 512, radius: 22, heart: 50 },
  { file: "public/icons/maskable-512.png", size: 512, radius: 0, heart: 42 },
  { file: "app/apple-icon.png", size: 180, radius: 0, heart: 50 },
];

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
for (const { file, size, ...shape } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(size, shape)}</body></html>`);
  await page.locator("svg").screenshot({ path: file, omitBackground: true });
  console.log(file);
}
await browser.close();
