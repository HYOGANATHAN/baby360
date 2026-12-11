import { z } from "zod";
import { isDayKey } from "@/lib/time";
import { normalizeDecimal } from "./number";

const optionalNumber = (min: number, max: number, label: string) =>
  z
    .preprocess(normalizeDecimal, z.union([z.literal(""), z.coerce.number({ error: `${label} : nombre attendu.` })]).optional())
    .transform((v) => (v === "" || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), {
      error: `${label} : entre ${String(min).replace(".", ",")} et ${max}.`,
    });

const optionalDay = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isDayKey(v), { error: "Date invalide." });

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
