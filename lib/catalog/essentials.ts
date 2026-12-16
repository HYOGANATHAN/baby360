import type { GroceryUnit } from "@/lib/catalog/azlabs";

/**
 * Produits essentiels du bébé de 0 à 2 ans, par âge : liste indicative (pas une
 * prescription), reliée au catalogue quand il a la catégorie. Les produits de
 * sécurité (siège auto, lit…) se choisissent sur la norme, pas sur le prix.
 */
export const ESSENTIAL_STAGES = {
  naissance: { label: "0-6 mois", fromMonths: 0, toMonths: 6 },
  "6-12": { label: "6-12 mois", fromMonths: 6, toMonths: 12 },
  "12-24": { label: "12-24 mois", fromMonths: 12, toMonths: 24 },
} as const;
export type EssentialStage = keyof typeof ESSENTIAL_STAGES;
export const isEssentialStage = (v: unknown): v is EssentialStage => typeof v === "string" && Object.hasOwn(ESSENTIAL_STAGES, v);

export type Essential = {
  id: string;
  name: string;
  stage: EssentialStage;
  why: string;
  /** Catégorie du catalogue à comparer (prix et caractéristiques), si elle existe. */
  category?: string;
  /** Équipement de sécurité : vérifier la norme. */
  safety?: string;
  /** Mots de recherche des comparateurs publics (aucune donnée personnelle). */
  query: string;
  /** Vendu en supermarché : mots de recherche pour les prix AZ Labs. */
  grocery?: string;
  /** Unité de comparaison des prix en supermarché (paquets de contenances différentes). */
  unit?: GroceryUnit;
};

export const ESSENTIALS: Essential[] = [
  { id: "couches", stage: "naissance", name: "Couches", why: "6 à 10 changes par jour les premiers mois.", category: "couches", query: "couches bébé", grocery: "couches bébé", unit: "couche" },
  { id: "lingettes", stage: "naissance", name: "Lingettes ou cotons", why: "Pour chaque change, avec de l'eau ou un liniment.", category: "lingettes", query: "lingettes bébé", grocery: "lingettes bébé", unit: "lingette" },
  { id: "lait-1", stage: "naissance", name: "Lait infantile 1er âge", why: "Si bébé n'est pas allaité ou en complément (avis du pédiatre).", query: "lait infantile 1er âge", grocery: "lait 1er âge", unit: "kg" },
  { id: "biberons", stage: "naissance", name: "Biberons et tétines", why: "2 à 6 biberons selon l'allaitement, tétines adaptées à l'âge.", query: "biberon bébé" },
  { id: "siege-auto", stage: "naissance", name: "Siège auto dos à la route", why: "Obligatoire dès la sortie de la maternité.", category: "sieges-auto", safety: "règlement R129 (i-Size)", query: "siège auto i-Size naissance" },
  { id: "poussette", stage: "naissance", name: "Poussette avec nacelle ou cosy", why: "Bébé allongé à plat les premiers mois.", category: "poussettes", safety: "norme EN 1888", query: "poussette nacelle" },
  { id: "lit", stage: "naissance", name: "Lit et matelas ferme", why: "Couchage sûr : sur le dos, sans couette ni oreiller.", category: "lits-bebe", safety: "norme EN 716", query: "lit bébé matelas" },
  { id: "gigoteuse", stage: "naissance", name: "Gigoteuse (turbulette)", why: "Remplace couette et couverture dans le lit.", query: "gigoteuse bébé" },
  { id: "porte-bebe", stage: "naissance", name: "Porte-bébé ou écharpe", why: "Pratique pour les sorties courtes, bébé en position physiologique.", category: "porte-bebes", safety: "norme EN 13209", query: "porte-bébé physiologique" },
  { id: "thermometre", stage: "naissance", name: "Thermomètre", why: "Pour prendre la température en cas de doute.", query: "thermomètre bébé" },
  { id: "serum", stage: "naissance", name: "Sérum physiologique (unidoses)", why: "Pour le nez et les yeux.", query: "sérum physiologique unidoses", grocery: "sérum physiologique", unit: "dose" },
  { id: "chaise-haute", stage: "6-12", name: "Chaise haute", why: "Pour les repas à table dès qu'il tient assis.", category: "chaises-hautes", safety: "norme EN 14988", query: "chaise haute bébé" },
  { id: "lait-2", stage: "6-12", name: "Lait infantile 2e âge", why: "À partir de 6 mois, si bébé boit du lait infantile.", query: "lait 2e âge", grocery: "lait 2ème âge", unit: "kg" },
  { id: "repas", stage: "6-12", name: "Bavoirs, cuillères souples, assiettes", why: "Pour la diversification alimentaire.", query: "bavoir cuillère bébé" },
  { id: "securite", stage: "6-12", name: "Barrières et cache-prises", why: "Avant qu'il ne se déplace à quatre pattes.", safety: "norme EN 1930 pour les barrières", query: "barrière sécurité bébé" },
  { id: "tasse", stage: "6-12", name: "Tasse d'apprentissage", why: "Pour apprendre à boire seul.", query: "tasse apprentissage bébé" },
  { id: "lait-croissance", stage: "12-24", name: "Lait de croissance", why: "De 1 à 3 ans, en remplacement du lait 2e âge.", query: "lait de croissance", grocery: "lait de croissance", unit: "kg" },
  { id: "siege-auto-2", stage: "12-24", name: "Siège auto suivant", why: "Quand bébé dépasse la taille ou le poids du premier siège.", category: "sieges-auto", safety: "règlement R129 (i-Size)", query: "siège auto i-Size 1 an" },
  { id: "chaussures", stage: "12-24", name: "Chaussures premiers pas", why: "Quand il commence à marcher dehors.", query: "chaussures premiers pas" },
  { id: "poussette-canne", stage: "12-24", name: "Poussette canne", why: "Légère et compacte pour les sorties.", category: "poussettes", safety: "norme EN 1888", query: "poussette canne" },
];

/**
 * Comparateurs de prix publics : recherche avec les seuls mots génériques de
 * l'essentiel (« poussette canne »), rien sur l'utilisateur ni sur le bébé.
 */
export const PRICE_SITES = [
  { name: "idealo", search: (q: string) => `https://www.idealo.fr/prechcat.html?q=${encodeURIComponent(q)}` },
  { name: "leDénicheur", search: (q: string) => `https://ledenicheur.fr/search?search=${encodeURIComponent(q)}` },
  { name: "Google Shopping", search: (q: string) => `https://www.google.com/search?udm=28&q=${encodeURIComponent(q)}` },
] as const;

export const priceLinks = (e: Pick<Essential, "query">) => PRICE_SITES.map((s) => ({ name: s.name, href: s.search(e.query) }));

/** Étape conseillée d'après l'âge en mois. */
export function stageForAge(months: number): EssentialStage {
  if (months < 6) return "naissance";
  if (months < 12) return "6-12";
  return "12-24";
}
