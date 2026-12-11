"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import {
  brandSchema,
  offerSchema,
  parseAttributes,
  productSchema,
  promotionSchema,
  retailerSchema,
} from "@/lib/validation/catalog";

/**
 * Administration du catalogue. Double contrôle : requireAdmin (404 sinon) et
 * RLS en base (écriture refusée à tout compte non administrateur).
 */

type DbError = { code?: string; message?: string };

function dbErrorMessage(error: DbError, what: string): string {
  if (error.code === "23505") return `${what} existe déjà (même nom, ou même produit et conditionnement).`;
  if (error.code === "23514") {
    return error.message?.startsWith("Une couche") ? error.message : "Ces valeurs sont refusées par la base. Vérifiez la saisie.";
  }
  if (error.code === "23503") return "Élément lié introuvable, ou encore utilisé ailleurs.";
  if (error.code === "42501") return "Action réservée aux administrateurs.";
  return "L'enregistrement a échoué. Réessayez.";
}

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

function refreshCatalog() {
  revalidatePath("/admin", "layout");
  revalidatePath("/comparateur", "layout");
  revalidatePath("/promotions");
}

export async function saveBrand(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = brandSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = id ? await supabase.from("brands").update(row).eq("id", id) : await supabase.from("brands").insert(row);
  if (error) return { status: "error", message: dbErrorMessage(error, "Cette marque"), values };
  refreshCatalog();
  return { status: "success", message: id ? "Marque modifiée." : "Marque ajoutée." };
}

export async function saveRetailer(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = retailerSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = id ? await supabase.from("retailers").update(row).eq("id", id) : await supabase.from("retailers").insert(row);
  if (error) return { status: "error", message: dbErrorMessage(error, "Cette enseigne"), values };
  refreshCatalog();
  return { status: "success", message: id ? "Enseigne modifiée." : "Enseigne ajoutée." };
}

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const supabase = await createClient();
  const { data: category } = await supabase
    .from("product_categories")
    .select("kind")
    .eq("id", values.category_id ?? "")
    .maybeSingle();
  const parsed = productSchema(category?.kind === "diapers").safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  const { id, attributes: attributesText, ...row } = parsed.data;
  const attrs = parseAttributes(attributesText);
  if (!attrs.success) return { status: "error", fieldErrors: { attributes: [attrs.error] }, values };

  const product = { ...row, last_verified_at: new Date().toISOString() };
  const res = id
    ? await supabase.from("products").update(product).eq("id", id).select("id").single()
    : await supabase.from("products").insert(product).select("id").single();
  if (res.error || !res.data) return { status: "error", message: dbErrorMessage(res.error ?? {}, "Ce produit"), values };
  const productId = res.data.id;

  // Caractéristiques : remplacées en bloc par la liste saisie.
  const del = await supabase.from("product_attributes").delete().eq("product_id", productId);
  if (del.error) return { status: "error", message: "Le produit est enregistré, mais pas ses caractéristiques.", values };
  if (attrs.attributes.length) {
    const ins = await supabase
      .from("product_attributes")
      .insert(attrs.attributes.map((a) => ({ ...a, product_id: productId })));
    if (ins.error) return { status: "error", message: "Le produit est enregistré, mais pas ses caractéristiques.", values };
  }
  refreshCatalog();
  if (!id) redirect(`/admin/produits/${productId}?cree=1`);
  return { status: "success", message: "Produit enregistré." };
}

export async function saveOffer(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = offerSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const offer = { ...row, checked_at: new Date().toISOString() };
  const { error } = id
    ? await supabase.from("product_offers").update(offer).eq("id", id)
    : await supabase.from("product_offers").insert(offer);
  if (error) {
    const message =
      error.code === "23505" ? "Cette enseigne a déjà une offre pour ce produit : modifiez-la." : dbErrorMessage(error, "Cette offre");
    return { status: "error", message, values };
  }
  refreshCatalog();
  return { status: "success", message: id ? "Offre modifiée." : "Offre ajoutée." };
}

/** Suppression d'une offre (confirmée dans l'interface). Les produits et promotions sont désactivés, pas supprimés. */
export async function deleteOffer(id: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("product_offers").delete().eq("id", id);
  if (error) return { ok: false };
  refreshCatalog();
  return { ok: true };
}

export async function savePromotion(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = promotionSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const res = id
    ? await supabase.from("promotions").update(row).eq("id", id).select("id").single()
    : await supabase.from("promotions").insert(row).select("id").single();
  if (res.error) return { status: "error", message: dbErrorMessage(res.error, "Cette promotion"), values };
  refreshCatalog();
  if (!id) redirect("/admin/promotions?cree=1");
  return { status: "success", message: "Promotion enregistrée." };
}
