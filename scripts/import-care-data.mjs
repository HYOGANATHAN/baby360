#!/usr/bin/env node
/**
 * Baby 360 — import de l'annuaire de soins (pédiatres, PMI, urgences).
 *
 * Sources publiques de l'État (Licence Ouverte 2.0) :
 *  - FINESS établissements géolocalisés + autorisations d'activités de soin, export
 *    historique et flux ARHGOS (autorisations de médecine d'urgence issues de la réforme 2023)
 *  - Annuaire Santé RPPS « personne-activité » (data.gouv.fr, Agence du Numérique en Santé)
 *  - communes (geo.api.gouv.fr)
 * Les adresses des cabinets de pédiatrie (données publiques) sont géocodées par
 * le géocodeur de l'IGN (data.geopf.fr). Aucune donnée d'utilisateur n'est envoyée.
 *
 * Rejouable : les fichiers sont gardés dans .data-cache/ (ignoré par Git) ;
 * --refresh les retélécharge. Produit supabase/deploy/care-data/*.csv puis,
 * sauf --no-load, remplace le contenu des tables de la pile locale
 * (conteneur baby360-local-db-1). Ne touche à aucune autre table.
 *
 * Usage : npm run data:soins [-- --refresh] [-- --no-load]
 */
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInterface } from "node:readline";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import proj4 from "proj4";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, ".data-cache");
const OUT = join(ROOT, "supabase", "deploy", "care-data");
const REFRESH = process.argv.includes("--refresh");
const LOAD = !process.argv.includes("--no-load");
const CONTAINER = "baby360-local-db-1";

const DATA_GOUV = "https://www.data.gouv.fr/api/1/datasets";
const DATASETS = {
  finessGeo: { slug: "finess-extraction-du-fichier-des-etablissements", match: /cs1100507/, file: "finess-geo.csv" },
  finessAuth: { slug: "finess-extraction-des-autorisations-dactivites-de-soin", match: /cs1100503.*\.csv$/, file: "finess-autorisations.csv" },
  finessArhgos: { slug: "finess-extraction-des-autorisations-dactivites-de-soin", match: /amm-arhgos.*\.xml\.gz$/, file: "finess-arhgos.xml.gz" },
  rpps: { slug: "annuaire-sante-extractions-des-donnees-en-libre-acces-des-professionnels-intervenant-dans-le-systeme-de-sante-rpps", match: /personne-activite\.txt$/, file: "rpps-pediatres.json" },
};
const COMMUNES_URL = "https://geo.api.gouv.fr/communes?fields=nom,code,codesPostaux,centre,population,codeDepartement&format=json";
const GEOCODER = "https://data.geopf.fr/geocodage/search/csv";

proj4.defs([
  ["EPSG:2154", "+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +units=m +no_defs"],
  ["EPSG:2972", "+proj=utm +zone=22 +ellps=GRS80 +units=m +no_defs"],
  ["EPSG:2975", "+proj=utm +zone=40 +south +ellps=GRS80 +units=m +no_defs"],
  ["EPSG:4471", "+proj=utm +zone=38 +south +ellps=GRS80 +units=m +no_defs"],
  ["EPSG:5490", "+proj=utm +zone=20 +ellps=GRS80 +units=m +no_defs"],
]);

const log = (...a) => console.log(...a);
const mo = (bytes) => `${(bytes / 1e6).toFixed(1)} Mo`;

/** Même normalisation que lib/care/search.ts (normalizeSearch). */
export function normalizeSearch(value) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bst\b/g, "saint")
    .replace(/\bste\b/g, "sainte")
    .trim();
}

// -----------------------------------------------------------------------------
// Téléchargements
// -----------------------------------------------------------------------------
async function resourceOf({ slug, match }) {
  const res = await fetch(`${DATA_GOUV}/${slug}/`);
  if (!res.ok) throw new Error(`data.gouv.fr : jeu ${slug} introuvable (${res.status})`);
  const dataset = await res.json();
  const resource = dataset.resources.find((r) => match.test(r.url));
  if (!resource) throw new Error(`data.gouv.fr : fichier attendu absent du jeu ${slug}`);
  return { url: resource.url, date: (resource.last_modified ?? dataset.last_update ?? "").slice(0, 10) || null, size: resource.filesize };
}

