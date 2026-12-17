import { STOCK_CATEGORIES, type StockCategory } from "@/lib/stock";

/**
 * Fiche produit d'un code-barres, d'après les bases ouvertes Open Food Facts,
 * Open Beauty Facts et Open Products Facts (fonctions pures, testées) : nom,
 * marque, contenance, et ce qu'il faut pour créer le stock (catégorie, unités par
 * paquet, taille de couches, ml de biberon par boîte de lait).
 */
export const OPEN_FACTS_SOURCES = [
  { id: "openfoodfacts", label: "Open Food Facts", host: "world.openfoodfacts.org" },
  { id: "openbeautyfacts", label: "Open Beauty Facts", host: "world.openbeautyfacts.org" },
  { id: "openproductsfacts", label: "Open Products Facts", host: "world.openproductsfacts.org" },
] as const;
export type OpenFactsSource = (typeof OPEN_FACTS_SOURCES)[number]["id"];

export type ProductInfo = {
  barcode: string;
  name: string;
  brand: string | null;
  /** Contenance telle qu'inscrite : « 52 couches », « 800 g ». */
  quantityLabel: string | null;
  category: StockCategory | null;
  /** Unités du stock dans un paquet (52 couches, 64 lingettes, 1 boîte). */
  packQuantity: number | null;
  sizeLabel: string | null;
  /** Lait en poudre : ml de biberon préparés avec une boîte (≈ 7 ml par gramme). */
  mlPerUnit: number | null;
  imageUrl: string | null;
  source: OpenFactsSource;
};

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Catégorie de stock d'après le nom et les catégories du produit. */
export function guessCategory(haystack: string): StockCategory | null {
  const s = fold(haystack);
  if (/\b(couches?|diapers?|nappies|nappy|culottes? d'apprentissage|pants)\b/.test(s)) return "diapers";
  if (/\b(lingettes?|wipes?)\b/.test(s)) return "wipes";
  if (/\b(lait|laits|formula|infant-formulas?|baby-milks?|infant milk|1er age|2eme age|croissance)\b/.test(s)) return "formula";
  if (/\b(serum|coton|liniment|gel lavant|savon|creme|shampo\w*|mouche|soin|toilette|hygiene|eau nettoyante|change)\b/.test(s)) return "hygiene";
  return null;
}

/** Taille de couches inscrite dans le nom : « Taille 3 », « T4 », « size 5 » → « T3 ». */
export function diaperSize(name: string): string | null {
  const m = fold(name).match(/\b(?:taille|size|t)\s?([0-7])\b/);
  return m ? `T${m[1]}` : null;
}

/** Unités par paquet d'après la contenance (« 4 x 64 lingettes » → 256 ; lait : 1 boîte). */
export function packQuantity(quantity: string, category: StockCategory | null, name = ""): number | null {
  const s = fold(`${quantity} ${name}`);
  if (category === "formula") {
    const lot = s.match(/\blot de (\d{1,2})\b/);
    return lot ? Number(lot[1]) : 1;
  }
  const times = s.match(/\b(\d{1,3})\s*[x×*]\s*(\d{1,4})\b/);
  if (times) return Number(times[1]) * Number(times[2]);
  const unit = s.match(/\b(\d{1,4})\s*(?:couches?|lingettes?|pieces?|unites?|u|pcs?|pc|diapers?|wipes?|sachets?|dosettes?|unidoses?|count|ct)\b/);
  if (unit) return Number(unit[1]);
  const lone = s.match(/(?:^|\s)x\s?(\d{1,4})\b/);
  if (lone) return Number(lone[1]);
  if (category === "hygiene") return 1;
  return null;
}

/** Lait en poudre : ml de biberon par boîte, ≈ 7 ml par gramme (800 g → 5 600 ml). */
export function formulaMlPerBox(quantity: string): number | null {
  const s = fold(quantity).replace(",", ".");
  const kg = s.match(/(\d+(?:\.\d+)?)\s*kg\b/);
  const g = s.match(/(\d+(?:\.\d+)?)\s*g\b/);
  const grams = kg ? Number(kg[1]) * 1000 : g ? Number(g[1]) : null;
  if (!grams || grams < 100 || grams > 3000) return null;
  return Math.round((grams * 7) / 100) * 100;
}

/** Image de la fiche : https et sur un domaine Open Facts seulement. */
export function safeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)open(food|beauty|products)facts\.org$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/** Réponse de l'API v2 (`/api/v2/product/<code>.json`) → fiche ; null si produit absent. */
export function parseOpenFactsProduct(json: unknown, barcode: string, source: OpenFactsSource): ProductInfo | null {
  const root = json as { status?: unknown; product?: Record<string, unknown> } | null;
  if (!root || (root.status !== 1 && root.status !== "success") || !root.product) return null;
  const p = root.product;
  const name = text(p.product_name_fr, 120) || text(p.product_name, 120) || text(p.generic_name_fr, 120) || text(p.generic_name, 120);
  if (!name) return null;
  const brand = text(p.brands, 160).split(",")[0]?.trim().slice(0, 80) || null;
  const quantityLabel = text(p.quantity, 60) || null;
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags.filter((t): t is string => typeof t === "string").join(" ") : "";
  const category = guessCategory(`${name} ${text(p.categories, 300)} ${tags}`);
  return {
    barcode,
    name,
    brand,
    quantityLabel,
    category,
    packQuantity: packQuantity(quantityLabel ?? "", category, name),
    sizeLabel: category === "diapers" ? diaperSize(name) : null,
    mlPerUnit: category === "formula" ? formulaMlPerBox(quantityLabel ?? name) : null,
    imageUrl: safeImageUrl(p.image_front_small_url) ?? safeImageUrl(p.image_small_url) ?? safeImageUrl(p.image_front_url),
    source,
  };
}

/** Nom proposé pour le stock : « Pampers Baby Dry T3 », sans répéter la marque. */
export function stockNameFor(product: Pick<ProductInfo, "name" | "brand" | "sizeLabel" | "category">): string {
  const base = product.brand && !fold(product.name).includes(fold(product.brand)) ? `${product.brand} ${product.name}` : product.name;
  const withSize = product.sizeLabel && !fold(base).includes(fold(product.sizeLabel)) && !/taille/i.test(base) ? `${base} ${product.sizeLabel}` : base;
  return withSize.slice(0, 80);
}

export const unitOf = (category: StockCategory | null) => (category ? STOCK_CATEGORIES[category].unit : "unités");
