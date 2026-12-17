"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, requireArea } from "@/lib/auth/dal";
import { normalizeBarcode } from "@/lib/barcode/gtin";
import { lookupOpenFacts } from "@/lib/catalog/open-facts";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { shoppingLabel } from "@/lib/stock";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { inventorySchema, purchaseSchema, recountSchema, scanPurchaseSchema, shoppingItemSchema, useSchema } from "@/lib/validation/stock";

/**
 * Stocks et liste de courses du foyer. RLS limite tout au foyer de
 * l'utilisateur ; le foyer est en plus vérifié ici pour chaque stock.
 */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** Catégorie de dépense correspondant à un stock. */
const EXPENSE_CATEGORY = { diapers: "diapers", wipes: "hygiene", hygiene: "hygiene", formula: "food" } as const;

function refresh() {
  revalidatePath("/stocks", "layout");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/budget");
}

async function ownInventory(id: string) {
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { data } = await supabase
    .from("inventories")
    .select("id, household_id, name, category, size_label, unit")
    .eq("id", id)
    .eq("household_id", household.id)
    .eq("is_active", true)
    .maybeSingle();
  return { inventory: data, household, supabase };
}

export async function saveInventory(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = inventorySchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, initial_quantity, barcode, pack_quantity, product_name, brand, ...row } = parsed.data;
  const supabase = await createClient();

  // Un seul stock de lingettes déduit à chaque change : le choisir ici retire l'autre.
  if (row.per_diaper_change !== null) {
    let q = supabase.from("inventories").update({ per_diaper_change: null }).eq("household_id", household.id).not("per_diaper_change", "is", null);
    if (id) q = q.neq("id", id);
    await q;
  }

  // Un seul stock déduit à chaque change : cocher ici décoche l'autre.
  if (row.deduct_on_diaper_change) {
    let q = supabase.from("inventories").update({ deduct_on_diaper_change: false }).eq("household_id", household.id).eq("deduct_on_diaper_change", true);
    if (id) q = q.neq("id", id);
    await q;
  }
  if (row.deduct_on_bottle) {
    let q = supabase.from("inventories").update({ deduct_on_bottle: false }).eq("household_id", household.id).eq("deduct_on_bottle", true);
    if (id) q = q.neq("id", id);
    await q;
  }
  if (id) {
    const { data, error } = await supabase.from("inventories").update(row).eq("id", id).eq("household_id", household.id).select("id");
    if (error || !data.length) {
      return { status: "error", message: error?.code === "23505" ? "Un stock porte déjà ce nom." : "Le stock n'a pas pu être modifié.", values };
    }
    refresh();
    return { status: "success", message: "Stock modifié." };
  }
  const { data, error } = await supabase
    .from("inventories")
    .insert({ ...row, household_id: household.id })
    .select("id")
    .single();
  if (error || !data) {
    return { status: "error", message: error?.code === "23505" ? "Un stock porte déjà ce nom." : "Le stock n'a pas pu être créé.", values };
  }
  if (initial_quantity !== null) {
    const mv = await supabase
      .from("inventory_movements")
      .insert({ household_id: household.id, inventory_id: data.id, kind: "initial", quantity: initial_quantity, note: "Quantité de départ" });
    if (mv.error) return { status: "error", message: "Stock créé, mais la quantité de départ n'a pas été enregistrée.", values };
  }
  if (barcode) {
    // Créé depuis un code-barres : le prochain scan retrouvera ce stock
    const link = await supabase
      .from("inventory_barcodes")
      .upsert({ household_id: household.id, barcode, inventory_id: data.id, pack_quantity, product_name, brand }, { onConflict: "household_id,barcode" });
    if (link.error) {
      refresh();
      return { status: "success", message: "Stock créé, mais le code-barres n'a pas pu lui être associé." };
    }
  }
  refresh();
  return { status: "success", message: "Stock créé." };
}

export async function recordPurchase(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = purchaseSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const p = parsed.data;
  const { inventory, household, supabase } = await ownInventory(p.inventory_id);
  if (!inventory) return { status: "error", message: "Stock introuvable.", values };

  let expenseId: string | null = null;
  if (p.amount_eur !== null) {
    const { data, error } = await supabase
      .from("expenses")
      .insert({
        household_id: household.id,
        spent_on: p.spent_on,
        description: `${inventory.name} (${p.quantity.toLocaleString("fr-FR")} ${inventory.unit})`.slice(0, 120),
        category: EXPENSE_CATEGORY[inventory.category as keyof typeof EXPENSE_CATEGORY] ?? "other",
        amount_eur: p.amount_eur,
        retailer_name: p.retailer_name,
        saving_eur: p.saving_eur ?? 0,
      })
      .select("id")
      .single();
    if (error || !data) return { status: "error", message: "La dépense n'a pas pu être enregistrée.", values };
    expenseId = data.id;
  }
  const { error } = await supabase.from("inventory_movements").insert({
    household_id: household.id,
    inventory_id: inventory.id,
    kind: "purchase",
    quantity: p.quantity,
    occurred_at: new Date().toISOString(),
    expense_id: expenseId,
    note: p.retailer_name ? `Achat chez ${p.retailer_name}`.slice(0, 200) : "Achat",
  });
  if (error) {
    if (expenseId) await supabase.from("expenses").delete().eq("id", expenseId);
    return { status: "error", message: "L'achat n'a pas pu être enregistré.", values };
  }
  refresh();
  return { status: "success", message: expenseId ? "Achat ajouté au stock et au budget." : "Achat ajouté au stock." };
}

