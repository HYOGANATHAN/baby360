import type { GroceryUnit } from "@/lib/catalog/azlabs";

/**
 * Produits du comparateur, vendus en supermarché (prix AZ Labs). Chaque produit
 * a sa marque préférée par foyer (table brand_preferences). Seuls des mots
 * génériques partent vers l'API : produit, marque, taille de couches.
 */
export type CompareItemId = "couches" | "lingettes" | "lait" | "biberons" | "serum";

export type Brand = {
  label: string;
  /** Mot cherché dans le nom des offres (« avent » pour « Philips Avent »). */
  match: string;
};

export type CompareItem = {
  id: CompareItemId;
  label: string;
  grocery: string;
  unit?: GroceryUnit;
  brands: Brand[];
};

const brand = (label: string, match = label): Brand => ({ label, match });

export const COMPARE_ITEMS: CompareItem[] = [
  {
    id: "couches",
    label: "Couches",
    grocery: "couches bébé",
    unit: "couche",
    brands: [
      brand("Pampers"),
      brand("Huggies"),
      brand("Lotus Baby", "lotus"),
      brand("Love & Green", "love green"),
      brand("Biolane"),
      brand("Carrefour Baby"),
      brand("Mots d'enfants"),
      brand("Pommette"),
      brand("Auchan Baby"),
    ],
  },
  {
    id: "lingettes",
    label: "Lingettes",
    grocery: "lingettes bébé",
    unit: "lingette",
    brands: [
      brand("Pampers"),
      brand("Huggies"),
      brand("WaterWipes"),
      brand("Mustela"),
      brand("Biolane"),
      brand("Love & Green", "love green"),
      brand("Lotus Baby", "lotus"),
      brand("Carrefour Baby"),
      brand("Mots d'enfants"),
    ],
  },
  {
    id: "lait",
    label: "Lait infantile",
    grocery: "lait",
    unit: "kg",
    brands: [
      brand("Guigoz"),
      brand("Gallia"),
      brand("Nidal"),
      brand("Blédilait", "bledilait"),
      brand("Modilac"),
      brand("Physiolac"),
      brand("Novalac"),
      brand("Babybio"),
      brand("Mots d'enfants"),
    ],
  },
  {
    id: "biberons",
    label: "Biberons",
    grocery: "biberon",
    brands: [
      brand("Dodie"),
      brand("MAM"),
      brand("Philips Avent", "avent"),
      brand("Tommee Tippee"),
      brand("NUK"),
      brand("Bébé Confort", "bebe confort"),
      brand("Chicco"),
    ],
  },
  {
    id: "serum",
    label: "Sérum physiologique",
    grocery: "sérum physiologique",
    unit: "dose",
    brands: [brand("Physiodose"), brand("Gilbert"), brand("Stérimar", "sterimar"), brand("Mots d'enfants")],
  },
];

export const isCompareItem = (v: unknown): v is CompareItemId => typeof v === "string" && COMPARE_ITEMS.some((i) => i.id === v);
export const compareItem = (id: CompareItemId) => COMPARE_ITEMS.find((i) => i.id === id)!;

/** Lait infantile : la formule dépend de l'âge (1er âge jusqu'à 6 mois, 2e âge, puis croissance après 1 an). */
export const MILK_TYPES = {
  "1": { label: "1er âge", grocery: "lait 1er âge" },
  "2": { label: "2e âge", grocery: "lait 2ème âge" },
  croissance: { label: "Croissance", grocery: "lait de croissance" },
} as const;
export type MilkType = keyof typeof MILK_TYPES;
export const isMilkType = (v: unknown): v is MilkType => typeof v === "string" && Object.hasOwn(MILK_TYPES, v);
export const milkTypeForAge = (ageDays: number): MilkType => (ageDays < 183 ? "1" : ageDays < 365 ? "2" : "croissance");

export const DIAPER_SIZE_CHOICES = [1, 2, 3, 4, 5, 6] as const;
export const isDiaperSizeChoice = (v: unknown): v is number => typeof v === "number" && (DIAPER_SIZE_CHOICES as readonly number[]).includes(v);

/**
 * Comparateurs de prix publics : recherche avec les seuls mots génériques du
 * produit (« couches bébé pampers taille 2 »), rien sur le bébé.
 */
export const PRICE_SITES = [
  { name: "idealo", search: (q: string) => `https://www.idealo.fr/prechcat.html?q=${encodeURIComponent(q)}` },
  { name: "leDénicheur", search: (q: string) => `https://ledenicheur.fr/search?search=${encodeURIComponent(q)}` },
  { name: "Google Shopping", search: (q: string) => `https://www.google.com/search?udm=28&q=${encodeURIComponent(q)}` },
] as const;

/** Marques préférées par produit : 3 au plus (une recherche de prix par marque). */
export const MAX_BRANDS = 3;

/** Les marques préférées qui font partie de la liste du produit, dans l'ordre de la liste, sans doublon. */
export const knownBrands = (item: CompareItemId, labels: readonly string[] | null | undefined): Brand[] =>
  compareItem(item).brands.filter((b) => labels?.includes(b.label)).slice(0, MAX_BRANDS);

/** Mots envoyés à AZ Labs : « couches bébé pampers taille 2 », « lait 1er âge guigoz ». */
export function compareQuery(item: CompareItemId, options: { brand?: Brand | null; size?: number | null; milk?: MilkType | null }): string {
  const base = item === "lait" ? MILK_TYPES[options.milk ?? "1"].grocery : compareItem(item).grocery;
  const parts = [base, options.brand?.label, item === "couches" && options.size ? `taille ${options.size}` : null];
  return parts.filter(Boolean).join(" ").toLowerCase().slice(0, 80);
}

const squash = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** L'offre est-elle de cette marque ? (« LOVE & GREEN » ~ « love green », « Philips AVENT » ~ « avent »). */
export const offerHasBrand = (offerName: string, b: Brand) => squash(offerName).includes(squash(b.match));
