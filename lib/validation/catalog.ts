import { z } from "zod";
import { DIAPER_SIZES } from "@/lib/catalog/pricing";
import { PROMO_CATEGORIES } from "@/lib/catalog/promotions";
import { isDayKey } from "@/lib/time";
import { normalizeDecimal, optionalNumber } from "./number";

/** Schémas des formulaires d'administration — mêmes bornes que les tables. */

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optionalText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max, { error: `${max} caractères maximum.` }).nullable().optional())
    .transform((v) => v ?? null);
const optionalHttps = z
  .preprocess(emptyToNull, z.url({ error: "Adresse web invalide.", protocol: /^https$/ }).nullable().optional())
  .transform((v) => v ?? null);
const optionalId = z.preprocess(emptyToNull, z.uuid().nullable().optional()).transform((v) => v ?? null);
const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} requis.` }).trim().min(1, { error: `${label} requis.` }).max(max, { error: `${max} caractères maximum.` });
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const euro = (label: string, max = 10_000) =>
  z.preprocess(
    normalizeDecimal,
    z.coerce
      .number({ error: `${label} : nombre attendu.` })
      .refine((v) => Number.isFinite(v) && v > 0 && v <= max, { error: `${label} : entre 0,01 et ${max.toLocaleString("fr-FR")} €.` })
      .transform((v) => Math.round(v * 100) / 100),
  );
const editId = z.preprocess(emptyToNull, z.uuid().nullable().optional()).transform((v) => v ?? undefined);

export const brandSchema = z.object({ id: editId, name: requiredText("Nom", 80) });

export const retailerSchema = z.object({
  id: editId,
  name: requiredText("Nom", 80),
  website: optionalHttps,
  is_active: checkbox,
});

/** Lignes « Clé : valeur », une caractéristique par ligne (30 maximum). */
export function parseAttributes(text: string):
  | { success: true; attributes: { key: string; value: string; sort_order: number }[] }
  | { success: false; error: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 30) return { success: false, error: "30 caractéristiques maximum." };
  const seen = new Set<string>();
  const attributes = [];
  for (const [i, line] of lines.entries()) {
    const sep = line.indexOf(":");
    const key = sep > 0 ? line.slice(0, sep).trim() : "";
    const value = sep > 0 ? line.slice(sep + 1).trim() : "";
    if (!key || !value) return { success: false, error: `Ligne ${i + 1} : écrivez « Caractéristique : valeur ».` };
    if (key.length > 60 || value.length > 200) return { success: false, error: `Ligne ${i + 1} : texte trop long.` };
    if (seen.has(key.toLowerCase())) return { success: false, error: `Ligne ${i + 1} : « ${key} » est en double.` };
    seen.add(key.toLowerCase());
    attributes.push({ key, value, sort_order: i });
  }
  return { success: true, attributes };
}

/** Produit. `isDiaper` : la catégorie choisie est une catégorie de couches. */
export function productSchema(isDiaper: boolean) {
  return z
    .object({
      id: editId,
      category_id: z.uuid({ error: "Catégorie requise." }),
      brand_id: z.uuid({ error: "Marque requise." }),
      name: requiredText("Nom", 120),
      range_name: optionalText(80),
      size_label: z
        .preprocess(emptyToNull, z.enum(DIAPER_SIZES, { error: "Taille de T0 à T7." }).nullable().optional())
        .transform((v) => v ?? null),
      weight_min_kg: optionalNumber(0, 40, "Poids minimum (kg)"),
      weight_max_kg: optionalNumber(0, 40, "Poids maximum (kg)"),
      units_per_pack: optionalNumber(1, 1000, "Unités par paquet").refine((v) => v === null || Number.isInteger(v), {
        error: "Unités par paquet : nombre entier.",
      }),
      ean: z
        .preprocess(emptyToNull, z.string().trim().regex(/^(\d{8}|\d{13})$/, { error: "EAN : 8 ou 13 chiffres." }).nullable().optional())
        .transform((v) => v ?? null),
      description: optionalText(2000),
      image_url: optionalHttps,
      source: optionalText(200),
      is_demo: checkbox,
      is_active: checkbox,
      attributes: z.string().max(8000).optional().default(""),
    })
    .superRefine((v, ctx) => {
      if (v.weight_min_kg !== null && v.weight_max_kg !== null && v.weight_max_kg < v.weight_min_kg) {
        ctx.addIssue({ code: "custom", path: ["weight_max_kg"], message: "Le poids maximum doit dépasser le minimum." });
      }
      if (isDiaper && v.size_label === null) {
        ctx.addIssue({ code: "custom", path: ["size_label"], message: "Taille requise pour des couches." });
      }
      if (isDiaper && v.units_per_pack === null) {
        ctx.addIssue({ code: "custom", path: ["units_per_pack"], message: "Nombre de couches par paquet requis." });
      }
      const attrs = parseAttributes(v.attributes);
      if (!attrs.success) ctx.addIssue({ code: "custom", path: ["attributes"], message: attrs.error });
    });
}

export const AVAILABILITIES = ["in_stock", "limited", "out_of_stock", "unknown"] as const;

export const offerSchema = z
  .object({
    id: editId,
    product_id: z.uuid({ error: "Produit requis." }),
    retailer_id: z.uuid({ error: "Enseigne requise." }),
    price_eur: euro("Prix"),
    promo_price_eur: z.preprocess(emptyToNull, euro("Prix promotionnel").nullable().optional()).transform((v) => v ?? null),
    shipping_eur: optionalNumber(0, 500, "Livraison (€)").transform((v) => (v === null ? null : Math.round(v * 100) / 100)),
    availability: z.enum(AVAILABILITIES, { error: "Disponibilité invalide." }),
    merchant_url: optionalHttps,
    is_demo: checkbox,
  })
  .refine((v) => v.promo_price_eur === null || v.promo_price_eur < v.price_eur, {
    path: ["promo_price_eur"],
    error: "Le prix promotionnel doit être inférieur au prix normal.",
  });

export const promotionSchema = z
  .object({
    id: editId,
    retailer_id: z.uuid({ error: "Enseigne requise." }),
    product_id: optionalId,
    title: requiredText("Titre", 160),
    category: z.enum(Object.keys(PROMO_CATEGORIES) as [keyof typeof PROMO_CATEGORIES], { error: "Catégorie requise." }),
    original_price_eur: euro("Prix d'origine"),
    promo_price_eur: euro("Prix promotionnel"),
    starts_on: z.string().refine(isDayKey, { error: "Date de début invalide." }),
    ends_on: z.string().refine(isDayKey, { error: "Date de fin invalide." }),
    conditions: optionalText(500),
    merchant_url: optionalHttps,
    is_demo: checkbox,
    is_active: checkbox,
  })
  .refine((v) => v.promo_price_eur < v.original_price_eur, {
    path: ["promo_price_eur"],
    error: "Le prix promotionnel doit être inférieur au prix d'origine.",
  })
  .refine((v) => v.ends_on >= v.starts_on, { path: ["ends_on"], error: "La fin doit suivre le début." });