export async function recountInventory(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = recountSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { inventory, household, supabase } = await ownInventory(parsed.data.inventory_id);
  if (!inventory) return { status: "error", message: "Stock introuvable.", values };
  const { data: level } = await supabase.from("inventory_levels").select("remaining").eq("inventory_id", inventory.id).single();
  const delta = Math.round((parsed.data.counted - (level?.remaining ?? 0)) * 100) / 100;
  if (delta === 0) return { status: "success", message: "Aucun écart : le stock était juste." };
  const { error } = await supabase.from("inventory_movements").insert({
    household_id: household.id,
    inventory_id: inventory.id,
    kind: "adjustment",
    quantity: delta,
    note: "Recomptage",
  });
  if (error) return { status: "error", message: "Le recomptage n'a pas pu être enregistré.", values };
  refresh();
  return { status: "success", message: `Stock corrigé (${delta > 0 ? "+" : ""}${delta.toLocaleString("fr-FR")}).` };
}

/** Retire un stock (désactivé, l'historique est conservé). */
export async function archiveInventory(id: string): Promise<{ ok: boolean }> {
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const { inventory, supabase } = await ownInventory(id);
  if (!inventory) return { ok: false };
  const { error } = await supabase
    .from("inventories")
    .update({ is_active: false, deduct_on_diaper_change: false, deduct_on_bottle: false, per_diaper_change: null })
    .eq("id", inventory.id);
  if (error) return { ok: false };
  refresh();
  return { ok: true };
}

/* ------------------------------ Codes-barres ------------------------------ */

export type ScannedProduct = {
  barcode: string;
  name: string;
  brand: string | null;
  quantityLabel: string | null;
  category: string | null;
  packQuantity: number | null;
  sizeLabel: string | null;
  mlPerUnit: number | null;
  image: string | null;
  source: string;
};
export type ScanResult =
  | { ok: false; message: string }
  | {
      ok: true;
      barcode: string;
      /** Code déjà associé à un stock du foyer. */
      known: { inventory_id: string; name: string; unit: string; pack_quantity: number | null; product_name: string | null; brand: string | null } | null;
      /** Fiche des bases ouvertes (code inconnu du foyer) ; null si introuvable. */
      product: ScannedProduct | null;
      /** Recherche impossible (réseau, service) : le parent peut tout de même associer le code. */
      lookupFailed?: boolean;
    };

/** Code-barres lu sur la photo ou tapé : stock du foyer qui le porte, sinon fiche du produit. */
export async function scanBarcode(input: string): Promise<ScanResult> {
  const barcode = typeof input === "string" ? normalizeBarcode(input) : null;
  if (!barcode) return { ok: false, message: "Code-barres invalide : vérifiez les chiffres sous les barres (8 ou 13 le plus souvent)." };
  await requireArea("stocks");
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_barcodes")
    .select("pack_quantity, product_name, brand, inventory:inventories!inner(id, name, unit, is_active)")
    .eq("household_id", household.id)
    .eq("barcode", barcode)
    .maybeSingle();
  if (error && error.code !== "PGRST116") {
    console.error("Code-barres :", error.code);
    return { ok: false, message: "Lecture des codes-barres impossible : la base n'est peut-être pas à jour (migration 0032)." };
  }
  if (data?.inventory?.is_active) {
    return {
      ok: true,
      barcode,
      known: {
        inventory_id: data.inventory.id,
        name: data.inventory.name,
        unit: data.inventory.unit,
        pack_quantity: data.pack_quantity == null ? null : Number(data.pack_quantity),
        product_name: data.product_name,
        brand: data.brand,
      },
      product: null,
    };
  }
  if (!(await consumeRateLimit("barcode"))) return { ok: false, message: RATE_LIMIT_MESSAGE };
  const found = await lookupOpenFacts(barcode);
  if (!found.ok) return { ok: true, barcode, known: null, product: null, lookupFailed: true };
  const p = found.product;
  return {
    ok: true,
    barcode,
    known: null,
    product: p && {
      barcode,
      name: p.name,
      brand: p.brand,
      quantityLabel: p.quantityLabel,
      category: p.category,
      packQuantity: p.packQuantity,
      sizeLabel: p.sizeLabel,
      mlPerUnit: p.mlPerUnit,
      image: p.image,
      source: p.source,
    },
  };
}