async function download(url, file) {
  const target = join(CACHE, file);
  if (existsSync(target) && !REFRESH) {
    log(`  · ${file} : déjà en cache (${mo(statSync(target).size)})`);
    return target;
  }
  log(`  · téléchargement de ${url}`);
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Téléchargement refusé (${res.status}) : ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(target));
  log(`    ${file} : ${mo(statSync(target).size)}`);
  return target;
}

// -----------------------------------------------------------------------------
// Mise en forme
// -----------------------------------------------------------------------------
const VOIES = {
  R: "rue", AV: "avenue", BD: "boulevard", PL: "place", CHE: "chemin", RTE: "route", ALL: "allée", IMP: "impasse",
  QU: "quai", QUAI: "quai", CRS: "cours", SQ: "square", PROM: "promenade", FG: "faubourg", LD: "lieu-dit",
  RPT: "rond-point", PAS: "passage", CHS: "chaussée", ESP: "esplanade", PRV: "parvis", HAM: "hameau", CITE: "cité",
  QUA: "quartier", RES: "résidence", LOT: "lotissement", SEN: "sentier", TRA: "traverse", MTE: "montée", VOIE: "voie",
  ZA: "zone d'activité", ZI: "zone industrielle", ZAC: "ZAC", CAR: "carrefour", DOM: "domaine", VLA: "villa",
};
const SMALL = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "et", "en", "sur", "sous", "aux", "au", "à"]);

