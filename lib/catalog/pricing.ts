/**
 * Calculs de prix du comparateur — fonctions pures, testées.
 * Même règle que la vue `offer_prices` : prix applicable = promotion si elle
 * existe, sinon prix normal ; le prix livré n'existe que si la livraison est
 * renseignée (jamais supposée gratuite).
 */

export type OfferLike = {
  price_eur: number;
  promo_price_eur: number | null;
  shipping_eur: number | null;
  availability: "in_stock" | "limited" | "out_of_stock" | "unknown" | string;
};

export type PriceSort = "unit" | "delivered";

export const AVAILABILITY_LABEL: Record<string, string> = {
  in_stock: "En stock",
  limited: "Stock limité",
  out_of_stock: "Rupture",
  unknown: "Disponibilité inconnue",
};

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

export const applicablePrice = (o: OfferLike) => o.promo_price_eur ?? o.price_eur;

export function deliveredPrice(o: OfferLike): number | null {
  return o.shipping_eur === null ? null : round(applicablePrice(o) + o.shipping_eur, 2);
}

export function unitPrice(o: OfferLike, units: number | null): number | null {
  return units ? round(applicablePrice(o) / units, 4) : null;
}

export function deliveredUnitPrice(o: OfferLike, units: number | null): number | null {
  const d = deliveredPrice(o);
  return units && d !== null ? round(d / units, 4) : null;
}

/** Valeur de tri d'une offre ; `null` = non comparable (rangée en dernier). */
export function sortValue(o: OfferLike, units: number | null, sort: PriceSort): number | null {
  return sort === "unit" ? unitPrice(o, units) : deliveredUnitPrice(o, units);
}

const byNullableAsc = (a: number | null, b: number | null) =>
  a === null ? (b === null ? 0 : 1) : b === null ? -1 : a - b;

/**
 * Meilleure offre d'un produit : les ruptures sont écartées ; pour le tri
 * « livré », une offre sans frais de livraison connus passe après les autres.
 */
export function bestOffer<T extends OfferLike>(offers: T[], units: number | null, sort: PriceSort): T | null {
  const available = offers.filter((o) => o.availability !== "out_of_stock");
  if (!available.length) return null;
  return [...available].sort((a, b) => byNullableAsc(sortValue(a, units, sort), sortValue(b, units, sort)))[0];
}

/** Trie des produits par le prix de leur meilleure offre (produits sans offre à la fin). */
export function sortProducts<P extends { units_per_pack: number | null; offers: OfferLike[] }>(
  products: P[],
  sort: PriceSort,
): P[] {
  const key = (p: P) => {
    const best = bestOffer(p.offers, p.units_per_pack, sort);
    return best ? sortValue(best, p.units_per_pack, sort) : null;
  };
  return [...products].sort((a, b) => byNullableAsc(key(a), key(b)));
}

export const DIAPER_SIZES = ["T0", "T1", "T2", "T3", "T4", "T5", "T6", "T7"] as const;
export type DiaperSize = (typeof DIAPER_SIZES)[number];
export const isDiaperSize = (v: unknown): v is DiaperSize => DIAPER_SIZES.includes(v as DiaperSize);

/**
 * Tailles dont la plage de poids couvre le poids du bébé, d'après les
 * produits du catalogue (les plages varient d'une marque à l'autre).
 */
export function suggestSizes(
  weightKg: number | null,
  products: { size_label: string | null; weight_min_kg: number | null; weight_max_kg: number | null }[],
): DiaperSize[] {
  if (weightKg === null) return [];
  const sizes = new Set<DiaperSize>();
  for (const p of products) {
    if (!isDiaperSize(p.size_label) || p.weight_min_kg === null || p.weight_max_kg === null) continue;
    if (weightKg >= p.weight_min_kg && weightKg <= p.weight_max_kg) sizes.add(p.size_label);
  }
  return DIAPER_SIZES.filter((s) => sizes.has(s));
}

/** « 12,90 € » */
export const formatEuro = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Prix unitaire, au dixième de centime : « 0,248 € » ; « 0,25 € » si exact. */
export const formatUnitEuro = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** « 3 à 6 kg », « dès 11 kg », « jusqu'à 5 kg » */
export function formatWeightRange(min: number | null, max: number | null): string | null {
  const f = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  if (min !== null && max !== null) return `${f(min)} à ${f(max)} kg`;
  if (min !== null) return `dès ${f(min)} kg`;
  if (max !== null) return `jusqu'à ${f(max)} kg`;
  return null;
}
