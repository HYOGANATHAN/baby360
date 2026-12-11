import "server-only";

import { getCategories } from "@/lib/catalog/queries";
import { createClient } from "@/lib/supabase/server";

/** Listes des formulaires d'administration (catégories, marques, enseignes). */
export async function getAdminOptions() {
  const supabase = await createClient();
  const [categories, brands, retailers] = await Promise.all([
    getCategories(),
    supabase.from("brands").select("id, name").order("name"),
    supabase.from("retailers").select("id, name, is_active").order("name"),
  ]);
  return {
    categories: categories.map((c) => ({ value: c.id, label: c.name })),
    brands: (brands.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    retailers: (retailers.data ?? []).map((r) => ({ value: r.id, label: r.is_active ? r.name : `${r.name} (inactive)` })),
  };
}
