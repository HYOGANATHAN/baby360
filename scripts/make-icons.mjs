// Génère les icônes de l'application installable (PWA) et le favicon à partir du logo :
// biberon blanc avec un cœur, sur dégradé vert d'eau. Rejouable : node scripts/make-icons.mjs
// Le même dessin est dans components/brand/bottle-mark.tsx (logo dans les pages).
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const HEART = "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z";

/** Biberon centré sur (50, 48), de y = 12,5 à y = 84 : tétine, bague, corps gradué, cœur. */
const BOTTLE = `
  <path d="M44.5 25C44.5 18 47 12.5 50 12.5S55.5 18 55.5 25Z" fill="#fff"/>
  <rect x="37" y="24" width="26" height="9" rx="3" fill="#fff"/>
  <path d="M39 35H61C64.5 35 66 38 66 41V76C66 80.5 63 84 58.5 84H41.5C37 84 34 80.5 34 76V41C34 38 35.5 35 39 35Z" fill="#fff"/>
  <g stroke="#0b7a78" stroke-width="2.6" stroke-linecap="round" opacity=".55">
    <path d="M39.5 46H45M39.5 55H43M39.5 64H45M39.5 73H43"/>
  </g>
  <path transform="translate(46.5 53) scale(.62)" d="${HEART}" fill="#0b7a78"/>`;

/** radius : arrondi du fond en % ; scale : taille du biberon (zone sûre des icônes « maskable » : cercle de 80 %). */
const svg = (size, { radius, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fd8d3"/><stop offset="1" stop-color="#0b7a78"/></linearGradient></defs>
  <rect width="100" height="100" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(50 50) scale(${scale}) translate(-50 -48)">${BOTTLE}</g>
</svg>`;

const icons = [
  { file: "public/icons/icon-192.png", size: 192, radius: 22, scale: 1 },
  { file: "public/icons/icon-512.png", size: 512, radius: 22, scale: 1 },
  { file: "public/icons/maskable-512.png", size: 512, radius: 0, scale: 0.8 },
  { file: "app/apple-icon.png", size: 180, radius: 0, scale: 0.95 },
];
// Favicon (onglet du navigateur) : plus gros biberon, les détails disparaissent en 16 px de toute façon
const favicon = [16, 32, 48].map((size) => ({ size, radius: 22, scale: 1.12 }));

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
const render = async ({ size, ...shape }, path) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(size, shape)}</body></html>`);
  return page.locator("svg").screenshot({ path, omitBackground: true });
};
for (const { file, ...icon } of icons) {
  await render(icon);
  await render(icon, file);
  console.log(file);
}

// app/favicon.ico : fichier ICO contenant des images PNG (16, 32, 48 px)
const pngs = [];
for (const icon of favicon) pngs.push({ size: icon.size, data: await render(icon) });
const header = Buffer.alloc(6 + 16 * pngs.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach(({ size, data }, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
writeFileSync("app/favicon.ico", Buffer.concat([header, ...pngs.map((p) => p.data)]));
console.log("app/favicon.ico");
await browser.close();