function titleCase(text) {
  return (text ?? "")
    .toLowerCase()
    .replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase())
    .replace(/(\s)(De|Du|Des|La|Le|Les|Et|En|Sur|Sous|Aux|Au)(?=\s)/g, (m, sp, w) => sp + w.toLowerCase())
    .replace(/(\s)(L|D)'/g, (m, sp, w) => `${sp}${w.toLowerCase()}'`)
    .trim();
}

function street(num, rep, type, name) {
  const voie = VOIES[(type ?? "").toUpperCase()] ?? (type ?? "").toLowerCase();
  const label = titleCase(name ?? "")
    .split(" ")
    .map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w))
    .join(" ");
  return [num, rep?.toLowerCase(), voie, label].filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || null;
}

function phone(raw) {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length !== 10) return null;
  return digits.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
}

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const pgArray = (items) => `{${items.map((i) => `"${String(i).replace(/"/g, '\\"')}"`).join(",")}}`;

function writeCsv(file, columns, rows) {
  const lines = [columns.join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(","));
  writeFileSync(join(OUT, file), lines.join("\n") + "\n", "utf8");
  log(`  · ${file} : ${rows.length} lignes`);
}

// -----------------------------------------------------------------------------
// FINESS : PMI et urgences
// -----------------------------------------------------------------------------
async function readLines(path, onLine) {
  const rl = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of rl) onLine(line);
}

async function parseFinessGeo(path) {
  const structures = new Map();
  const coords = new Map();
  await readLines(path, (line) => {
    const f = line.split(";");
    if (f[0] === "structureet") structures.set(f[1], f);
    else if (f[0] === "geolocalisation") {
      const epsg = /EPSG:(\d+)/.exec(f[4] ?? "")?.[1];
      const x = Number(f[2]);
      const y = Number(f[3]);
      if (!epsg || !Number.isFinite(x) || !Number.isFinite(y)) return;
      try {
        const [lon, lat] = proj4(`EPSG:${epsg}`, "WGS84", [x, y]);
        coords.set(f[1], { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 });
      } catch {
        /* projection inconnue : établissement ignoré */
      }
    }
  });
  return { structures, coords };
}

function finessPlace(nofinesset, kind, finess) {
  const f = finess.structures.get(nofinesset);
  const c = finess.coords.get(nofinesset);
  if (!f || !c) return null;
  const [, , , rs, rslongue, , , numvoie, typvoie, voie, compvoie, lieuditbp, , , , acheminement, telephone] = f;
  const m = /^(\d{5})\s+(.*)$/.exec(acheminement ?? "");
  const city = m ? titleCase(m[2].replace(/\s+CEDEX.*$/i, "")) : null;
  return {
    id: `finess:${kind}:${nofinesset}`,
    kind,
    name: (rslongue || rs || "").trim(),
    structure: null,
    address: [street(numvoie, compvoie, typvoie, voie), lieuditbp && !/^BP|^CS/i.test(lieuditbp) ? titleCase(lieuditbp) : null].filter(Boolean).join(", ") || null,
    postal_code: m?.[1] ?? null,
    city,
    phone: phone(telephone),
    lat: c.lat,
    lon: c.lon,
    geo_precision: "address",
    source: "FINESS",
    source_id: nofinesset,
  };
}

async function finessPlaces(geoPath, authPath, arhgosPath) {
  const finess = await parseFinessGeo(geoPath);
  const places = [];
  for (const [nofinesset, f] of finess.structures) {
    if (f[18] === "223") {
      const p = finessPlace(nofinesset, "pmi", finess);
      if (p) places.push(p);
    }
  }
  const seen = new Set();
  const add = (kind, nofinesset) => {
    const key = `${kind}:${nofinesset}`;
    if (!nofinesset || seen.has(key)) return;
    seen.add(key);
    const p = finessPlace(nofinesset, kind, finess);
    if (p) places.push(p);
  };
  // Flux ARHGOS (régime actuel) : « Structure des urgences », mention pédiatrique ou adulte et pédiatrique.
  const xml = gunzipSync(readFileSync(arhgosPath)).toString("utf8");
  const tag = (block, name) => new RegExp(`<${name}>([^<]*)<`).exec(block)?.[1] ?? "";
  for (const block of xml.split("<activiteamm>").slice(1)) {
    if (tag(block, "lib_modalite") !== "Structure des urgences" || tag(block, "statut_autorisation_lib") !== "Active") continue;
    const mention = tag(block, "lib_mention");
    add(mention === "Pediatrique" ? "pediatric_emergency" : "emergency", tag(block, "nofinesset"));
  }
  // Export historique (ancien régime : SU, SUP).
  await readLines(authPath, (line) => {
    const f = line.split(";");
    if (f[0] !== "activiteoffresoin") return;
    const modalite = f[6] ?? "";
    const kind = /^SUP\b/.test(modalite) ? "pediatric_emergency" : /^SU\b/.test(modalite) ? "emergency" : null;
    if (!kind) return;
    // Les dates de fin d'autorisation antérieures à la réforme des urgences (2023) ne sont pas
    // tenues à jour dans l'export : les structures restent ouvertes pendant la transition.
    add(kind, f[11]);
  });
  return places;
}

// -----------------------------------------------------------------------------
// RPPS : pédiatres libéraux (lecture en continu, seules les lignes utiles sont gardées)
// -----------------------------------------------------------------------------
async function rppsPediatricians(url) {
  const target = join(CACHE, DATASETS.rpps.file);
  if (existsSync(target) && !REFRESH) {
    const rows = JSON.parse(readFileSync(target, "utf8"));
    log(`  · ${DATASETS.rpps.file} : déjà en cache (${rows.length} lignes)`);
    return rows;
  }
  log(`  · lecture en continu de ${url}`);
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Téléchargement refusé (${res.status}) : ${url}`);
  const rl = createInterface({ input: Readable.fromWeb(res.body).setEncoding("utf8"), crlfDelay: Infinity });
  const rows = [];
  let read = 0;
  let header = null;
  for await (const line of rl) {
    read++;
    if (read % 500_000 === 0) log(`    ${read.toLocaleString("fr-FR")} lignes lues, ${rows.length} pédiatres retenus`);
    const f = line.split("|");
    if (!header) {
      header = f;
      if (f[16] !== "Libellé savoir-faire" || f[18] !== "Libellé mode exercice") throw new Error("Format RPPS inattendu : colonnes déplacées");
      continue;
    }
    if (f[9] !== "10" || f[16] !== "Pédiatrie" || f[17] !== "L") continue; // médecin, pédiatrie, libéral
    if (!/^\d{5}$/.test(f[35] ?? "")) continue; // adresse de cabinet en France
    rows.push({
      rpps: f[1],
      civilite: f[4],
      nom: f[7],
      prenom: f[8],
      structure: f[25] || f[24] || null,
      numero: f[28],
      indice: f[29],
      type_voie: f[31],
      voie: f[32],
      complement: f[27],
      code_postal: f[35],
      code_commune: f[36],
      commune: f[37],
      telephone: f[40],
    });
  }
  writeFileSync(target, JSON.stringify(rows));
  log(`    ${read.toLocaleString("fr-FR")} lignes lues, ${rows.length} activités de pédiatrie libérale retenues`);
  return rows;
}

