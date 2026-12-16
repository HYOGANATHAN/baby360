import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Lecture du catalogue partagé. RLS : tout parent connecté lit les produits,
 * offres et promotions actifs ; un administrateur voit aussi les inactifs,
 * d'où le filtre explicite `is_active` pour les écrans des parents.
 */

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

