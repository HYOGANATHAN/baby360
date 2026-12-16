import { SLOT_LABELS, isSlot } from "@/lib/health/treatments";
import { formatDuration, parisDayKey } from "@/lib/time";
import { type Prise, prisesTotal, readPrises } from "./prises";

/** Les 10 types d'activités — mêmes valeurs et mêmes bornes que la contrainte SQL baby_event_data_is_valid. */
export const EVENT_TYPES = [
  "bottle",
  "breastfeeding",
  "pumping",
  "sleep",
  "diaper",
  "temperature",
  "bath",
  "solid_food",
  "medication",
  "note",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_META: Record<EventType, { label: string; short: string; tone: string; feminine?: boolean }> = {
  bottle: { label: "Biberon", short: "Biberon", tone: "sky" },
  breastfeeding: { label: "Tétée", short: "Tétée", tone: "blush", feminine: true },
  pumping: { label: "Tirage", short: "Tirage", tone: "blush" },
  sleep: { label: "Sommeil", short: "Sommeil", tone: "lavender" },
  diaper: { label: "Couche", short: "Couche", tone: "sand", feminine: true },
  temperature: { label: "Température", short: "Temp.", tone: "low", feminine: true },
  bath: { label: "Bain", short: "Bain", tone: "sky" },
  solid_food: { label: "Diversification", short: "Repas", tone: "sand", feminine: true },
  medication: { label: "Médicament", short: "Médic.", tone: "lavender" },
  note: { label: "Note", short: "Note", tone: "sage", feminine: true },
};

/** « Biberon enregistré. », « Couche enregistrée. » */
export const savedMessage = (type: EventType) => `${EVENT_META[type].label} enregistré${EVENT_META[type].feminine ? "e" : ""}.`;

/** Types qui peuvent se lancer en chronomètre partagé entre les parents. */
export const TIMER_TYPES = ["breastfeeding", "sleep", "bottle"] as const;
export type TimerType = (typeof TIMER_TYPES)[number];
export const isTimerType = (type: string): type is TimerType => (TIMER_TYPES as readonly string[]).includes(type);

/** « 1er », « 2e », « 3e »… */
export const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);

/**
 * Rang de chaque biberon dans sa journée (heure de Paris, à partir de minuit) :
 * 1er biberon, 2e biberon… quel que soit le parent qui l'a saisi, chronomètre en cours compris.
 */
export function bottleRanks(events: ReadonlyArray<{ id: string; type: string; started_at: string }>): Record<string, number> {
  const bottles = events.filter((e) => e.type === "bottle").sort((a, b) => a.started_at.localeCompare(b.started_at) || a.id.localeCompare(b.id));
  const perDay = new Map<string, number>();
  const ranks: Record<string, number> = {};
  for (const b of bottles) {
    const day = parisDayKey(new Date(b.started_at));
    const n = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, n);
    ranks[b.id] = n;
  }
  return ranks;
}

/**
 * Chronomètre en cours (fin non connue) : sommeil ou tétée sans fin, biberon sans
 * quantité. Un biberon saisi normalement n'a pas de fin mais a toujours sa quantité.
 */
export function isRunning(event: { type: string; ended_at: string | null; data?: Record<string, unknown> | null }): boolean {
  if (event.ended_at !== null) return false;
  if (event.type === "sleep" || event.type === "breastfeeding") return true;
  return event.type === "bottle" && (event.data?.volume_ml === undefined || event.data?.volume_ml === null);
}

export const MILK_TYPES = { formula: "Lait infantile", breast_milk: "Lait maternel", other: "Autre" } as const;
export const DIAPER_KINDS = { wet: "Mouillée", dirty: "Selles", mixed: "Mixte" } as const;
export const SLEEP_KINDS = { nap: "Sieste", night: "Nuit" } as const;
export const PUMP_SIDES = { left: "Gauche", right: "Droite", both: "Les deux" } as const;

/** Données d'une activité ; les prises d'un biberon sont une liste. */
export type BabyEventData = Record<string, string | number | undefined | Prise[]>;
export type BabyEventLike = {
  type: EventType;
  started_at: string;
  ended_at: string | null;
  data: BabyEventData;
};

// ----------------------------------------------------------------------------
// Affichage
// ----------------------------------------------------------------------------

export function eventDurationMinutes(event: Pick<BabyEventLike, "started_at" | "ended_at">, now: Date = new Date()): number {
  const end = event.ended_at ? new Date(event.ended_at) : now;
  return Math.max(0, (end.getTime() - new Date(event.started_at).getTime()) / 60_000);
}

const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Résumé court d'une activité : « 150 ml · Lait infantile », « G 10 min · D 5 min »… */
export function summarizeEvent(event: BabyEventLike, now: Date = new Date()): string {
  const d = event.data;
  switch (event.type) {
    case "bottle": {
      const prises = readPrises(d);
      if (isRunning(event)) {
        const drunk = prises.length ? ` · ${prisesTotal(prises)} ml bu (${prises.length} prise${prises.length > 1 ? "s" : ""})` : "";
        return `En cours · ${formatDuration(eventDurationMinutes(event, now))}${drunk}`;
      }
      const inPrises = prises.length > 1 ? ` en ${prises.length} prises` : "";
      const milk = `${d.volume_ml} ml${inPrises} · ${MILK_TYPES[(d.milk_type as keyof typeof MILK_TYPES) ?? "formula"] ?? "Lait"}`;
      return event.ended_at ? `${milk} · ${formatDuration(eventDurationMinutes(event, now))}` : milk;
    }
    case "breastfeeding":
      if (!event.ended_at) return `En cours · ${formatDuration(eventDurationMinutes(event, now))}`;
      return [Number(d.left_min) > 0 && `G ${d.left_min} min`, Number(d.right_min) > 0 && `D ${d.right_min} min`]
        .filter(Boolean)
        .join(" · ");
    case "pumping":
      return `${d.volume_ml} ml · ${d.duration_min} min · ${PUMP_SIDES[(d.side as keyof typeof PUMP_SIDES) ?? "both"]}`;
    case "sleep": {
      const kind = SLEEP_KINDS[(d.kind as keyof typeof SLEEP_KINDS) ?? "nap"];
      const duration = formatDuration(eventDurationMinutes(event, now));
      return event.ended_at ? `${kind} · ${duration}` : `${kind} en cours · ${duration}`;
    }
    case "diaper":
      return DIAPER_KINDS[d.kind as keyof typeof DIAPER_KINDS] ?? "Couche";
    case "temperature":
      return `${decimal.format(Number(d.celsius))} °C`;
    case "bath":
      return "Bain";
    case "solid_food":
      return String(d.food);
    case "medication": {
      const slot = isSlot(d.slot) ? ` · ${SLOT_LABELS[d.slot].toLowerCase()}` : "";
      return `${d.name}${d.dose ? ` · ${d.dose}` : ""}${slot}`;
    }
    case "note":
      return String(d.text).length > 80 ? `${String(d.text).slice(0, 79)}…` : String(d.text);
  }
}
