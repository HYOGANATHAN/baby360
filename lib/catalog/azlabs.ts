import { z } from "zod";

/**
 * AZ Labs Grocery API (https://azlabs.ai) : prix relevés en supermarché, en
 * France (Leclerc, Auchan, Carrefour… selon l'offre). Référence :
 * https://azlabs.ai/api/v1/grocery/openapi.json — GET /search?q=&country=FR&store=all.
 * Ce module ne fait que lire la réponse (testable) ; l'appel est côté serveur.
 */
export const AZLABS_BASE_URL = "https://azlabs.ai/api/v1/grocery";

/** Unité de comparaison d'un essentiel : les paquets n'ont pas la même contenance. */
export type GroceryUnit = "couche" | "lingette" | "dose" | "kg";

/** Prix unitaire affiché : par couche, pour 100 lingettes, par dose, au kilo (au litre pour un lait liquide). */
const UNIT_BASIS: Record<Exclude<GroceryUnit, "kg">, { per: number; label: string }> = {
  couche: { per: 1, label: "la couche" },
  lingette: { per: 100, label: "les 100" },
  dose: { per: 1, label: "la dose" },
};

export type StockState = "in_stock" | "out_of_stock" | "unknown";

export type ExternalOffer = {
  name: string;
  size: string | null;
  priceEur: number;
  oldPriceEur: number | null;
  /** Prix unitaire (« 0,33 € la couche ») ; null si la contenance est introuvable. */
  unitPrice: { eur: number; label: string } | null;
  store: string;
  url: string | null;
  stock: StockState;
  promotion: string | null;
  /** Couches : plage de poids lue dans le nom (« 9-14kg »). */
  weightKg: { min: number; max: number } | null;
  /** Couches : taille lue dans le nom (« Taille 4 »). */
  diaperSize: number | null;
};

const httpsUrl = (v: string | null | undefined) => {
  if (!v) return null;
  try {
    return new URL(v).protocol === "https:" ? v : null;
  } catch {
    return null;
  }
};

const num = (s: string) => Number(s.replace(",", "."));
const clean = (s: string) => s.toLowerCase().replace(/ | /g, " ");
const NOT_VOLUME = String.raw`(?![\d.,]|\s*(?:ml|cl|l|g|kg|mg)\b)`;

/**
 * Nombre d'unités d'un paquet d'après son nom : « x38 », « 3 x 64 »,
 * « paquet de 23 couches », « 40 unidoses », « 40x5ml » (40 doses).
 */
export function packCount(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = clean(text);
  const ok = (n: number) => (Number.isInteger(n) && n >= 2 && n <= 2000 ? n : null);
  const doses = t.match(/(\d+)\s*[x×]\s*\d+(?:[.,]\d+)?\s*ml\b/);
  if (doses) return ok(Number(doses[1]));
  const product = t.match(new RegExp(String.raw`(?<![\d.,])(\d+)\s*[x×]\s*(\d+)${NOT_VOLUME}`));
  if (product) return ok(Number(product[1]) * Number(product[2]));
  const words = t.match(/(\d+)\s*(?:couches|lingettes|unidoses|doses|dosettes|pipettes)\b/);
  if (words) return ok(Number(words[1]));
  const times = t.match(new RegExp(String.raw`(?<![a-zà-ÿ])[x×]\s*(\d+)${NOT_VOLUME}`));
  return times ? ok(Number(times[1])) : null;
}

/** Poids net en kg d'après le nom ou la taille : « 800g », « 2x800 g », « 1,2 kg ». */
export function packKg(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = clean(text).match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g)\b/);
  if (!m) return null;
  const kg = (m[1] ? Number(m[1]) : 1) * num(m[2]) * (m[3] === "g" ? 0.001 : 1);
  return kg >= 0.05 && kg <= 20 ? kg : null;
}

/** Plage de poids d'une couche : « 9-14kg », « 3 à 6 kg », « +15kg », « 15kg+ ». */
export function diaperWeightRange(text: string): { min: number; max: number } | null {
  const t = clean(text);
  const range = t.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|à)\s*(\d+(?:[.,]\d+)?)\s*kg\b/);
  if (range) {
    const [min, max] = [num(range[1]), num(range[2])];
    return min < max && max <= 40 ? { min, max } : null;
  }
  const plus = t.match(/(?:\+\s*|plus de\s*)(\d+(?:[.,]\d+)?)\s*kg\b|(\d+(?:[.,]\d+)?)\s*kg\s*\+/);
  if (plus) return { min: num(plus[1] ?? plus[2]), max: 40 };
  return null;
}

/** Taille de couche écrite dans le nom : « Taille 4 », « T4 ». */
export function diaperSizeOf(text: string): number | null {
  const m = clean(text).match(/\btaille\s*(\d)\b|\bt\s?(\d)\b/);
  return m ? Number(m[1] ?? m[2]) : null;
}

/**
 * Taille de couche conseillée pour un poids (repères courants : T1 2-5 kg,
 * T2 3-6, T3 4-9, T4 7-18, T5 11-25, T6 15+). Les plages varient selon les
 * marques : on passe à la taille suivante vers le milieu du chevauchement.
 */