/** Géocodage par lots (IGN). Résultats gardés en cache par adresse. */
async function geocode(entries) {
  const cacheFile = join(CACHE, "geocodage.json");
  const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
  const todo = entries.filter((e) => !(e.key in cache));
  log(`  · géocodage : ${entries.length - todo.length} en cache, ${todo.length} à envoyer`);
  for (let i = 0; i < todo.length; i += 4000) {
    const batch = todo.slice(i, i + 4000);
    const csv = ["id,adresse,cp,insee", ...batch.map((e, j) => [j, csvCell(e.address), e.postcode, e.citycode].join(","))].join("\n");
    const form = new FormData();
    form.append("data", new Blob([csv], { type: "text/csv" }), "adresses.csv");
    form.append("columns", "adresse");
    form.append("postcode", "cp");
    form.append("citycode", "insee");
    const res = await fetch(GEOCODER, { method: "POST", body: form });
    if (!res.ok) throw new Error(`Géocodeur IGN : erreur ${res.status}`);
    const text = await res.text();
    const lines = text.trim().split(/\r?\n/);
    const head = parseCsvLine(lines[0]);
    const iId = head.indexOf("id");
    const iLat = head.indexOf("latitude");
    const iLon = head.indexOf("longitude");
    const iScore = head.indexOf("result_score");
    for (const l of lines.slice(1)) {
      const c = parseCsvLine(l);
      const e = batch[Number(c[iId])];
      if (!e) continue;
      const score = Number(c[iScore]);
      cache[e.key] = score >= 0.5 && c[iLat] ? { lat: Number(c[iLat]), lon: Number(c[iLon]) } : null;
    }
    writeFileSync(cacheFile, JSON.stringify(cache));
    log(`    lot ${i / 4000 + 1} : ${Math.min(i + 4000, todo.length)}/${todo.length}`);
  }
  return cache;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

// -----------------------------------------------------------------------------
// Chargement dans la pile locale
// -----------------------------------------------------------------------------
function psql(args, stdinFile) {
  return new Promise((ok, ko) => {
    const p = spawn("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", ...args], {
      stdio: [stdinFile ? "pipe" : "ignore", "inherit", "inherit"],
      env: { ...process.env, MSYS_NO_PATHCONV: "1" },
    });
    if (stdinFile) createReadStream(stdinFile).pipe(p.stdin);
    p.on("exit", (code) => (code === 0 ? ok() : ko(new Error(`psql a échoué (${code})`))));
  });
}

async function loadLocal() {
  log("Chargement dans la pile locale (tables communes, care_places, care_sources uniquement)…");
  // Un seul fichier SQL : tout est remplacé dans une transaction, ou rien.
  const sql = join(OUT, "load-local.sql");
  const parts = ["begin;", "truncate public.care_places, public.communes, public.care_sources;"];
  for (const [table, file, cols] of [
    ["communes", "communes.csv", "code,name,search_name,postal_codes,department,lat,lon,population"],
    ["care_places", "care_places.csv", "id,kind,name,structure,address,postal_code,city,phone,lat,lon,geo_precision,source,source_id"],
    ["care_sources", "care_sources.csv", "source,label,file_date,row_count"],
  ]) {
    parts.push(`copy public.${table} (${cols}) from stdin with (format csv, header true);`);
    parts.push(readFileSync(join(OUT, file), "utf8").trimEnd());
    parts.push("\\.");
  }
  parts.push("commit;");
  writeFileSync(sql, parts.join("\n") + "\n", "utf8");
  await psql(["-d", "postgres"], sql);
  log("  · tables remplacées.");
}

