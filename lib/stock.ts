/**
 * Stocks — fonctions pures, testées. La base donne le restant et la
 * consommation des 14 derniers jours (vue inventory_levels) ; l'autonomie et
 * l'état sont calculés ici pour gérer « Estimation indisponible ».
 */

export const STOCK_CATEGORIES = {
  diapers: { label: "Couches", unit: "couches" },
  wipes: { label: "Lingettes", unit: "lingettes" },
  hygiene: { label: "Hygiène", unit: "unités" },
  formula: { label: "Lait infantile", unit: "boîtes" },
} as const;
export type StockCategory = keyof typeof STOCK_CATEGORIES;

export type StockLevel = { remaining: number; consumed_14d: number; first_movement_at: string | null };
export type StockStatus = "ok" | "warn" | "low" | "empty" | "unknown";

const DAY = 86_400_000;
/** Seuils d'alerte, en jours d'autonomie. */
export const LOW_DAYS = 3;
export const WARN_DAYS = 7;

/** Jours observés pour la moyenne : depuis le premier mouvement, 14 au plus, 1 au moins. */
export function observedDays(firstMovementAt: string | null, now: Date): number {
  if (!firstMovementAt) return 1;
  const days = (now.getTime() - new Date(firstMovementAt).getTime()) / DAY;
  return Math.min(14, Math.max(1, days));
}

/** Consommation moyenne par jour ; null sans consommation récente. */
export function dailyUse(level: StockLevel, now: Date): number | null {
  if (level.consumed_14d <= 0) return null;
  return level.consumed_14d / observedDays(level.first_movement_at, now);
}

/** Jours d'autonomie (arrondis à l'inférieur) ; null si non estimable. */
export function autonomyDays(level: StockLevel, now: Date): number | null {
  if (level.remaining <= 0) return 0;
  const perDay = dailyUse(level, now);
  return perDay === null ? null : Math.floor(level.remaining / perDay);
}

export function stockStatus(level: StockLevel, now: Date): StockStatus {
  if (level.remaining <= 0) return "empty";
  const days = autonomyDays(level, now);
  if (days === null) return "unknown";
  if (days < LOW_DAYS) return "low";
  if (days < WARN_DAYS) return "warn";
  return "ok";
}

export const needsAlert = (status: StockStatus) => status === "low" || status === "empty" || status === "warn";

export const STATUS_LABEL: Record<StockStatus, string> = {
  ok: "Stock suffisant",
  warn: "À racheter bientôt",
  low: "Stock bas",
  empty: "Stock épuisé",
  unknown: "Estimation indisponible",
};

export function autonomyLabel(level: StockLevel, now: Date): string {
  if (level.remaining <= 0) return "À racheter, ou à recompter";
  const days = autonomyDays(level, now);
  if (days === null) return "Autonomie non estimable : aucune consommation ces 14 derniers jours";
  if (days === 0) return "Moins d'un jour";
  return days === 1 ? "Environ 1 jour" : `Environ ${days} jours`;
}

/** « 3 », « 2,5 » — quantités françaises. */
export const formatQuantity = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** Libellé proposé pour la liste de courses : « Couches T3 », sinon le nom du stock. */
export function shoppingLabel(stock: { name: string; category: string; size_label: string | null }): string {
  return stock.category === "diapers" && stock.size_label && !stock.name.includes(stock.size_label)
    ? `${stock.name} (${stock.size_label})`
    : stock.name;
}

/** Unité accordée : « 1 boîte », « 2 boîtes » (unités au pluriel en « s »). */
export function unitFor(n: number, unit: string): string {
  return Math.abs(n) < 2 && /[^s]s$/.test(unit) ? unit.slice(0, -1) : unit;
}
