/**
 * Annuaire de soins : types, filtres et mise en forme. Les données viennent de
 * l'import scripts/import-care-data.mjs (FINESS, Annuaire Santé, communes).
 */

export type CareKind = "pediatrician" | "pmi" | "pediatric_emergency" | "emergency";

export type CarePlace = {
  id: string;
  kind: CareKind;
  name: string;
  structure: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  phone: string | null;
  lat: number;
  lon: number;
  geo_precision: "address" | "commune";
  source: "FINESS" | "RPPS";
  distance_km: number;
};

export type Commune = { code: string; name: string; postal_codes: string[]; department: string; lat: number; lon: number };

export const CARE_KIND_LABEL: Record<CareKind, string> = {
  pediatrician: "Pédiatre",
  pmi: "Centre de PMI",
  pediatric_emergency: "Urgences pédiatriques",
  emergency: "Urgences adultes et enfants",
};

/** Filtres proposés (valeur d'URL → types cherchés). */
export const CARE_FILTERS = {
  tout: { label: "Tout", kinds: ["pediatrician", "pmi", "pediatric_emergency", "emergency"] },
  pediatre: { label: "Pédiatres", kinds: ["pediatrician"] },
  pmi: { label: "PMI", kinds: ["pmi"] },
  "urgences-pediatriques": { label: "Urgences pédiatriques", kinds: ["pediatric_emergency"] },
  urgences: { label: "Toutes les urgences", kinds: ["pediatric_emergency", "emergency"] },
} as const satisfies Record<string, { label: string; kinds: CareKind[] }>;
export type CareFilter = keyof typeof CARE_FILTERS;

export const RADII = [5, 10, 15, 20, 30] as const;
export type Radius = (typeof RADII)[number];
export const DEFAULT_RADIUS: Radius = 10;

export const parseFilter = (value: unknown): CareFilter =>
  typeof value === "string" && Object.hasOwn(CARE_FILTERS, value) ? (value as CareFilter) : "tout";

export const parseRadius = (value: unknown): Radius => {
  const n = Number(value);
  return (RADII as readonly number[]).includes(n) ? (n as Radius) : DEFAULT_RADIUS;
};

/** Coordonnée d'URL : arrondie à 0,01° (environ 1 km) pour ne pas garder la position exacte. */
export function parseCoordinate(value: unknown, max: number): number | null {
  if (typeof value !== "string" || !/^-?\d{1,3}(\.\d+)?$/.test(value)) return null;
  const n = Number(value);
  return Math.abs(n) <= max ? Math.round(n * 100) / 100 : null;
}

/** Même normalisation qu'à l'import (scripts/import-care-data.mjs). */
export function normalizeSearch(value: string): string {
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

/** Requête de commune : code postal (chiffres) ou nom normalisé. */
export function communeQuery(value: string): string {
  const trimmed = value.trim();
  return /^\d{2,5}$/.test(trimmed) ? trimmed : normalizeSearch(trimmed);
}

/** Distance à vol d'oiseau en km (formule de haversine, comme en base), arrondie à 0,1 km. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Nom court pour une liste : « Lyon 3e Arrondissement » → « Lyon 3e ». */
export const communeShortName = (name: string) => name.replace(/\s+Arrondissement$/i, "");

/** Codes postaux d'une commune pour une liste : celui tapé s'il y en a un, sinon le seul ou la plage. */
export function communePostalLabel(c: { postal_codes: string[] }, query = ""): string {
  const codes = [...c.postal_codes].sort();
  const typed = query.trim();
  if (/^\d{2,5}$/.test(typed)) {
    const match = codes.find((p) => p.startsWith(typed));
    if (match) return match;
  }
  if (codes.length <= 1) return codes[0] ?? "";
  return `${codes[0]} à ${codes.at(-1)}`;
}

export const formatDistance = (km: number) =>
  km < 1 ? "à moins d'1 km" : `à ${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;

export const mapUrl = (lat: number, lon: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;

export const telHref = (phone: string) => `tel:${phone.replace(/\s/g, "")}`;

export function careHref(params: {
  filtre?: CareFilter;
  rayon?: Radius;
  commune?: string;
  q?: string;
  lat?: number;
  lon?: number;
  favoris?: boolean;
}) {
  const search = new URLSearchParams();
  if (params.favoris) search.set("favoris", "1");
  if (params.filtre && params.filtre !== "tout") search.set("filtre", params.filtre);
  if (params.rayon && params.rayon !== DEFAULT_RADIUS) search.set("rayon", String(params.rayon));
  if (params.commune) search.set("commune", params.commune);
  else if (params.lat !== undefined && params.lon !== undefined) {
    search.set("lat", params.lat.toFixed(2));
    search.set("lon", params.lon.toFixed(2));
  } else if (params.q) search.set("q", params.q);
  const s = search.toString();
  return s ? `/sante/trouver?${s}` : "/sante/trouver";
}
