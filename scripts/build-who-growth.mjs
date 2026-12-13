// Condense les tables OMS des standards de croissance (0-5 ans, valeurs L, M, S par jour)
// en un petit fichier de référence : lib/growth/who-lms.ts (un point tous les 15 jours).
//
// Source : Organisation mondiale de la santé, Child Growth Standards,
// dépôt https://github.com/WorldHealthOrganization/anthro (data-raw/growthstandards) :
// weianthro.txt (poids), lenanthro.txt (taille), hcanthro.txt (périmètre crânien).
//
// Usage : node scripts/build-who-growth.mjs <dossier contenant les trois fichiers>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("Usage : node scripts/build-who-growth.mjs <dossier des tables OMS>");
  process.exit(1);
}

const STEP = 15; // jours
const LAST_DAY = 1826; // 5 ans
const FILES = { weight: "weianthro.txt", length: "lenanthro.txt", head: "hcanthro.txt" };
const SEX = { 1: "male", 2: "female" };

const out = {};
for (const [measure, file] of Object.entries(FILES)) {
  const rows = readFileSync(join(dir, file), "utf8").trim().split(/\r?\n/).slice(1).map((line) => line.split("\t"));
  out[measure] = { male: [], female: [] };
  const byKey = new Map(rows.map(([sex, age, l, m, s]) => [`${sex}:${age}`, [Number(l), Number(m), Number(s)]]));
  for (const [code, sex] of Object.entries(SEX)) {
    for (let day = 0; day <= LAST_DAY; day += STEP) {
      const lms = byKey.get(`${code}:${day}`);
      if (!lms || lms.some((v) => !Number.isFinite(v))) throw new Error(`${file} : valeur absente pour sexe ${code}, jour ${day}`);
      out[measure][sex].push(lms);
    }
  }
}

const fmt = (series) => series.map((lms) => `[${lms.join(", ")}]`).join(",\n    ");
const body = Object.entries(out)
  .map(([measure, bySex]) => `  ${measure}: {\n    male: [\n    ${fmt(bySex.male)}\n    ],\n    female: [\n    ${fmt(bySex.female)}\n    ],\n  },`)
  .join("\n");

writeFileSync(
  "lib/growth/who-lms.ts",
  `// Fichier généré par scripts/build-who-growth.mjs : ne pas modifier à la main.
// Standards de croissance de l'OMS (WHO Child Growth Standards, 2006), 0 à 5 ans.
// Valeurs [L, M, S] de la méthode LMS, un point tous les ${STEP} jours depuis la naissance.

export const WHO_STEP_DAYS = ${STEP};

export const WHO_LMS: Record<"weight" | "length" | "head", Record<"male" | "female", readonly (readonly [number, number, number])[]>> = {
${body}
};
`,
);
console.log(`lib/growth/who-lms.ts : ${out.weight.male.length} points par courbe`);
