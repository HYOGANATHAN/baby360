"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export type FavoriteTarget = "product" | "promotion" | "care_place";

const input = z.discriminatedUnion("target", [
  z.object({ target: z.enum(["product", "promotion"]), id: z.uuid(), on: z.boolean() }),
  // Identifiant d'annuaire : « finess:pmi:010007219 », « rpps:10001234567:… ».
  z.object({ target: z.literal("care_place"), id: z.string().regex(/^[a-z]+:[A-Za-z0-9:_-]{1,190}$/), on: z.boolean() }),
]);

/**
 * Ajoute ou retire un favori.
 * Produits et promotions : favoris personnels (RLS : user_id = auth.uid()).
 * Lieux de soins : favoris du foyer, partagés entre les parents (RLS : my_household_ids()).
 */
export async function setFavorite(target: FavoriteTarget, id: string, on: boolean): Promise<{ ok: boolean }> {
  await requireUser();
  const parsed = input.safeParse({ target, id, on });
  if (!parsed.success) return { ok: false };
  const fav = parsed.data;
  const supabase = await createClient();

  if (fav.target === "care_place") {
    if (fav.on) {
      const [{ data: householdId }, { data: place }] = await Promise.all([
        supabase.rpc("current_household_id"),
        // Le nom vient de l'annuaire, jamais du navigateur.
        supabase.from("care_places").select("name").eq("id", fav.id).maybeSingle(),
      ]);
      if (!householdId || !place) return { ok: false };
      const { error } = await supabase
        .from("household_care_favorites")
        .insert({ household_id: householdId, care_place_id: fav.id, care_place_label: place.name });
      // 23505 : déjà en favori (l'autre parent, double clic) — résultat identique.
      if (error && error.code !== "23505") return { ok: false };
    } else {
      const { error } = await supabase.from("household_care_favorites").delete().eq("care_place_id", fav.id);
      if (error) return { ok: false };
    }
    revalidatePath("/sante/trouver");
    return { ok: true };
  }

  const column = fav.target === "product" ? "product_id" : "promotion_id";
  if (fav.on) {
    const { error } = await supabase.from("favorites").insert({ [column]: fav.id });
    if (error && error.code !== "23505") return { ok: false };
  } else {
    const { error } = await supabase.from("favorites").delete().eq(column, fav.id);
    if (error) return { ok: false };
  }
  revalidatePath(fav.target === "product" ? "/comparateur" : "/promotions", "layout");
  return { ok: true };
}
