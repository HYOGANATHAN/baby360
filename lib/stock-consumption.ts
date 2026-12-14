/**
 * Consommation de couches et de lait infantile (fonction pure, testée), d'après
 * le suivi : chaque change de couche et chaque biberon de lait infantile noté.
 * Moyenne par jour sur les 30 derniers jours (ou depuis la première saisie s'il
 * y en a moins), rapportée à 7 jours et à un mois (30 jours).
 */
import { DAY_MS, addDays, parisDayKey } from "@/lib/time";

export const CONSUMPTION_WINDOW_DAYS = 30;

export type ConsumptionEvent = { type: string; started_at: string; data: Record<string, unknown> | null };
export type Consumption = { perDay: number; perWeek: number; perMonth: number; last7: number; days: number; total: number };

function summarize(points: { day: string; amount: number }[], todayKey: string): Consumption | null {
  if (points.length === 0) return null;
  const from = addDays(todayKey, -(CONSUMPTION_WINDOW_DAYS - 1));
  const inWindow = points.filter((p) => p.day >= from && p.day <= todayKey);
  if (inWindow.length === 0) return null;
  const first = inWindow.reduce((m, p) => (p.day < m ? p.day : m), todayKey);
  // Jours observés, aujourd'hui compris (au moins 1)
  const days = Math.max(1, Math.round((Date.parse(`${todayKey}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / DAY_MS) + 1);
  const total = inWindow.reduce((s, p) => s + p.amount, 0);
  const last7From = addDays(todayKey, -6);
  const perDay = total / days;
  return {
    perDay,
    perWeek: perDay * 7,
    perMonth: perDay * 30,
    last7: inWindow.filter((p) => p.day >= last7From).reduce((s, p) => s + p.amount, 0),
    days,
    total,
  };
}

/** Lait infantile d'un biberon terminé (ml), sinon null : en cours, lait maternel ou autre. */
export function formulaMl(e: ConsumptionEvent): number | null {
  if (e.type !== "bottle") return null;
  const d = e.data ?? {};
  const milk = (d.milk_type as string | undefined) ?? "formula";
  const ml = typeof d.volume_ml === "number" ? d.volume_ml : null;
  return milk === "formula" && ml !== null && ml > 0 ? ml : null;
}

export function consumption(events: ConsumptionEvent[], now: Date): { diapers: Consumption | null; formulaMl: Consumption | null } {
  const todayKey = parisDayKey(now);
  const day = (e: ConsumptionEvent) => parisDayKey(new Date(e.started_at));
  return {
    diapers: summarize(events.filter((e) => e.type === "diaper").map((e) => ({ day: day(e), amount: 1 })), todayKey),
    formulaMl: summarize(
      events.flatMap((e) => {
        const ml = formulaMl(e);
        return ml === null ? [] : [{ day: day(e), amount: ml }];
      }),
      todayKey,
    ),
  };
}
