import { SLOT_LABELS, isSlot } from "@/lib/health/treatments";
import { z } from "zod";
import { formatDuration, parisDayKey, parisLocalToDate } from "@/lib/time";
import { normalizeDecimal } from "@/lib/validation/number";
import { type Prise, parsePriseRows, prisesTotal, readPrises } from "./prises";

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
// Validation des formulaires (FormData → ligne baby_events)
// ----------------------------------------------------------------------------

const MAX_PERIOD_MIN = 16 * 60;
const num = (min: number, max: number, label: string) =>
  z.preprocess(
    normalizeDecimal,
    z.coerce
      .number({ error: `${label} : nombre attendu.` })
      .refine((v) => Number.isFinite(v), { error: `${label} : nombre attendu.` })
      .refine((v) => v >= min, { error: `${label} : minimum ${min}.` })
      .refine((v) => v <= max, { error: `${label} : maximum ${max}.` }),
  );
const text = (max: number, label: string) =>
  z.string().trim().min(1, { error: `${label} requis.` }).max(max, { error: `${label} : ${max} caractères maximum.` });
const optionalComment = z
  .string()
  .trim()
  .max(500, { error: "Commentaire : 500 caractères maximum." })
  .optional()
  .transform((v) => (v ? v : undefined));
const localDateTime = (label: string) =>
  z
    .string({ error: `${label} requise.` })
    .transform((v, ctx) => {
      const date = parisLocalToDate(v);
      if (!date) {
        ctx.addIssue({ code: "custom", message: `${label} invalide.` });
        return z.NEVER;
      }
      return date;
    });

const base = z.object({
  started_at: localDateTime("Heure de début"),
  comment: optionalComment,
});

const schemas = {
  bottle: base.extend({
    volume_ml: num(1, 400, "Quantité"),
    milk_type: z.enum(["formula", "breast_milk", "other"], { error: "Type de lait invalide." }),
    // Facultatif : durée du biberon (chronomètre, ou saisie à la main)
    duration_min: num(1, 120, "Durée").optional(),
    // Facultatif : prises successives d'un même biberon (JSON des lignes du formulaire)
    prises: z.string().max(2000).optional(),
  }),
  breastfeeding: base.extend({
    left_min: num(0, 180, "Sein gauche"),
    right_min: num(0, 180, "Sein droit"),
  }),
  pumping: base.extend({
    volume_ml: num(0, 600, "Quantité"),
    duration_min: num(1, 180, "Durée"),
    side: z.enum(["left", "right", "both"], { error: "Côté invalide." }),
  }),
  sleep: base.extend({
    ended_at: localDateTime("Heure de fin"),
    kind: z.enum(["nap", "night"], { error: "Type de sommeil invalide." }),
  }),
  diaper: base.extend({ kind: z.enum(["wet", "dirty", "mixed"], { error: "Choisissez le type de couche." }) }),
  temperature: base.extend({ celsius: num(34, 43, "Température") }),
  bath: base,
  solid_food: base.extend({ food: text(80, "Aliment") }),
  medication: base.extend({ name: text(80, "Médicament"), dose: z.string().trim().max(40).optional() }),
  note: base.extend({ text: text(1000, "Note") }),
} satisfies Record<EventType, z.ZodType>;

export type ParsedEvent = { type: EventType; started_at: Date; ended_at: Date | null; data: BabyEventData };
export type ParseResult =
  | { success: true; event: ParsedEvent }
  | { success: false; fieldErrors: Record<string, string[] | undefined> };

/**
 * Valide une saisie d'activité. Les heures sont en heure de Paris. Calcule
 * l'heure de fin des tétées et tirages, et refuse les périodes impossibles.
 */
function hasSeveralPrises(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  try {
    const rows: unknown = JSON.parse(raw);
    return Array.isArray(rows) && rows.length >= 2;
  } catch {
    return false;
  }
}

export function parseEventForm(type: string, input: Record<string, unknown>, now: Date = new Date()): ParseResult {
  if (!(EVENT_TYPES as readonly string[]).includes(type)) {
    return { success: false, fieldErrors: { type: ["Type d'activité inconnu."] } };
  }
  const t = type as EventType;
  // Les champs vides d'un formulaire arrivent en chaîne vide : on les considère absents.
  const cleaned = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== "" && v !== null));
  // Plusieurs prises : la quantité vient de leur total (calculé plus bas), pas du champ envoyé.
  if (t === "bottle" && hasSeveralPrises(cleaned.prises)) cleaned.volume_ml = "1";
  const parsed = schemas[t].safeParse(cleaned);
  if (!parsed.success) {
    return { success: false, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  }
  const { started_at, comment, ...fields } = parsed.data as { started_at: Date; comment?: string } & Record<string, unknown>;
  let ended_at: Date | null = null;
  const data: BabyEventData = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key !== "ended_at" && value !== undefined && value !== "") data[key] = value as string | number;
  }
  if (comment) data.comment = comment;

  if (t === "breastfeeding") {
    const total = Number(data.left_min) + Number(data.right_min);
    if (total <= 0) return { success: false, fieldErrors: { left_min: ["Indiquez la durée d'au moins un sein."] } };
    ended_at = new Date(started_at.getTime() + total * 60_000);
  } else if (t === "pumping") {
    ended_at = new Date(started_at.getTime() + Number(data.duration_min) * 60_000);
  } else if (t === "bottle") {
    if (data.duration_min !== undefined) {
      // La durée devient l'heure de fin ; elle n'est pas gardée dans les données.
      ended_at = new Date(started_at.getTime() + Number(data.duration_min) * 60_000);
      delete data.duration_min;
    }
    // Plusieurs prises : la quantité du biberon devient leur total.
    const rawPrises = data.prises;
    delete data.prises;
    if (typeof rawPrises === "string") {
      let rows: unknown;
      try {
        rows = JSON.parse(rawPrises);
      } catch {
        return { success: false, fieldErrors: { prises: ["Prises illisibles."] } };
      }
      if (Array.isArray(rows) && rows.length >= 2) {
        const parsedPrises = parsePriseRows(rows, started_at);
        if (!parsedPrises.ok) return { success: false, fieldErrors: { prises: [parsedPrises.error] } };
        data.prises = parsedPrises.prises;
        data.volume_ml = prisesTotal(parsedPrises.prises);
      }
    }
  } else if (t === "sleep") {
    ended_at = (fields as { ended_at: Date }).ended_at;
    if (ended_at <= started_at) return { success: false, fieldErrors: { ended_at: ["La fin doit être après le début."] } };
  }

  if (started_at.getTime() > now.getTime() + 5 * 60_000) {
    return { success: false, fieldErrors: { started_at: ["L'heure ne peut pas être dans le futur."] } };
  }
  if (ended_at && (ended_at.getTime() - started_at.getTime()) / 60_000 > MAX_PERIOD_MIN) {
    return { success: false, fieldErrors: { ended_at: ["Durée maximale : 16 heures."] } };
  }
  return { success: true, event: { type: t, started_at, ended_at, data } };
}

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
