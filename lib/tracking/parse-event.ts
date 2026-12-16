import { z } from "zod";
import { parisLocalToDate } from "@/lib/time";
import { normalizeDecimal } from "@/lib/validation/number";
import { type BabyEventData, EVENT_TYPES, type EventType } from "./events";
import { parsePriseRows, prisesTotal } from "./prises";

/** Validation (serveur) des formulaires d'activité : séparée de events.ts pour ne pas charger zod dans le navigateur. */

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

