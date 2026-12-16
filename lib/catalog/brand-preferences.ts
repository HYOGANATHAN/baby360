import "server-only";
import { cache } from "react";
import { getAppContext } from "@/lib/auth/dal";
import { type CompareItemId, isCompareItem } from "@/lib/catalog/compare-items";
import { createClient } from "@/lib/supabase/server";

/**
 * Marques préférées du foyer, par produit du comparateur (1 à 3 ; aucune
 * ligne : toutes les marques). Tant que les migrations 0030 et 0031 ne sont pas
 * appliquées, la lecture échoue sans bloquer la page : aucune préférence.
 */
export const getBrandPreferences = cache(async (): Promise<Partial<Record<CompareItemId, string[]>>> => {
  const { household } = await getAppContext();
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_preferences").select("item, brands").eq("household_id", household.id);
  if (error || !data) return {};
  return Object.fromEntries(data.filter((r) => isCompareItem(r.item)).map((r) => [r.item, r.brands]));
});
