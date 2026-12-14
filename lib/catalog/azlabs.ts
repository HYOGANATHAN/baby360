import { z } from "zod";

/**
 * AZ Labs Grocery API (https://azlabs.ai) : prix relevés en supermarché, en
 * France (Leclerc, Auchan, Carrefour… selon l'offre). Référence :
 * https://azlabs.ai/api/v1/grocery/openapi.json — GET /search?q=&country=FR&store=all.
 * Ce module ne fait que lire la réponse (testable) ; l'appel est côté serveur.
 */
export const AZLABS_BASE_URL = "https://azlabs.ai/api/v1/grocery";

export type ExternalOffer = {
  name: string;
  size: string | null;
  priceEur: number;
  oldPriceEur: number | null;
  store: string;
  url: string | null;
  inStock: boolean;
  promotion: string | null;
};

const httpsUrl = (v: string | null | undefined) => {
  if (!v) return null;
  try {
    return new URL(v).protocol === "https:" ? v : null;
  } catch {
    return null;
  }
};

const product = z.object({
  storeName: z.string().min(1).max(100),
  name: z.string().min(1).max(300),
  price: z.number().positive().max(10_000).nullable(),
  oldPrice: z.number().positive().max(10_000).nullish(),
  inStock: z.boolean(),
  promotions: z.array(z.string().max(200)).max(20),
  url: z.string().max(2000).nullish(),
  retailerUrl: z.string().max(2000).nullish(),
  size: z.string().max(60).nullish(),
});

const searchResponse = z.object({
  currency: z.string().optional(),
  products: z.array(z.unknown()).max(200),
});

/**
 * Offres utilisables d'une réponse /search : prix connu en euros, liens https
 * seulement ; en stock d'abord, puis du moins cher au plus cher. null si la
 * réponse n'a pas la forme attendue.
 */
export function parseGrocerySearch(json: unknown, limit = 6): ExternalOffer[] | null {
  const parsed = searchResponse.safeParse(json);
  if (!parsed.success) return null;
  if (parsed.data.currency && parsed.data.currency !== "EUR") return null;
  const seen = new Set<string>();
  const offers: ExternalOffer[] = [];
  for (const raw of parsed.data.products) {
    const p = product.safeParse(raw);
    if (!p.success || p.data.price === null) continue;
    const key = `${p.data.storeName}|${p.data.name}|${p.data.price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    offers.push({
      name: p.data.name,
      size: p.data.size ?? null,
      priceEur: p.data.price,
      oldPriceEur: p.data.oldPrice && p.data.oldPrice > p.data.price ? p.data.oldPrice : null,
      store: p.data.storeName,
      url: httpsUrl(p.data.url) ?? httpsUrl(p.data.retailerUrl),
      inStock: p.data.inStock,
      promotion: p.data.promotions[0] ?? null,
    });
  }
  return offers.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.priceEur - b.priceEur).slice(0, limit);
}
