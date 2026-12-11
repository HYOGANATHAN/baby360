/**
 * Prochain repas et prochain change : estimation d'après le rythme du bébé
 * (écart médian entre ses derniers repas ou changes), sinon d'après un rythme
 * courant pour son âge. Simple repère d'organisation, pas un avis médical :
 * on nourrit un bébé à la demande.
 */
import type { BabyEventLike } from "@/lib/tracking/events";

const MIN = 60_000;

/** Écarts proposés dans le profil bébé (minutes) ; vide = automatique. Bornes de la base : 60 à 360. */
export const INTERVAL_CHOICES = [60, 90, 120, 150, 180, 210, 240, 270, 300, 360] as const;

export type RhythmSource = "reglage" | "habitudes" | "age";

export type Rhythm = {
  /** Écart retenu entre deux repas (ou deux changes), en minutes. */
  intervalMin: number;
  /** « reglage » : choisi dans le profil ; « habitudes » : ses derniers événements ; « age » : repère selon l'âge. */
  source: RhythmSource;
  /** Heure prévue du prochain, ou null s'il n'y a encore aucun événement. */
  next: Date | null;
};

/** Repère par âge pour l'écart entre deux repas (minutes). */
export function feedIntervalForAge(ageDays: number): number {
  if (ageDays < 30) return 150; // 2 h 30
  if (ageDays < 90) return 180; // 3 h
  if (ageDays < 180) return 210; // 3 h 30
  return 240; // 4 h
}

/** Repère pour l'écart entre deux changes (minutes). */
export function diaperIntervalForAge(ageDays: number): number {
  return ageDays < 30 ? 150 : 180;
}

/**
 * Écart médian entre événements successifs, en minutes, arrondi au quart d'heure.
 * Les longues pauses (nuit) et les événements rapprochés (repas en deux fois)
 * sont ignorés ; il faut au moins 3 écarts pour parler d'habitude.
 */
export function medianGapMin(times: Date[], { minGap, maxGap }: { minGap: number; maxGap: number }): number | null {
  const sorted = [...times].map((t) => t.getTime()).sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = (sorted[i] - sorted[i - 1]) / MIN;
    if (gap >= minGap && gap <= maxGap) gaps.push(gap);
  }
  if (gaps.length < 3) return null;
  gaps.sort((a, b) => a - b);
  const mid = Math.floor(gaps.length / 2);
  const median = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
  return Math.round(median / 15) * 15;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rhythm(times: Date[], fallback: number, bounds: { minGap: number; maxGap: number }, fixed?: number | null): Rhythm {
  const last = times.length ? Math.max(...times.map((t) => t.getTime())) : null;
  const at = (intervalMin: number) => (last === null ? null : new Date(last + intervalMin * MIN));
  if (fixed) return { intervalMin: fixed, source: "reglage", next: at(fixed) };
  const habit = medianGapMin(times, bounds);
  const intervalMin = habit === null ? fallback : clamp(habit, 90, 300);
  return { intervalMin, source: habit === null ? "age" : "habitudes", next: at(intervalMin) };
}

const isFeed = (e: BabyEventLike) => e.type === "bottle" || e.type === "breastfeeding";

/** Prochain repas : écart réglé dans le profil, sinon habituel entre les débuts de repas (tétées terminées et biberons). */
export function nextFeed(events: BabyEventLike[], ageDays: number, fixedMin?: number | null): Rhythm {
  const times = events.filter((e) => isFeed(e) && (e.type === "bottle" || e.ended_at !== null)).map((e) => new Date(e.started_at));
  return rhythm(times, feedIntervalForAge(ageDays), { minGap: 45, maxGap: 360 }, fixedMin);
}

/** Prochain change : écart réglé dans le profil, sinon habituel entre deux couches. */
export function nextDiaper(events: BabyEventLike[], ageDays: number, fixedMin?: number | null): Rhythm {
  const times = events.filter((e) => e.type === "diaper").map((e) => new Date(e.started_at));
  return rhythm(times, diaperIntervalForAge(ageDays), { minGap: 30, maxGap: 360 }, fixedMin);
}
