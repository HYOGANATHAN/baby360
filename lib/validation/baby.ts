import { z } from "zod";
import { isDayKey } from "@/lib/time";
import { INTERVAL_CHOICES } from "@/lib/tracking/rhythm";
import { optionalNumber } from "./number";


const optionalDay = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isDayKey(v), { error: "Date invalide." });

/** Écart entre deux repas ou changes (minutes), parmi les choix proposés ; vide = automatique. */
const optionalInterval = z
  .string()
  .optional()
  .transform((v) => (v ? Number(v) : null))
  .refine((v) => v === null || (INTERVAL_CHOICES as readonly number[]).includes(v), { error: "Écart non proposé." });

/** Profil bébé — mêmes bornes que la table babies. `todayKey` : jour de Paris. */
export function babySchema(todayKey: string) {
  return z.object({
    id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    first_name: z.string().trim().min(1, { error: "Prénom requis." }).max(40, { error: "40 caractères maximum." }),
    birth_date: z
      .string({ error: "Date de naissance requise." })
      .refine(isDayKey, { error: "Date de naissance invalide." })
      .refine((v) => v > "2000-01-01", { error: "Date de naissance invalide." })
      .refine((v) => v <= todayKey, { error: "La date de naissance ne peut pas être dans le futur." }),
    sex: z
      .enum(["female", "male", ""])
      .optional()
      .transform((v) => (v ? v : null)),
    birth_weight_kg: optionalNumber(0.3, 7, "Poids de naissance (kg)"),
    birth_length_cm: optionalNumber(20, 70, "Taille de naissance (cm)"),
    due_date: optionalDay,
    // Rythme du compte à rebours : vide = automatique
    feed_interval_min: optionalInterval,
    diaper_interval_min: optionalInterval,
  });
}

/** Mesure de croissance — mêmes bornes que la table growth_records. */
export const growthSchema = z
  .object({
    measured_on: z.string().refine(isDayKey, { error: "Date invalide." }),
    weight_kg: optionalNumber(0.3, 40, "Poids (kg)"),
    length_cm: optionalNumber(20, 150, "Taille (cm)"),
    head_cm: optionalNumber(20, 70, "Périmètre crânien (cm)"),
  })
  .refine((v) => v.weight_kg !== null || v.length_cm !== null || v.head_cm !== null, {
    error: "Indiquez au moins une mesure.",
    path: ["weight_kg"],
  });
