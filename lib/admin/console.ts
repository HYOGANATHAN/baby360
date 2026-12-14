/**
 * Console d'administration : types renvoyés par les fonctions SQL admin_*,
 * libellés des tables et conversion des valeurs saisies.
 */

export type AdminUser = {
  id: string;
  email: string | null;
  display_name: string | null;
  is_admin: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  blocked: boolean;
  household_id: string | null;
  household_name: string | null;
  role: string | null;
  household_members: number;
};

export type AdminColumn = {
  name: string;
  type: string;
  nullable: boolean;
  pk: boolean;
  masked: boolean;
  editable: boolean;
};

export type AdminTablePage = {
  table: string;
  pk: string[];
  columns: AdminColumn[];
  can_delete: boolean;
  total: number;
  rows: Record<string, unknown>[];
};

export const ADMIN_PAGE_SIZE = 25;

/** Libellés en français ; les tables absentes de la liste gardent leur nom technique. */
export const TABLE_LABELS: Record<string, { label: string; group: string }> = {
  profiles: { label: "Profils", group: "Comptes et foyers" },
  households: { label: "Foyers", group: "Comptes et foyers" },
  household_members: { label: "Membres des foyers", group: "Comptes et foyers" },
  household_invitations: { label: "Invitations", group: "Comptes et foyers" },
  audit_logs: { label: "Journal d'audit (lecture seule)", group: "Comptes et foyers" },
  babies: { label: "Bébés", group: "Suivi" },
  baby_events: { label: "Activités (repas, sommeil, couches…)", group: "Suivi" },
  growth_records: { label: "Mesures de croissance", group: "Suivi" },
  breast_milk_stocks: { label: "Lait maternel : contenants", group: "Suivi" },
  breast_milk_movements: { label: "Lait maternel : mouvements", group: "Suivi" },
  medical_records: { label: "Dossier de santé", group: "Santé et calendrier" },
  medical_documents: { label: "Documents médicaux", group: "Santé et calendrier" },
  appointments: { label: "Rendez-vous", group: "Santé et calendrier" },
  reminders: { label: "Rappels", group: "Santé et calendrier" },
  family_tasks: { label: "Tâches partagées", group: "Santé et calendrier" },
  inventories: { label: "Stocks", group: "Stocks et budget" },
  inventory_movements: { label: "Mouvements de stock", group: "Stocks et budget" },
  shopping_list_items: { label: "Liste de courses", group: "Stocks et budget" },
  expenses: { label: "Dépenses", group: "Stocks et budget" },
  budgets: { label: "Budgets mensuels", group: "Stocks et budget" },
  brands: { label: "Marques", group: "Catalogue" },
  retailers: { label: "Enseignes", group: "Catalogue" },
  product_categories: { label: "Catégories de produits", group: "Catalogue" },
  products: { label: "Produits", group: "Catalogue" },
  product_attributes: { label: "Caractéristiques des produits", group: "Catalogue" },
  product_offers: { label: "Offres", group: "Catalogue" },
  promotions: { label: "Promotions", group: "Catalogue" },
  favorites: { label: "Favoris (produits et promotions)", group: "Catalogue" },
  household_care_favorites: { label: "Lieux de soins favoris des foyers", group: "Santé et calendrier" },
  care_contacts: { label: "Soignants enregistrés par les foyers", group: "Santé et calendrier" },
  communes: { label: "Communes (données publiques)", group: "Annuaire de soins" },
  care_places: { label: "Pédiatres, PMI et urgences (données publiques)", group: "Annuaire de soins" },
  care_sources: { label: "Sources de l'annuaire", group: "Annuaire de soins" },
};

export const tableLabel = (table: string) => TABLE_LABELS[table]?.label ?? table;
export const tableGroup = (table: string) => TABLE_LABELS[table]?.group ?? "Autres";

/** Nom de table acceptable dans une URL (la base revérifie de toute façon). */
export const isTableName = (value: string) => /^[a-z_][a-z0-9_]{0,62}$/.test(value);

export const isJsonType = (type: string) => type === "jsonb" || type === "json" || type.endsWith("[]");
export const isBooleanType = (type: string) => type === "boolean";
export const isNumberType = (type: string) => /^(integer|bigint|smallint|numeric|real|double precision)/.test(type);

/** Valeur affichée dans un champ de saisie. */
export function toInputValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

/** Valeur courte pour le tableau. */
export function toCellText(value: unknown, max = 60): string {
  if (value === null || value === undefined) return "—";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Convertit une saisie texte en valeur JSON pour la base. Lève une erreur
 * lisible si le texte n'est pas acceptable pour le type de la colonne.
 */
export function fromInputValue(column: AdminColumn, raw: string): unknown {
  const text = raw.trim();
  if (text === "") {
    if (!column.nullable) throw new Error("Valeur obligatoire.");
    return null;
  }
  if (isJsonType(column.type)) {
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("JSON invalide.");
    }
  }
  if (isBooleanType(column.type)) {
    if (text !== "true" && text !== "false") throw new Error("Choisissez Oui ou Non.");
    return text === "true";
  }
  if (isNumberType(column.type)) {
    const n = Number(text.replace(",", "."));
    if (!Number.isFinite(n)) throw new Error("Nombre attendu.");
    return n;
  }
  return raw;
}

/** Clé primaire d'une ligne, au format attendu par admin_update_row / admin_delete_row. */
export const rowKey = (pk: string[], row: Record<string, unknown>) => Object.fromEntries(pk.map((k) => [k, row[k]]));

/** Messages d'erreur de la base, en clair. */
export function adminDbError(error: { code?: string; message?: string } | null): string {
  if (!error) return "L'opération a échoué. Réessayez.";
  switch (error.code) {
    case "42501":
      return "Action réservée aux administrateurs.";
    case "22023":
      return error.message ?? "Valeur refusée.";
    case "P0002":
      return error.message ?? "Élément introuvable.";
    case "23505":
      return "Cette valeur existe déjà (doublon refusé par la base).";
    case "23503":
      return "Élément lié introuvable, ou encore utilisé ailleurs.";
    case "23514":
    case "23502":
      return "Valeur refusée par les règles de la table. Vérifiez la saisie.";
    case "22P02":
    case "22007":
    case "22008":
      return "Format invalide pour l'une des valeurs (date, nombre ou identifiant).";
    default:
      return "L'opération a échoué. Réessayez.";
  }
}
