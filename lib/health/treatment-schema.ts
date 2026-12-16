import { z } from "zod";
import { addDays } from "@/lib/time";
import { SLOTS, SLOT_DEFAULT_TIMES, hhmm } from "./treatments";

/** Validation (serveur) d'un traitement : séparée de treatments.ts pour ne pas charger zod dans le navigateur. */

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
