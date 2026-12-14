/** Mes soignants : contacts saisis à la main par le foyer (pédiatre, médecin, pharmacie…). */
import { z } from "zod";

export const CONTACT_KINDS = {
  pediatrician: "Pédiatre",
  doctor: "Médecin",
  pharmacy: "Pharmacie",
  pmi: "PMI",
  other: "Autre",
} as const;
export type ContactKind = keyof typeof CONTACT_KINDS;

export type CareContact = {
  id: string;
  kind: ContactKind;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optional = (max: number) =>
  z.preprocess(empty, z.string().trim().max(max, { error: `${max} caractères maximum.` }).nullable().optional()).transform((v) => v ?? null);

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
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

/** Cherche une adresse e-mail dans un texte lu (QR code « mailto: », carte de visite, signature). */
export function findEmail(text: string): string | null {
  const decoded = (() => {
    try {
      return decodeURIComponent(text);
    } catch {
      return text;
    }
  })();
  const match = decoded.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0].toLowerCase() : null;
}

/** Lien tel: utilisable (chiffres et + seulement). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`;
