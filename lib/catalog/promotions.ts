/**
 * Promotions — fonctions pures, testées. La base masque déjà aux parents les
 * promotions hors période (RLS, date du serveur) ; l'interface refait le
 * contrôle avec la date de Paris pour la nuit de bascule.
 */
import { formatDate } from "@/lib/time";

export const PROMO_CATEGORIES = {
  diapers: "Couches",
  wipes: "Lingettes",
  hygiene: "Hygiène",
  strollers: "Poussettes",
  equipment: "Équipement",
  clothing: "Vêtements",
  toys: "Jouets",
} as const;
export type PromoCategory = keyof typeof PROMO_CATEGORIES;
export const isPromoCategory = (v: unknown): v is PromoCategory => typeof v === "string" && v in PROMO_CATEGORIES;

export const PROMO_SORTS = { fin: "Fin la plus proche", reduction: "Plus forte réduction" } as const;
export type PromoSort = keyof typeof PROMO_SORTS;
export const isPromoSort = (v: unknown): v is PromoSort => v === "fin" || v === "reduction";

type PromoLike = { starts_on: string; ends_on: string; discount_pct: number | null; title: string };

export const isCurrent = (p: Pick<PromoLike, "starts_on" | "ends_on">, todayKey: string) =>
  p.starts_on <= todayKey && todayKey <= p.ends_on;

/** Nombre de jours restants, 0 le dernier jour. */
export function daysLeft(endsOn: string, todayKey: string): number {
  const utc = (k: string) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.max(0, Math.round((utc(endsOn) - utc(todayKey)) / 86_400_000));
}

/** « Dernier jour », « Plus que 3 jours », « Jusqu'au 24 décembre 2026 ». */
export function expiryLabel(endsOn: string, todayKey: string): string {
  const n = daysLeft(endsOn, todayKey);
  if (n === 0) return "Dernier jour";
  if (n === 1) return "Se termine demain";
  if (n <= 7) return `Plus que ${n} jours`;
  return `Jusqu'au ${formatDate(endsOn)}`;
}

export function sortPromotions<P extends PromoLike>(list: P[], sort: PromoSort): P[] {
  return [...list].sort((a, b) =>
    sort === "fin"
      ? a.ends_on.localeCompare(b.ends_on) || a.title.localeCompare(b.title, "fr")
      : (b.discount_pct ?? 0) - (a.discount_pct ?? 0) || a.ends_on.localeCompare(b.ends_on),
  );
}

/** « −25 % » (le serveur calcule discount_pct). */
export const formatDiscount = (pct: number | null) =>
  pct === null ? "" : `−${Math.round(pct).toLocaleString("fr-FR")} %`;