/** Associe le code-barres à un stock (contenance du paquet) et ajoute les paquets achetés. */
export async function scanPurchase(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = scanPurchaseSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const p = parsed.data;
  const { inventory, household, supabase } = await ownInventory(p.inventory_id);
  if (!inventory) return { status: "error", message: "Stock introuvable.", values };
  const link = await supabase.from("inventory_barcodes").upsert(
    { household_id: household.id, barcode: p.barcode, inventory_id: inventory.id, pack_quantity: p.pack_quantity, product_name: p.product_name, brand: p.brand },
    { onConflict: "household_id,barcode" },
  );
  if (link.error) return { status: "error", message: "Le code-barres n'a pas pu être associé à ce stock.", values };
  if (p.packs > 0) {
    const quantity = Math.round(p.packs * p.pack_quantity * 100) / 100;
    const { error } = await supabase.from("inventory_movements").insert({
      household_id: household.id,
      inventory_id: inventory.id,
      kind: "purchase",
      quantity,
      occurred_at: new Date().toISOString(),
      note: (p.packs > 1 ? `Achat : ${p.packs} paquets (code-barres)` : "Achat : 1 paquet (code-barres)").slice(0, 200),
    });
    if (error) return { status: "error", message: "Code-barres associé, mais l'achat n'a pas pu être ajouté.", values };
    refresh();
    return { status: "success", message: `+${quantity.toLocaleString("fr-FR")} ${inventory.unit} dans « ${inventory.name} ».` };
  }
  refresh();
  return { status: "success", message: `Code-barres associé à « ${inventory.name} ».` };
}

/** Utilisation notée à la main : retire la quantité du stock. */
export async function recordUse(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = useSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { inventory, household, supabase } = await ownInventory(parsed.data.inventory_id);
  if (!inventory) return { status: "error", message: "Stock introuvable.", values };
  const { error } = await supabase.from("inventory_movements").insert({
    household_id: household.id,
    inventory_id: inventory.id,
    kind: "consumption",
    quantity: -parsed.data.quantity,
    occurred_at: new Date().toISOString(),
    note: "Utilisation",
  });
  if (error) return { status: "error", message: "L'utilisation n'a pas pu être enregistrée.", values };
  refresh();
  return { status: "success", message: `−${parsed.data.quantity.toLocaleString("fr-FR")} ${inventory.unit}.` };
}

/* ------------------------------ Liste de courses ------------------------------ */

export async function addShoppingItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = shoppingItemSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_list_items").insert({ ...parsed.data, household_id: household.id });
  if (error) return { status: "error", message: "L'article n'a pas pu être ajouté.", values };
  refresh();
  return { status: "success", message: "Article ajouté à la liste." };
}

/** Depuis une alerte de stock : ajoute l'article s'il n'est pas déjà à acheter. */
export async function addStockToShoppingList(inventoryId: string): Promise<{ ok: boolean; message: string }> {
  if (!z.uuid().safeParse(inventoryId).success) return { ok: false, message: "Stock introuvable." };
  const { inventory, household, supabase } = await ownInventory(inventoryId);
  if (!inventory) return { ok: false, message: "Stock introuvable." };
  const label = shoppingLabel(inventory);
  const { data: existing } = await supabase
    .from("shopping_list_items")
    .select("id")
    .eq("household_id", household.id)
    .eq("label", label)
    .is("done_at", null)
    .limit(1);
  if (existing?.length) return { ok: true, message: "Déjà sur la liste de courses." };
  const { error } = await supabase
    .from("shopping_list_items")
    .insert({ household_id: household.id, label, quantity: inventory.category === "diapers" ? "1 paquet" : null });
  if (error) return { ok: false, message: "L'article n'a pas pu être ajouté." };
  refresh();
  return { ok: true, message: "Ajouté à la liste de courses." };
}

export async function setShoppingItemDone(id: string, done: boolean): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase
    .from("shopping_list_items")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("household_id", household.id);
  if (error) return { ok: false };
  refresh();
  return { ok: true };
}

/** Supprime les articles cochés (confirmé dans l'interface). */
export async function clearDoneItems(): Promise<{ ok: boolean; count: number }> {
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_list_items")
    .delete()
    .eq("household_id", household.id)
    .not("done_at", "is", null)
    .select("id");
  if (error) return { ok: false, count: 0 };
  refresh();
  return { ok: true, count: data.length };
}
