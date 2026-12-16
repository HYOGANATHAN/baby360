import { z } from "zod";
import { CONTACT_KINDS, type ContactKind, EMAIL_PATTERN } from "./contacts";

/** Validation (serveur) d'un soignant : séparée de contacts.ts pour ne pas charger zod dans le navigateur. */

const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optional = (max: number) =>
  z.preprocess(empty, z.string().trim().max(max, { error: `${max} caractères maximum.` }).nullable().optional()).transform((v) => v ?? null);

export const emailField = z
  .preprocess(empty, z.string().trim().toLowerCase().max(254).regex(EMAIL_PATTERN, { error: "Adresse e-mail invalide." }).nullable().optional())
  .transform((v) => v ?? null);

export const careContactSchema = z.object({
  id: z.preprocess(empty, z.uuid().nullable().optional()).transform((v) => v ?? undefined),
  kind: z.enum(Object.keys(CONTACT_KINDS) as [ContactKind], { error: "Type invalide." }),
  name: z.string({ error: "Nom requis." }).trim().min(1, { error: "Nom requis." }).max(120, { error: "120 caractères maximum." }),
  address: optional(200),
  phone: z
    .preprocess(empty, z.string().trim().max(30).regex(/^[0-9+().\s-]{4,30}$/, { error: "Numéro invalide." }).nullable().optional())
    .transform((v) => v ?? null),
  email: emailField,
  notes: optional(500),
});
