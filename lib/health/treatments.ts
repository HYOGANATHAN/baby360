import { z } from "zod";
import { addDays, formatDuration, parisDayKey, parisLocalToDate } from "@/lib/time";

/**
 * Traitements : un médicament donné sur plusieurs jours (vitamine D…), avec un
 * nombre de prises le matin, le midi et le soir. Chaque prise donnée est une
 * activité « medication » du suivi (data.treatment_id, data.slot).
 */

export const SLOTS = ["morning", "noon", "evening"] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABELS: Record<Slot, string> = { morning: "Matin", noon: "Midi", evening: "Soir" };
export const SLOT_DEFAULT_TIMES: Record<Slot, string> = { morning: "08:00", noon: "12:00", evening: "19:00" };
export const isSlot = (v: unknown): v is Slot => typeof v === "string" && (SLOTS as readonly string[]).includes(v);

/** Médicaments proposés en un geste (noms seuls : la dose reste celle de l'ordonnance). */
export const MEDICATION_PRESETS = ["Vitamine D", "Vitamine K", "Paracétamol", "Fer", "Probiotiques", "Sérum physiologique"] as const;

/** Une prise est « en retard » au-delà de ce délai après son heure. */
export const LATE_AFTER_MIN = 60;

export type Treatment = {
  id: string;
  name: string;
  dose: string | null;
  starts_on: string; // AAAA-MM-JJ
  ends_on: string | null;
  morning: number;
  noon: number;
  evening: number;
  morning_at: string; // « 08:00 » ou « 08:00:00 »
  noon_at: string;
  evening_at: string;
  /** Photo du médicament (bucket privé baby-photos), si elle a été prise. */
  photo_path?: string | null;
};

/** Rythme proposé à la création : une fois, deux fois, trois fois par jour, ou au détail. */
export const FREQUENCIES = {
  once: "1 fois par jour",
  twice: "2 fois par jour",
  thrice: "Matin, midi et soir",
  custom: "Autre",
} as const;
export type Frequency = keyof typeof FREQUENCIES;

/** Nombre de prises par moment pour un rythme (« once » : au moment choisi). */
export function slotsFor(frequency: Exclude<Frequency, "custom">, onceSlot: Slot = "morning"): Record<Slot, number> {
  if (frequency === "once") return { morning: 0, noon: 0, evening: 0, [onceSlot]: 1 };
  if (frequency === "twice") return { morning: 1, noon: 0, evening: 1 };
  return { morning: 1, noon: 1, evening: 1 };
}

/** Prise déjà donnée (activité medication reliée au traitement). */
export type GivenDose = { treatment_id: string; slot: Slot; started_at: string };

export type Dose = {
  treatment: Treatment;
  slot: Slot;
  /** Nombre de prises à ce moment (1 à 3). */
  count: number;
  day: string;
  at: Date;
  given: boolean;
};

const hhmm = (time: string) => time.slice(0, 5);
export const slotTime = (t: Treatment, slot: Slot) => hhmm(t[`${slot}_at`]);

export const isActiveOn = (t: Treatment, day: string) => t.starts_on <= day && (t.ends_on === null || t.ends_on >= day);

/** Prises prévues d'un traitement un jour donné, dans l'ordre de la journée. */
export function dosesOn(t: Treatment, day: string, given: GivenDose[] = []): Dose[] {
  if (!isActiveOn(t, day)) return [];
  return SLOTS.filter((slot) => t[slot] > 0).map((slot) => ({
    treatment: t,
    slot,
    count: t[slot],
    day,
    at: parisLocalToDate(`${day}T${slotTime(t, slot)}`)!,
    given: given.some((g) => g.treatment_id === t.id && g.slot === slot && parisDayKey(new Date(g.started_at)) === day),
  }));
}

export type MedicationPlan = {
  /** Prises d'aujourd'hui, données ou non. */
  today: Dose[];
  /** Prises d'aujourd'hui dont l'heure est passée et qui ne sont pas notées. */
  toGive: Dose[];
  /** Prochaine prise à venir (aujourd'hui ou plus tard), s'il y en a une. */
  next: Dose | null;
};

/** Synthèse des traitements : ce qui reste à donner aujourd'hui et la prochaine prise. */
export function medicationPlan(treatments: Treatment[], given: GivenDose[], now: Date): MedicationPlan {
  const todayKey = parisDayKey(now);
  const byTime = (a: Dose, b: Dose) => a.at.getTime() - b.at.getTime() || a.treatment.name.localeCompare(b.treatment.name, "fr");
  const today = treatments.flatMap((t) => dosesOn(t, todayKey, given)).sort(byTime);
  const toGive = today.filter((d) => !d.given && d.at <= now);
  let next: Dose | null = today.find((d) => !d.given && d.at > now) ?? null;
  // Sinon : premier jour à venir où un traitement a une prise (un traitement peut commencer plus tard).
  for (let i = 1; !next && i <= 31; i++) {
    const day = addDays(todayKey, i);
    next = treatments.flatMap((t) => dosesOn(t, day)).sort(byTime)[0] ?? null;
  }
  return { today, toGive, next };
}

