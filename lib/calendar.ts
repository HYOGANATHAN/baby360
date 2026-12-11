/** Calendrier, rappels et tâches — fonctions pures, testées (heure de Paris). */
import { addDays, parisDayKey } from "@/lib/time";

export const APPOINTMENT_KINDS = {
  medical: { label: "Médecin", tone: "bg-sky text-[#2f5d86]" },
  vaccination: { label: "Vaccination", tone: "bg-blush text-[#8a3a58]" },
  pmi: { label: "PMI", tone: "bg-lavender text-[#5b4791]" },
  daycare: { label: "Crèche / garde", tone: "bg-sand text-[#7a5a22]" },
  shopping: { label: "Achats", tone: "bg-sage-soft text-ink" },
  birthday: { label: "Anniversaire", tone: "bg-blush text-[#8a3a58]" },
  other: { label: "Autre", tone: "bg-muted text-ink" },
} as const;
export type AppointmentKind = keyof typeof APPOINTMENT_KINDS;
export const isAppointmentKind = (v: unknown): v is AppointmentKind => typeof v === "string" && v in APPOINTMENT_KINDS;

/** Rappels proposés : minutes avant le début. */
export const REMINDER_PRESETS = {
  "": "Pas de rappel",
  "60": "1 heure avant",
  "180": "3 heures avant",
  "1440": "La veille (24 h avant)",
  "10080": "Une semaine avant",
} as const;
export type ReminderPreset = keyof typeof REMINDER_PRESETS;

export function reminderAt(startsAt: Date, preset: string): Date | null {
  const minutes = Number(preset);
  if (!preset || !Number.isInteger(minutes) || minutes <= 0) return null;
  return new Date(startsAt.getTime() - minutes * 60_000);
}

/** Jours (AAAA-MM-JJ) de la grille d'un mois, semaines du lundi au dimanche. */
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // lundi = 0
  let day = addDays(first, -weekday);
  const weeks: string[][] = [];
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(day);
      day = addDays(day, 1);
    }
    weeks.push(week);
  } while (day.slice(0, 7) === month);
  return weeks;
}

/** Regroupe des éléments datés par jour de Paris. */
export function groupByParisDay<T>(items: T[], at: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = parisDayKey(new Date(at(item)));
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return map;
}

/** Tâches : non faites d'abord (en retard, puis par échéance), faites ensuite. */
export function sortTasks<T extends { due_on: string | null; done_at: string | null; created_at: string }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if (!a.done_at !== !b.done_at) return a.done_at ? 1 : -1;
    if (a.done_at && b.done_at) return b.done_at.localeCompare(a.done_at);
    if (a.due_on !== b.due_on) return a.due_on === null ? 1 : b.due_on === null ? -1 : a.due_on.localeCompare(b.due_on);
    return a.created_at.localeCompare(b.created_at);
  });
}

export function dueLabel(dueOn: string | null, todayKey: string): { label: string; late: boolean } | null {
  if (!dueOn) return null;
  if (dueOn < todayKey) return { label: "En retard", late: true };
  if (dueOn === todayKey) return { label: "Aujourd'hui", late: false };
  if (dueOn === addDays(todayKey, 1)) return { label: "Demain", late: false };
  return null;
}