// -----------------------------------------------------------------------------
async function main() {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  log("Sources (data.gouv.fr)…");
  const [geoRes, authRes, arhgosRes, rppsRes] = await Promise.all(
    [DATASETS.finessGeo, DATASETS.finessAuth, DATASETS.finessArhgos, DATASETS.rpps].map(resourceOf),
  );
  const geoPath = await download(geoRes.url, DATASETS.finessGeo.file);
  const authPath = await download(authRes.url, DATASETS.finessAuth.file);
  const arhgosPath = await download(arhgosRes.url, DATASETS.finessArhgos.file);
  const communesPath = await download(COMMUNES_URL, "communes.json");
  const arrondissementsPath = await download(`${COMMUNES_URL}&type=arrondissement-municipal`, "arrondissements.json");

  log("Communes…");
  // Communes + arrondissements de Paris, Lyon et Marseille (recherche « 75015 », « Lyon 3e »…).
  const communesRaw = [...JSON.parse(readFileSync(communesPath, "utf8")), ...JSON.parse(readFileSync(arrondissementsPath, "utf8"))];
  const communes = communesRaw
    .filter((c) => c.centre?.coordinates)
    .map((c) => ({
      code: c.code,
      name: c.nom,
      search_name: normalizeSearch(c.nom),
      postal_codes: pgArray(c.codesPostaux ?? []),
      department: c.codeDepartement ?? c.code.slice(0, 2),
      lat: c.centre.coordinates[1],
      lon: c.centre.coordinates[0],
      population: c.population ?? "",
    }));
  const communeByCode = new Map(communes.map((c) => [c.code, c]));

  log("FINESS (PMI, urgences)…");
  const finess = await finessPlaces(geoPath, authPath, arhgosPath);

  log("Annuaire Santé (pédiatres libéraux)…");
  const rpps = await rppsPediatricians(rppsRes.url);
  const entries = new Map();
  for (const r of rpps) {
    const address = street(r.numero, r.indice, r.type_voie, r.voie);
    const key = normalizeSearch(`${address ?? ""} ${r.code_postal} ${r.code_commune}`);
    entries.set(key, { key, address: address ?? r.commune, postcode: r.code_postal, citycode: r.code_commune });
  }
  const geo = await geocode([...entries.values()]);
  const pediatricians = new Map();
  let atCommune = 0;
  for (const r of rpps) {
    const address = street(r.numero, r.indice, r.type_voie, r.voie);
    const key = normalizeSearch(`${address ?? ""} ${r.code_postal} ${r.code_commune}`);
    let point = geo[key];
    let precision = "address";
    if (!point) {
      const c = communeByCode.get(r.code_commune);
      if (!c) continue;
      point = { lat: c.lat, lon: c.lon };
      precision = "commune";
      atCommune++;
    }
    const id = `rpps:${r.rpps}:${key.replace(/\s+/g, "-").slice(0, 80)}`;
    if (pediatricians.has(id)) continue;
    pediatricians.set(id, {
      id,
      kind: "pediatrician",
      name: `Dr ${titleCase(r.prenom)} ${(r.nom ?? "").toUpperCase()}`.trim(),
      structure: r.structure ? titleCase(r.structure) : null,
      address,
      postal_code: r.code_postal,
      city: titleCase(r.commune?.replace(/\s+CEDEX.*$/i, "")),
      phone: phone(r.telephone),
      lat: Math.round(point.lat * 1e6) / 1e6,
      lon: Math.round(point.lon * 1e6) / 1e6,
      geo_precision: precision,
      source: "RPPS",
      source_id: r.rpps,
    });
  }

  const places = [...finess, ...pediatricians.values()];
  const count = (k) => places.filter((p) => p.kind === k).length;
  log(`Résultat : ${count("pediatrician")} pédiatres (dont ${atCommune} placés au centre de leur commune), ${count("pmi")} PMI, ${count("pediatric_emergency")} urgences pédiatriques, ${count("emergency")} urgences générales.`);

  log("Fichiers CSV (supabase/deploy/care-data/)…");
  writeCsv("communes.csv", ["code", "name", "search_name", "postal_codes", "department", "lat", "lon", "population"], communes);
  writeCsv("care_places.csv", ["id", "kind", "name", "structure", "address", "postal_code", "city", "phone", "lat", "lon", "geo_precision", "source", "source_id"], places);
  writeCsv("care_sources.csv", ["source", "label", "file_date", "row_count"], [
    { source: "FINESS", label: "FINESS — ministère de la Santé (établissements et autorisations)", file_date: geoRes.date, row_count: finess.length },
    { source: "RPPS", label: "Annuaire Santé — Agence du Numérique en Santé (RPPS)", file_date: rppsRes.date, row_count: pediatricians.size },
    { source: "COMMUNES", label: "Découpage administratif — geo.api.gouv.fr", file_date: new Date().toISOString().slice(0, 10), row_count: communes.length },
  ]);

  if (LOAD) await loadLocal();
  else log("Chargement ignoré (--no-load).");
}

main().catch((e) => {
  console.error(`Échec : ${e.message}`);
  process.exit(1);
});