export function diaperSizeForWeight(kg: number): number {
  if (kg < 4.5) return 1;
  if (kg < 6.5) return 2;
  if (kg < 9) return 3;
  if (kg < 12) return 4;
  if (kg < 15) return 5;
  return 6;
}

/** Couche faite pour ce poids : d'après sa plage de poids, sinon d'après sa taille. */
export function diaperFits(offer: Pick<ExternalOffer, "weightKg" | "diaperSize">, kg: number): boolean {
  if (offer.weightKg) return kg >= offer.weightKg.min && kg <= offer.weightKg.max;
  return offer.diaperSize !== null && offer.diaperSize === diaperSizeForWeight(kg);
}

const product = z.object({
  storeName: z.string().min(1).max(100),
  name: z.string().min(1).max(300),
  price: z.number().positive().max(10_000).nullable(),
  oldPrice: z.number().positive().max(10_000).nullish(),
  inStock: z.boolean(),
  stockState: z.enum(["in_stock", "out_of_stock", "unknown"]).optional().catch(undefined),
  promotions: z.array(z.string().max(200)).max(20),
  url: z.string().max(2000).nullish(),
  retailerUrl: z.string().max(2000).nullish(),
  size: z.string().max(60).nullish(),
  unitPrice: z
    .object({ value: z.number().positive().max(10_000), per: z.string() })
    .nullish()
    .catch(null),
});

const searchResponse = z.object({
  currency: z.string().optional(),
  products: z.array(z.unknown()).max(200),
});

/**
 * Prix unitaire : au kilo pour le lait en poudre, au litre pour le lait
 * liquide (les deux ne se comparent pas : voir byBestOffer).
 */
function unitPrice(p: z.infer<typeof product>, price: number, unit: GroceryUnit | undefined): { eur: number; label: string } | null {
  if (!unit) return null;
  if (unit === "kg") {
    if (p.unitPrice?.per === "100ml") return { eur: p.unitPrice.value * 10, label: "le litre" };
    if (p.unitPrice?.per === "100g") return { eur: p.unitPrice.value * 10, label: "le kg" };
    const kg = packKg(p.size) ?? packKg(p.name);
    return kg ? { eur: price / kg, label: "le kg" } : null;
  }
  const count = packCount(p.name) ?? packCount(p.size);
  return count ? { eur: (price / count) * UNIT_BASIS[unit].per, label: UNIT_BASIS[unit].label } : null;
}

/**
 * Offres utilisables d'une réponse /search : prix connu en euros, liens https
 * seulement, prix unitaire quand la contenance se lit. Les ruptures
 * confirmées passent en dernier ; sinon du moins cher au plus cher à l'unité
 * (les offres sans prix unitaire ensuite), puis au paquet. null si la réponse n'a pas la forme attendue.
 */
export function parseGrocerySearch(json: unknown, options: { unit?: GroceryUnit } = {}): ExternalOffer[] | null {
  const parsed = searchResponse.safeParse(json);
  if (!parsed.success) return null;
  if (parsed.data.currency && parsed.data.currency !== "EUR") return null;
  const seen = new Set<string>();
  const offers: ExternalOffer[] = [];
  for (const raw of parsed.data.products) {
    const p = product.safeParse(raw);
    if (!p.success || p.data.price === null) continue;
    const price = p.data.price;
    const key = `${p.data.storeName}|${p.data.name}|${price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const diaper = options.unit === "couche";
    const unit = unitPrice(p.data, price, options.unit);
    const offer: ExternalOffer = {
      name: p.data.name,
      size: p.data.size ?? null,
      priceEur: price,
      oldPriceEur: p.data.oldPrice && p.data.oldPrice > price ? p.data.oldPrice : null,
      unitPrice: unit,
      store: p.data.storeName,
      url: httpsUrl(p.data.url) ?? httpsUrl(p.data.retailerUrl),
      stock: p.data.stockState ?? (p.data.inStock ? "in_stock" : "unknown"),
      promotion: p.data.promotions[0] ?? null,
      weightKg: diaper ? diaperWeightRange(p.data.name) : null,
      diaperSize: diaper ? diaperSizeOf(p.data.name) : null,
    };
    offers.push(offer);
  }
  return offers.sort(byBestOffer);
}

/** Rang de tri : prix au kilo et à l'unité (0), au litre, à part (1), sans prix unitaire (2). */
const unitRank = (o: ExternalOffer) => (!o.unitPrice ? 2 : o.unitPrice.label === "le litre" ? 1 : 0);
const outOfStock = (o: ExternalOffer) => Number(o.stock === "out_of_stock");

/** Ordre des offres : ruptures confirmées en dernier, puis prix unitaire, puis prix du paquet. */
export const byBestOffer = (a: ExternalOffer, b: ExternalOffer) =>
  outOfStock(a) - outOfStock(b) ||
  unitRank(a) - unitRank(b) ||
  (a.unitPrice && b.unitPrice ? a.unitPrice.eur - b.unitPrice.eur : 0) ||
  a.priceEur - b.priceEur;

/** Offres de plusieurs recherches (une par marque) : sans doublon, dans l'ordre des meilleures. */
export function mergeOffers(lists: ExternalOffer[][]): ExternalOffer[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((o) => {
      const key = `${o.store}|${o.name}|${o.priceEur}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(byBestOffer);
}
