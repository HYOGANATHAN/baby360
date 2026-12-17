import { z } from "zod";
import { DIAPER_SIZES } from "@/lib/catalog/pricing";
import { EXPENSE_CATEGORIES } from "@/lib/budget";
import { STOCK_CATEGORIES } from "@/lib/stock";
import { isDayKey } from "@/lib/time";
import { normalizeBarcode } from "@/lib/barcode/gtin";
import { normalizeDecimal, optionalNumber } from "./number";

/** Formulaires stocks, courses et budget — mêmes bornes que les tables. */

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optionalText = (max: number) =>
  z
    .preprocess(emptyToNull, z.string().trim().max(max, { error: `${max} caractères maximum.` }).nullable().optional())
    .transform((v) => v ?? null);
const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} requis.` }).trim().min(1, { error: `${label} requis.` }).max(max, { error: `${max} caractères maximum.` });
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const editId = z.preprocess(emptyToNull, z.uuid().nullable().optional()).transform((v) => v ?? undefined);
const optionalDay = (label: string) =>
  z.preprocess(emptyToNull, z.string().refine(isDayKey, { error: `${label} invalide.` }).nullable().optional()).transform((v) => v ?? null);
const dayKey = (label: string) => z.string({ error: `${label} requise.` }).refine(isDayKey, { error: `${label} invalide.` });

const quantity = (label: string, min: number, max: number) =>
  z.preprocess(
    normalizeDecimal,
    z.coerce
      .number({ error: `${label} : nombre attendu.` })
      .refine((v) => Number.isFinite(v) && v >= min && v <= max, {
        error: `${label} : entre ${String(min).replace(".", ",")} et ${max.toLocaleString("fr-FR")}.`,
      })
      .transform((v) => Math.round(v * 100) / 100),
  );
const euros = (label: string) =>
  z.preprocess(
    normalizeDecimal,
    z.coerce
      .number({ error: `${label} : montant attendu.` })
      .refine((v) => Number.isFinite(v) && v > 0 && v < 100_000, { error: `${label} : entre 0,01 et 99 999 €.` })
      .transform((v) => Math.round(v * 100) / 100),
  );
const optionalEuros = (label: string) =>
  optionalNumber(0, 99_999, label).transform((v) => (v === null ? null : Math.round(v * 100) / 100));

const optionalBarcode = z
  .preprocess(emptyToNull, z.string().nullable().optional())
  .transform((v) => v ?? null)
  .refine((v) => v === null || normalizeBarcode(v) !== null, { error: "Code-barres invalide." })
  .transform((v) => (v === null ? null : normalizeBarcode(v)));

export const inventorySchema = z
  .object({
    id: editId,
    name: requiredText("Nom", 80),
    category: z.enum(Object.keys(STOCK_CATEGORIES) as [keyof typeof STOCK_CATEGORIES], { error: "Catégorie requise." }),
    unit: optionalText(20),
    size_label: z
      .preprocess(emptyToNull, z.enum(DIAPER_SIZES, { error: "Taille de T0 à T7." }).nullable().optional())
      .transform((v) => v ?? null),
    initial_quantity: optionalNumber(0, 100_000, "Quantité actuelle"),
    deduct_on_diaper_change: checkbox,
    // Lait infantile : ml de biberon préparés avec une boîte (inscrit sur la boîte) ; déduction à chaque biberon
    deduct_on_bottle: checkbox,
    ml_per_unit: optionalNumber(100, 20_000, "Ml par boîte"),
    // Lait en poudre (ou autre produit daté) : péremption et ouverture de la boîte en cours
    expires_on: optionalDay("Date de péremption"),
    opened_on: optionalDay("Date d'ouverture"),
    // Seuil d'alerte choisi (vide : 10 % du stock après le dernier achat)
    alert_threshold: optionalNumber(0, 100_000, "Seuil d'alerte"),
    // Lingettes : retirées à chaque change
    per_diaper_change: optionalNumber(0.5, 20, "Lingettes par change"),
    // Création depuis un code-barres photographié
    barcode: optionalBarcode,
    pack_quantity: optionalNumber(0.01, 100_000, "Quantité par paquet"),
    product_name: optionalText(160),
    brand: optionalText(80),
  })
  .refine((v) => !v.deduct_on_diaper_change || v.category === "diapers", {
    path: ["deduct_on_diaper_change"],
    error: "La déduction automatique ne concerne que les couches.",
  })
  .refine((v) => !v.deduct_on_bottle || v.category === "formula", {
    path: ["deduct_on_bottle"],
    error: "La déduction à chaque biberon ne concerne que le lait infantile.",
  })
  .refine((v) => !v.deduct_on_bottle || v.ml_per_unit !== null, { path: ["ml_per_unit"], error: "Indiquez les ml de biberon par boîte (inscrit sur la boîte)." })
  .refine((v) => v.per_diaper_change === null || v.category === "wipes", {
    path: ["per_diaper_change"],
    error: "Seulement pour un stock de lingettes.",
  })
  .refine((v) => v.size_label === null || v.category === "diapers", { path: ["size_label"], error: "La taille ne concerne que les couches." })
  .refine((v) => !v.opened_on || !v.expires_on || v.opened_on <= v.expires_on, { path: ["opened_on"], error: "Ouverte après la date de péremption ?" })
  // Unité laissée vide : celle de la catégorie (« couches », « lingettes »…).
  .transform((v) => ({ ...v, unit: v.unit ?? STOCK_CATEGORIES[v.category].unit }));

/** Achat : ajoute au stock ; un montant crée aussi la dépense correspondante. */
export const purchaseSchema = z.object({
  inventory_id: z.uuid({ error: "Stock introuvable." }),
  quantity: quantity("Quantité achetée", 0.01, 100_000),
  spent_on: dayKey("Date"),
  amount_eur: optionalEuros("Montant (€)").refine((v) => v === null || v > 0, { error: "Montant (€) : supérieur à 0." }),
  retailer_name: optionalText(80),
  saving_eur: optionalEuros("Économie (€)"),
});

/** Recomptage : la quantité réellement restante ; l'écart devient un ajustement. */
export const recountSchema = z.object({
  inventory_id: z.uuid({ error: "Stock introuvable." }),
  counted: quantity("Quantité comptée", 0, 100_000),
});

export const shoppingItemSchema = z.object({
  label: requiredText("Article", 120),
  quantity: optionalText(40),
});

export const expenseSchema = z
  .object({
    id: editId,
    spent_on: dayKey("Date"),
    description: requiredText("Description", 120),
    category: z.enum(Object.keys(EXPENSE_CATEGORIES) as [keyof typeof EXPENSE_CATEGORIES], { error: "Catégorie requise." }),
    quantity: quantity("Quantité", 1, 1000).refine(Number.isInteger, { error: "Quantité : nombre entier." }),
    amount_eur: euros("Montant"),
    retailer_name: optionalText(80),
    saving_eur: optionalEuros("Économie (€)").transform((v) => v ?? 0),
    comment: optionalText(300),
  })
  .refine((v) => v.saving_eur <= v.amount_eur * 10, { path: ["saving_eur"], error: "Économie invraisemblable." });

export const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: "Mois invalide." }),
  amount_eur: euros("Budget"),
});

/** Code-barres photographié : associé à un stock, avec des paquets achetés (0 : association seule). */
export const scanPurchaseSchema = z.object({
  barcode: z.string().transform((v, ctx) => {
    const code = normalizeBarcode(v);
    if (!code) ctx.addIssue({ code: "custom", message: "Code-barres invalide." });
    return code ?? "";
  }),
  inventory_id: z.uuid({ error: "Choisissez un stock." }),
  pack_quantity: quantity("Quantité par paquet", 0.01, 100_000),
  packs: quantity("Nombre de paquets", 0, 100).refine(Number.isInteger, { error: "Nombre de paquets : entier." }),
  product_name: optionalText(160),
  brand: optionalText(80),
});

/** Utilisation notée à la main (produits sans déduction automatique : sérum, crème…). */
export const useSchema = z.object({
  inventory_id: z.uuid({ error: "Stock introuvable." }),
  quantity: quantity("Quantité utilisée", 0.01, 10_000),
});
