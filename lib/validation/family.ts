import { z } from "zod";
import { RELATION_KEYS } from "@/lib/household/roles";
import { APPOINTMENT_KINDS, REMINDER_PRESETS } from "@/lib/calendar";
import { DOC_TYPES, MEDICAL_KINDS } from "@/lib/health";
import { isDayKey, parisLocalToDate } from "@/lib/time";

/** Formulaires santé, documents, calendrier et famille — mêmes bornes que les tables. */

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optionalText = (max: number) =>
  z
    .preprocess(emptyToNull, z.string().trim().max(max, { error: `${max} caractères maximum.` }).nullable().optional())
    .transform((v) => v ?? null);
const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} requis.` }).trim().min(1, { error: `${label} requis.` }).max(max, { error: `${max} caractères maximum.` });
const optionalDay = (label: string) =>
  z
    .preprocess(emptyToNull, z.string().refine(isDayKey, { error: `${label} invalide.` }).nullable().optional())
    .transform((v) => v ?? null);
const editId = z.preprocess(emptyToNull, z.uuid().nullable().optional()).transform((v) => v ?? undefined);
const optionalUuid = z.preprocess(emptyToNull, z.uuid().nullable().optional()).transform((v) => v ?? null);
const parisDateTime = (label: string) =>
  z
    .string({ error: `${label} requise.` })
    .min(1, { error: `${label} requise.` })
    .transform((v, ctx) => {
      const d = parisLocalToDate(v);
      if (!d) {
        ctx.addIssue({ code: "custom", message: `${label} invalide.` });
        return z.NEVER;
      }
      return d;
    });

export const medicalRecordSchema = z
  .object({
    id: editId,
    baby_id: z.uuid({ error: "Bébé introuvable." }),
    kind: z.enum(Object.keys(MEDICAL_KINDS) as [keyof typeof MEDICAL_KINDS], { error: "Rubrique invalide." }),
    title: requiredText("Intitulé", 120),
    details: optionalText(1000),
    occurred_on: optionalDay("Date"),
    status: z.preprocess(emptyToNull, z.string().nullable().optional()).transform((v) => v ?? null),
  })
  .superRefine((v, ctx) => {
    const allowed = MEDICAL_KINDS[v.kind].statuses as readonly string[];
    if (v.status !== null && !allowed.includes(v.status)) ctx.addIssue({ code: "custom", path: ["status"], message: "État invalide." });
  })
  .transform((v) => ({ ...v, status: v.status ?? (MEDICAL_KINDS[v.kind].statuses[0] as string | undefined) ?? null }));

export const documentSchema = z
  .object({
    title: requiredText("Titre", 120),
    doc_type: z.enum(Object.keys(DOC_TYPES) as [keyof typeof DOC_TYPES], { error: "Type requis." }),
    baby_id: optionalUuid,
    document_date: optionalDay("Date du document"),
    expires_on: optionalDay("Date d'expiration"),
    comment: optionalText(500),
  })
  .refine((v) => !v.document_date || !v.expires_on || v.expires_on >= v.document_date, {
    path: ["expires_on"],
    error: "L'expiration doit suivre la date du document.",
  });

export const appointmentSchema = z
  .object({
    id: editId,
    title: requiredText("Intitulé", 120),
    kind: z.enum(Object.keys(APPOINTMENT_KINDS) as [keyof typeof APPOINTMENT_KINDS], { error: "Type requis." }),
    baby_id: optionalUuid,
    starts_at: parisDateTime("Date et heure"),
    ends_at: z
      .preprocess(emptyToNull, z.string().nullable().optional())
      .transform((v, ctx) => {
        if (!v) return null;
        const d = parisLocalToDate(v);
        if (!d) {
          ctx.addIssue({ code: "custom", message: "Fin invalide." });
          return z.NEVER;
        }
        return d;
      }),
    location: optionalText(200),
    notes: optionalText(1000),
    reminder: z
      .preprocess((v) => (v == null ? "" : v), z.enum(Object.keys(REMINDER_PRESETS) as [keyof typeof REMINDER_PRESETS], { error: "Rappel invalide." })),
  })
  .refine((v) => !v.ends_at || v.ends_at > v.starts_at, { path: ["ends_at"], error: "La fin doit suivre le début." });

export const reminderSchema = z.object({
  title: requiredText("Rappel", 120),
  remind_at: parisDateTime("Date et heure"),
});

export const taskSchema = z.object({
  id: editId,
  title: requiredText("Tâche", 120),
  assigned_to: optionalUuid,
  due_on: optionalDay("Échéance"),
});

/** Rôle dans la famille (liste RELATIONS) ; « autre » avec une précision facultative (« Voisine »). */
const relationFields = {
  relation: z.enum(RELATION_KEYS, { error: "Choisissez un rôle." }),
  relation_label: z
    .string()
    .trim()
    .max(40, { error: "40 caractères au maximum." })
    .transform((v) => v || null)
    .nullable()
    .optional(),
  areas: z.array(z.enum(["suivi", "sante", "calendrier", "stocks", "budget", "taches", "gestion"])).default([]),
};

export const invitationSchema = z.object({
  first_name: z
    .string({ error: "Prénom requis." })
    .trim()
    .min(1, { error: "Prénom requis." })
    .max(40, { error: "40 caractères au maximum." }),
  email: z
    .string({ error: "Adresse e-mail requise." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Adresse e-mail invalide." }).max(254, { error: "Adresse trop longue." })),
  ...relationFields,
});

export const memberSchema = z.object({
  user_id: z.uuid(),
  ...relationFields,
});

export const householdNameSchema = z.object({ name: requiredText("Nom du foyer", 80) });

// -----------------------------------------------------------------------------
// Lait maternel et photo
// -----------------------------------------------------------------------------
const intMl = (label: string) =>
  z.coerce
    .number({ error: `${label} invalide.` })
    .int({ error: "En millilitres entiers." })
    .min(1, { error: "1 ml au moins." })
    .max(1000, { error: "1 000 ml au plus." });

export const milkStockSchema = z
  .object({
    volume_ml: intMl("Quantité"),
    pumped_at: parisDateTime("Date du tirage"),
    storage: z.enum(["fridge", "freezer", "room"], { error: "Lieu de conservation invalide." }),
  })
  .refine((d) => d.pumped_at.getTime() <= Date.now() + 5 * 60_000, { error: "La date ne peut pas être dans le futur.", path: ["pumped_at"] });

export const milkUseSchema = z.object({
  stock_id: z.uuid({ error: "Contenant introuvable." }),
  volume_ml: intMl("Quantité"),
});

export const milkMoveSchema = z.object({
  stock_id: z.uuid({ error: "Contenant introuvable." }),
  storage: z.enum(["fridge", "freezer", "room"], { error: "Lieu de conservation invalide." }),
});
