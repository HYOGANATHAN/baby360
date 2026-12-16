/**
 * Logos des enseignes (marques déposées, pour identifier l'enseigne d'un prix),
 * rangés dans public/enseignes/ ; leur source est dans public/enseignes/SOURCES.md.
 * Une enseigne sans logo ici garde ses initiales. Ajouter un logo : déposer le
 * fichier, puis ajouter sa ligne ci-dessous (le test vérifie que le fichier
 * existe et ne contient pas de script).
 */
export const STORE_LOGOS: Partial<Record<string, string>> = {
  aldi: "/enseignes/aldi.svg",
  auchan: "/enseignes/auchan.svg",
  carrefour: "/enseignes/carrefour.svg",
  casino: "/enseignes/casino.svg",
  cora: "/enseignes/cora.svg",
  franprix: "/enseignes/franprix.svg",
  "grand-frais": "/enseignes/grand-frais.svg",
  intermarche: "/enseignes/intermarche.svg",
  leclerc: "/enseignes/leclerc.svg",
  "leader-price": "/enseignes/leader-price.svg",
  lidl: "/enseignes/lidl.svg",
  match: "/enseignes/match.svg",
  monoprix: "/enseignes/monoprix.svg",
  naturalia: "/enseignes/naturalia.svg",
  netto: "/enseignes/netto.svg",
  picard: "/enseignes/picard.png",
  spar: "/enseignes/spar.svg",
  "super-u": "/enseignes/super-u.svg",
};

/** Enseignes reconnues, dans l'ordre des noms renvoyés par AZ Labs (« E.Leclerc », « Carrefour Market »…). */
const STORES: [slug: string, pattern: RegExp][] = [
  ["leclerc", /leclerc/],
  ["intermarche", /intermarche/],
  ["carrefour", /carrefour/],
  ["auchan", /auchan/],
  ["lidl", /lidl/],
  ["aldi", /aldi/],
  ["monoprix", /monoprix/],
  ["franprix", /franprix/],
  ["casino", /casino/],
  ["super-u", /(^|\s)(super|hyper|u express|systeme)\s*u\b|^u$/],
  ["cora", /^cora\b/],
  ["netto", /netto/],
  ["leader-price", /leader\s*price/],
  ["grand-frais", /grand\s*frais/],
  ["match", /\bmatch\b/],
  ["picard", /picard/],
  ["naturalia", /naturalia/],
  ["spar", /\bspar\b/],
];

/** Identifiant de fichier d'une enseigne : « E.Leclerc » → « leclerc », « Intermarché » → « intermarche ». */
export function storeSlug(store: string): string | null {
  const name = store
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
  return STORES.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
}

/** Chemin du logo de l'enseigne, s'il a été fourni. */
export function storeLogo(store: string): string | null {
  const slug = storeSlug(store);
  return (slug && STORE_LOGOS[slug]) || null;
}
