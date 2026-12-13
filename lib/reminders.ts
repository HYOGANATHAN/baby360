import { addDays, formatDate } from "@/lib/time";

/** Rappels calculés (rien n'est enregistré) sur les dates des boîtes de lait en poudre, affichés sur la carte du stock. */

/** Une boîte de lait en poudre ouverte se garde en général un mois (vérifier l'indication de la boîte). */
export const OPENED_FORMULA_DAYS = 30;
/** Rappel avant la date de péremption. */
export const EXPIRY_WARN_DAYS = 7;
/** Rappel avant la fin d'une boîte ouverte. */
export const OPENED_WARN_DAYS = 5;

export type ImportantTone = "alert" | "warn" | "info";
export type ImportantReminder = { id: string; tone: ImportantTone; title: string; detail: string; href: string };

/** Nombre de jours de `from` à `to` (AAAA-MM-JJ). */
export function daysBetween(from: string, to: string): number {
  const ms = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** « aujourd'hui », « demain », « dans 3 jours » */
function relative(days: number): string {
  if (days === 0) return "aujourd'hui";
  if (days === 1) return "demain";
  return `dans ${days} jours`;
}

export type DatedStock = { inventory_id: string; name: string; expires_on: string | null; opened_on: string | null };

/** Boîtes périmées ou bientôt, boîtes ouvertes depuis trop longtemps. */
export function stockDateReminders(stocks: DatedStock[], today: string): ImportantReminder[] {
  const out: ImportantReminder[] = [];
  for (const s of stocks) {
    if (s.expires_on) {
      const left = daysBetween(today, s.expires_on);
      if (left < 0) {
        out.push({ id: `exp-${s.inventory_id}`, tone: "alert", title: s.name, detail: `Périmé depuis le ${formatDate(s.expires_on)} : ne plus l'utiliser.`, href: "/stocks" });
      } else if (left <= EXPIRY_WARN_DAYS) {
        out.push({ id: `exp-${s.inventory_id}`, tone: "warn", title: s.name, detail: `Périme le ${formatDate(s.expires_on)} (${relative(left)}).`, href: "/stocks" });
      }
    }
    if (s.opened_on) {
      const limit = addDays(s.opened_on, OPENED_FORMULA_DAYS);
      const left = daysBetween(today, limit);
      if (left < 0) {
        out.push({
          id: `open-${s.inventory_id}`,
          tone: "alert",
          title: s.name,
          detail: `Boîte ouverte le ${formatDate(s.opened_on)}, il y a plus de ${OPENED_FORMULA_DAYS} jours : à remplacer.`,
          href: "/stocks",
        });
      } else if (left <= OPENED_WARN_DAYS) {
        out.push({
          id: `open-${s.inventory_id}`,
          tone: "warn",
          title: s.name,
          detail: `Boîte ouverte le ${formatDate(s.opened_on)} : à finir avant le ${formatDate(limit)} (${relative(left)}).`,
          href: "/stocks",
        });
      }
    }
  }
  return out;
}
