import { addDays, parisDayKey, startOfParisDay } from "@/lib/time";
import { type BabyEventLike, isRunning } from "./events";

export type DayStats = {
  day: string;
  bottleMl: number;
  bottles: number;
  breastfeeds: number;
  breastfeedMin: number;
  feeds: number;
  sleepMin: number;
  diapers: number;
  wet: number;
  dirty: number;
  mixed: number;
};

export const PERIODS = { jour: 1, semaine: 7, mois: 30 } as const;
export type Period = keyof typeof PERIODS;
export const isPeriod = (value: unknown): value is Period => typeof value === "string" && value in PERIODS;

/** Les N derniers jours (calendrier de Paris), du plus ancien au plus récent. */
export function periodDays(period: Period, todayKey: string): string[] {
  const n = PERIODS[period];
  return Array.from({ length: n }, (_, i) => addDays(todayKey, i - (n - 1)));
}

const emptyDay = (day: string): DayStats => ({
  day,
  bottleMl: 0,
  bottles: 0,
  breastfeeds: 0,
  breastfeedMin: 0,
  feeds: 0,
  sleepMin: 0,
  diapers: 0,
  wet: 0,
  dirty: 0,
  mixed: 0,
});

/**
 * Agrégats par jour. Un sommeil qui passe minuit est réparti sur les deux
 * jours ; un sommeil en cours compte jusqu'à maintenant.
 */
export function dailyStats(events: BabyEventLike[], days: string[], now: Date = new Date()): DayStats[] {
  const byDay = new Map(days.map((day) => [day, emptyDay(day)]));
  const bounds = days.map((day) => ({
    day,
    start: startOfParisDay(day).getTime(),
    end: startOfParisDay(addDays(day, 1)).getTime(),
  }));

  for (const event of events) {
    if (event.type === "sleep") {
      const start = new Date(event.started_at).getTime();
      const end = event.ended_at ? new Date(event.ended_at).getTime() : now.getTime();
      for (const b of bounds) {
        const overlap = Math.min(end, b.end) - Math.max(start, b.start);
        if (overlap > 0) byDay.get(b.day)!.sleepMin += overlap / 60_000;
      }
      continue;
    }
    const stats = byDay.get(parisDayKey(new Date(event.started_at)));
    if (!stats) continue;
    const d = event.data;
    switch (event.type) {
      case "bottle":
        if (isRunning(event)) break; // biberon en cours : compté une fois terminé
        stats.bottles += 1;
        stats.feeds += 1;
        stats.bottleMl += Number(d.volume_ml) || 0;
        break;
      case "breastfeeding":
        stats.breastfeeds += 1;
        stats.feeds += 1;
        stats.breastfeedMin += (Number(d.left_min) || 0) + (Number(d.right_min) || 0);
        break;
      case "diaper":
        stats.diapers += 1;
        if (d.kind === "wet" || d.kind === "dirty" || d.kind === "mixed") stats[d.kind] += 1;
        break;
    }
  }
  return days.map((day) => {
    const s = byDay.get(day)!;
    return { ...s, sleepMin: Math.round(s.sleepMin) };
  });
}

export type PeriodTotals = {
  days: number;
  bottleMlPerDay: number;
  feedsPerDay: number;
  sleepMinPerDay: number;
  diapersPerDay: number;
};

/** Moyennes par jour sur la période (jours entiers seulement : aujourd'hui exclu s'il y a plusieurs jours). */
export function periodAverages(stats: DayStats[], todayKey: string): PeriodTotals {
  const complete = stats.length > 1 ? stats.filter((s) => s.day !== todayKey) : stats;
  const n = Math.max(1, complete.length);
  const sum = (key: keyof Omit<DayStats, "day">) => complete.reduce((acc, s) => acc + s[key], 0);
  const round = (v: number) => Math.round(v * 10) / 10;
  return {
    days: complete.length,
    bottleMlPerDay: Math.round(sum("bottleMl") / n),
    feedsPerDay: round(sum("feeds") / n),
    sleepMinPerDay: Math.round(sum("sleepMin") / n),
    diapersPerDay: round(sum("diapers") / n),
  };
}

/** Dernier repas (biberon ou tétée), le plus récent par heure de début. */
export function lastFeed<T extends BabyEventLike>(events: T[]): T | null {
  return (
    events
      .filter((e) => e.type === "bottle" || e.type === "breastfeeding")
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0] ?? null
  );
}
