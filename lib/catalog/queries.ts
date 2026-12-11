import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Lecture du catalogue partagé. RLS : tout parent connecté lit les produits,
 * offres et promotions actifs ; un administrateur voit aussi les inactifs,
 * d'où le filtre explicite `is_active` pour les écrans des parents.
 */

export type CatalogOffer = {
  id: string;
  price_eur: number;
  promo_price_eur: number | null;
  shipping_eur: number | null;
  availability: string;
  merchant_url: string | null;
  checked_at: string;
  is_demo: boolean;
  is_active: boolean;
  retailer: { name: string; is_active: boolean } | null;
};

export type CatalogProduct = {
  id: string;
  name: string;
  range_name: string | null;
  size_label: string | null;
  weight_min_kg: number | null;
  weight_max_kg: number | null;
  units_per_pack: number | null;
  description: string | null;
  is_demo: boolean;
  last_verified_at: string | null;
  brand: { name: string } | null;
  category: { slug: string; name: string; kind: string; is_safety_critical: boolean };
  offers: CatalogOffer[];
  attributes: { key: string; value: string; unit: string | null; sort_order: number }[];
};

export type Category = { id: string; slug: string; name: string; kind: string; is_safety_critical: boolean };

export const getCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_categories")
    .select("id, slug, name, kind, is_safety_critical")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Impossible de charger les catégories.");
  return data;
});

const PRODUCT_SELECT = `id, name, range_name, size_label, weight_min_kg, weight_max_kg, units_per_pack, description, is_demo,
  last_verified_at, brand:brands(name), category:product_categories!inner(slug, name, kind, is_safety_critical),
  offers:product_offers(id, price_eur, promo_price_eur, shipping_eur, availability, merchant_url, checked_at, is_demo, is_active,
    retailer:retailers(name, is_active)),
  attributes:product_attributes(key, value, unit, sort_order)`;

/** Produits actifs d'un type de catégorie (ou d'une catégorie), avec leurs offres actives. */
export async function getCatalogProducts(filter: { kind: "diapers" | "equipment" } | { categorySlug: string }): Promise<CatalogProduct[]> {
  const supabase = await createClient();
  let query = supabase.from("products").select(PRODUCT_SELECT).eq("is_active", true);
  query = "kind" in filter ? query.eq("category.kind", filter.kind) : query.eq("category.slug", filter.categorySlug);
  const { data, error } = await query.order("name").limit(500);
  if (error) throw new Error("Impossible de charger le catalogue.");
  return (data as unknown as CatalogProduct[]).map((p) => ({
    ...p,
    offers: p.offers.filter((o) => o.is_active && o.retailer?.is_active !== false),
    attributes: [...p.attributes].sort((a, b) => a.sort_order - b.sort_order),
  }));
}

/** Favoris de l'utilisateur connecté (strictement personnels, RLS). */
export const getFavoriteIds = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("favorites").select("product_id, promotion_id");
  if (error) throw new Error("Impossible de charger les favoris.");
  return {
    products: new Set(data.flatMap((f) => (f.product_id ? [f.product_id] : []))),
    promotions: new Set(data.flatMap((f) => (f.promotion_id ? [f.promotion_id] : []))),
  };
});

/** Dernier poids connu d'un bébé : dernière mesure, sinon poids de naissance. */
export async function getLatestWeight(baby: { id: string; birth_weight_kg: number | null }): Promise<number | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("growth_records")
    .select("weight_kg")
    .eq("baby_id", baby.id)
    .not("weight_kg", "is", null)
    .order("measured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.weight_kg ?? baby.birth_weight_kg;
}

export type PromotionRow = {
  id: string;
  title: string;
  category: string;
  original_price_eur: number;
  promo_price_eur: number;
  discount_pct: number | null;
  starts_on: string;
  ends_on: string;
  conditions: string | null;
  merchant_url: string | null;
  is_demo: boolean;
  is_active: boolean;
  retailer: { id: string; name: string } | null;
  product: { name: string } | null;
};

/** Promotions visibles (RLS : en cours pour un parent ; toutes pour un administrateur). */
export async function getPromotions(): Promise<PromotionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("promotions")
    .select(
      "id, title, category, original_price_eur, promo_price_eur, discount_pct, starts_on, ends_on, conditions, merchant_url, is_demo, is_active, retailer:retailers(id, name), product:products(name)",
    )
    .order("ends_on")
    .limit(500);
  if (error) throw new Error("Impossible de charger les promotions.");
  return data as unknown as PromotionRow[];
}

