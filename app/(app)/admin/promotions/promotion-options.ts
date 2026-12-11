import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getAdminOptions } from "../produits/options";

/** Enseignes et produits proposés dans le formulaire de promotion. */
export async function getPromotionOptions() {
  const supabase = await createClient();
  const [{ retailers }, products] = await Promise.all([
    getAdminOptions(),
    supabase.from("products").select("id, name, size_label, brand:brands(name)").eq("is_active", true).order("name").limit(1000),
  ]);
  return {
    retailers,
    products: (products.data ?? []).map((p) => ({
      value: p.id,
      label: [p.brand?.name, p.name, p.size_label].filter(Boolean).join(" · "),
    })),
  };
}
