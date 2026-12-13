/**
 * Courbes de croissance « comme sur le carnet de santé » : zones de référence de l'OMS
 * (3e–97e et 15e–85e percentiles, médiane) et mesures du bébé selon son âge.
 * Méthode LMS : valeur = M·(1 + L·S·z)^(1/L) ; z = ((x/M)^L − 1) / (L·S).
 */
import { formatAge } from "@/lib/baby/age";
import { WHO_LMS, WHO_STEP_DAYS } from "./who-lms";

export type GrowthMeasure = "weight" | "length" | "head";
export type Sex = "male" | "female";
type Lms = readonly [number, number, number];

export const DAYS_PER_MONTH = 30.4375;
const MAX_REFERENCE_DAYS = (WHO_LMS.weight.male.length - 1) * WHO_STEP_DAYS;
/** Un bébé né au moins 3 semaines avant le terme : âge corrigé jusqu'à 2 ans. */
const PREMATURE_MIN_DAYS = 21;
const CORRECTED_UNTIL_DAYS = 730;

const Z = { p3: -1.880794, p15: -1.036433, p50: 0, p85: 1.036433, p97: 1.880794 } as const;

const dayNumber = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** Valeurs L, M, S à un âge donné (interpolées), ou null hors de 0–5 ans. */
export function lmsAt(measure: GrowthMeasure, sex: Sex, ageDays: number): Lms | null {
  if (!Number.isFinite(ageDays) || ageDays < 0 || ageDays > MAX_REFERENCE_DAYS) return null;
  const table = WHO_LMS[measure][sex];
  const i = Math.min(Math.floor(ageDays / WHO_STEP_DAYS), table.length - 2);
  const t = (ageDays - i * WHO_STEP_DAYS) / WHO_STEP_DAYS;
  const [a, b] = [table[i], table[i + 1]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function valueAtZ([l, m, s]: Lms, z: number): number {
  return l === 0 ? m * Math.exp(s * z) : m * Math.pow(1 + l * s * z, 1 / l);
}

export function zScore([l, m, s]: Lms, value: number): number {
  return l === 0 ? Math.log(value / m) / s : (Math.pow(value / m, l) - 1) / (l * s);
}

/** Fonction de répartition de la loi normale (Abramowitz et Stegun 7.1.26). */
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** « 1er percentile », « 45e percentile », « sous le 1er percentile », « au-delà du 99e percentile ». */
export function percentileLabel(z: number): string {
  const p = normalCdf(z) * 100;
  if (p < 1) return "sous le 1er percentile";
  if (p > 99) return "au-delà du 99e percentile";
  const rounded = Math.round(p);
  return rounded === 1 ? "1er percentile" : `${rounded}e percentile`;
}

/** Décalage (en jours) de l'âge corrigé d'un bébé né avant terme, 0 sinon. */
export function prematureOffsetDays(birthDate: string, dueDate: string | null): number {
  if (!dueDate) return 0;
  const offset = dayNumber(dueDate) - dayNumber(birthDate);
  return offset >= PREMATURE_MIN_DAYS ? offset : 0;
}

/** Âge retenu pour les courbes : âge corrigé jusqu'à 2 ans pour un bébé né avant terme. */
export function growthAgeDays(birthDate: string, dayKey: string, offsetDays: number): number {
  const age = dayNumber(dayKey) - dayNumber(birthDate);
  if (offsetDays === 0) return age;
  const corrected = age - offsetDays;
  return corrected < CORRECTED_UNTIL_DAYS ? corrected : age;
}

export type GrowthPoint = { day: string; value: number };

export type CurveRow = {
  age: number; // en mois
  outer?: [number, number];
  inner?: [number, number];
  p50?: number;
  baby?: number;
};

export type MeasureRow = { day: string; ageLabel: string; value: number; percentile: string | null };

export type GrowthCurve = {
  rows: CurveRow[];
  measures: MeasureRow[];
  xMin: number; // négatif pour les mesures d'un prématuré avant le terme
  xMax: number;
  hasReference: boolean;
};

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

function referenceAt(measure: GrowthMeasure, sex: Sex | null, ageDays: number, digits: number): Omit<CurveRow, "age"> {
  if (!sex) return {};
  const lms = lmsAt(measure, sex, ageDays);
  if (!lms) return {};
  const v = (z: number) => round(valueAtZ(lms, z), digits);
  return { outer: [v(Z.p3), v(Z.p97)], inner: [v(Z.p15), v(Z.p85)], p50: v(Z.p50) };
}

/** Courbe d'une mesure : zones de référence tous les demi-mois et points du bébé à leur âge exact. */
export function growthCurve(options: {
  measure: GrowthMeasure;
  sex: Sex | null;
  birthDate: string;
  dueDate: string | null;
  points: GrowthPoint[];
  todayKey: string;
}): GrowthCurve {
  const { measure, sex, birthDate, dueDate, points, todayKey } = options;
  const digits = measure === "weight" ? 2 : 1;
  const offset = prematureOffsetDays(birthDate, dueDate);
  const ageOf = (day: string) => growthAgeDays(birthDate, day, offset);

  const babyPoints = [...points]
    .filter((p) => Number.isFinite(p.value) && dayNumber(p.day) >= dayNumber(birthDate))
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((p) => ({ ...p, ageDays: ageOf(p.day) }));

  const lastAgeMonths = Math.max(ageOf(todayKey), ...babyPoints.map((p) => p.ageDays)) / DAYS_PER_MONTH;
  const xMax = Math.min(60, Math.max(6, Math.ceil((lastAgeMonths + 1) / 3) * 3));

  const byAge = new Map<number, CurveRow>();
  if (sex) {
    for (let half = 0; half <= xMax * 2; half++) {
      const age = half / 2;
      byAge.set(age, { age, ...referenceAt(measure, sex, age * DAYS_PER_MONTH, digits) });
    }
  }
  for (const p of babyPoints) {
    const age = round(p.ageDays / DAYS_PER_MONTH, 3);
    byAge.set(age, { ...(byAge.get(age) ?? { age, ...referenceAt(measure, sex, p.ageDays, digits) }), baby: p.value });
  }
  const rows = [...byAge.values()].sort((a, b) => a.age - b.age);

  const measures = babyPoints.map((p) => {
    const lms = sex ? lmsAt(measure, sex, p.ageDays) : null;
    const corrected = p.ageDays !== dayNumber(p.day) - dayNumber(birthDate);
    const ageLabel =
      p.day === birthDate
        ? "Naissance"
        : !corrected
          ? formatAge(birthDate, p.day)
          : p.ageDays <= 0
            ? "Avant le terme"
            : `${formatCorrected(p.ageDays)} (âge corrigé)`;
    return { day: p.day, ageLabel, value: p.value, percentile: lms ? percentileLabel(zScore(lms, p.value)) : null };
  });

  const xMin = Math.min(0, Math.floor(Math.min(0, ...babyPoints.map((p) => p.ageDays)) / DAYS_PER_MONTH));
  return { rows, measures, xMin, xMax, hasReference: sex !== null };
}

/** Âge corrigé en toutes lettres, à partir d'un nombre de jours (positif). */
function formatCorrected(days: number): string {
  const end = new Date(Date.UTC(2000, 0, 1) + days * 86_400_000).toISOString().slice(0, 10);
  return formatAge("2000-01-01", end);
}