/** « dans 3 h 20 », « dans 12 min », « dans 2 j ». */
export function formatIn(target: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60_000));
  if (minutes < 1) return "maintenant";
  if (minutes < 48 * 60) return `dans ${formatDuration(minutes)}`;
  return `dans ${Math.round(minutes / (24 * 60))} j`;
}

/** « Vitamine D (×2) » quand plusieurs prises au même moment. */
export const doseLabel = (d: Dose) => `${d.treatment.name}${d.count > 1 ? ` (×${d.count})` : ""}`;

/** « Matin, soir » ou « Matin ×2, midi, soir ». */
/** Prise que « Donné » note : la première de la journée pas encore donnée (en retard d'abord, puis la suivante). */
export function doseToGive(t: Treatment, given: GivenDose[], now: Date): Dose | null {
  return dosesOn(t, parisDayKey(now), given).find((d) => !d.given) ?? null;
}

/** Raccourci de l'accueil : un médicament en cours aujourd'hui et la prise que « Donné » notera (null : tout est donné). */
export type MedicationShortcut = { treatment: Treatment; slot: Slot | null; time: string | null; late: boolean };

/** Médicaments en cours aujourd'hui, ceux qui restent à donner en premier. */
export function medicationShortcuts(treatments: Treatment[], given: GivenDose[], now: Date): MedicationShortcut[] {
  return treatments
    .filter((t) => isActiveOn(t, parisDayKey(now)) && SLOTS.some((s) => t[s] > 0))
    .map((t) => {
      const d = doseToGive(t, given, now);
      return { treatment: t, slot: d?.slot ?? null, time: d ? slotTime(t, d.slot) : null, late: !!d && now.getTime() - d.at.getTime() > LATE_AFTER_MIN * 60_000 };
    })
    .sort((a, b) => Number(a.slot === null) - Number(b.slot === null));
}

/** « 2 fois par jour » : nombre de moments utilisés. */
export function rhythmLabel(t: Treatment): string {
  const n = SLOTS.filter((s) => t[s] > 0).length;
  return `${n} fois par jour`;
}

/** « Matin 08:00 · Soir 19:00 (×2) » */
export function slotTimesLabel(t: Treatment): string {
  return SLOTS.filter((s) => t[s] > 0)
    .map((s) => `${SLOT_LABELS[s]} ${slotTime(t, s)}${t[s] > 1 ? ` (×${t[s]})` : ""}`)
    .join(" · ");
}

export function scheduleLabel(t: Treatment): string {
  const parts = SLOTS.filter((s) => t[s] > 0).map((s) => `${SLOT_LABELS[s].toLowerCase()}${t[s] > 1 ? ` ×${t[s]}` : ""}`);
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const count = z.coerce.number().int("Nombre entier.").min(0).max(3, "3 prises au plus.");
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Heure invalide.");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");

export const treatmentSchema = z
  .object({
    name: z.string().trim().min(1, "Indiquez le médicament.").max(80, "80 caractères au plus."),
    dose: z.string().trim().max(40, "40 caractères au plus.").optional().transform((v) => v || null),
    starts_on: day,
    ends_on: z.union([day, z.literal("")]).optional().transform((v) => v || null),
    morning: count,
    noon: count,
    evening: count,
    morning_at: time.default(SLOT_DEFAULT_TIMES.morning),
    noon_at: time.default(SLOT_DEFAULT_TIMES.noon),
    evening_at: time.default(SLOT_DEFAULT_TIMES.evening),
  })
  .superRefine((v, ctx) => {
    if (v.morning + v.noon + v.evening === 0) ctx.addIssue({ code: "custom", path: ["morning"], message: "Choisissez au moins une prise (matin, midi ou soir)." });
    if (v.ends_on && v.ends_on < v.starts_on) ctx.addIssue({ code: "custom", path: ["ends_on"], message: "La fin est avant le début." });
    if (v.ends_on && v.ends_on > addDays(v.starts_on, 730)) ctx.addIssue({ code: "custom", path: ["ends_on"], message: "Deux ans au plus." });
    // Ordre vérifié seulement entre les moments utilisés (comme la contrainte SQL)
    const used = SLOTS.filter((s) => v[s] > 0).map((s) => hhmm(v[`${s}_at`]));
    if (used.some((t, i) => i > 0 && t <= used[i - 1]))
      ctx.addIssue({ code: "custom", path: ["noon_at"], message: "Les heures doivent se suivre : matin, puis midi, puis soir." });
  });
