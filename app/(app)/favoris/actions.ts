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

const COLUMN = { product: "product_id", promotion: "promotion_id", care_place: "care_place_id" } as const;
const PAGE = { product: "/comparateur", promotion: "/promotions", care_place: "/sante/trouver" } as const;

/** Ajoute ou retire un favori. Les favoris sont personnels (RLS : user_id = auth.uid()). */
export async function setFavorite(target: FavoriteTarget, id: string, on: boolean): Promise<{ ok: boolean }> {
  await requireUser();
  const parsed = input.safeParse({ target, id, on });
  if (!parsed.success) return { ok: false };
  const { data: fav } = parsed;
  const column = COLUMN[fav.target];
  const supabase = await createClient();
  if (fav.on) {
    let row: { product_id?: string; promotion_id?: string; care_place_id?: string; care_place_label?: string } = {
      [column]: fav.id,
    };
    if (fav.target === "care_place") {
      // Le nom vient de l'annuaire, jamais du navigateur.
      const { data: place } = await supabase.from("care_places").select("name").eq("id", fav.id).maybeSingle();
      if (!place) return { ok: false };
      row = { care_place_id: fav.id, care_place_label: place.name };
    }
    const { error } = await supabase.from("favorites").insert(row);
    // 23505 : déjà en favori (double clic, autre onglet) — résultat identique.
    if (error && error.code !== "23505") return { ok: false };
  } else {
    const { error } = await supabase.from("favorites").delete().eq(column, fav.id);
    if (error) return { ok: false };
  }
  revalidatePath(PAGE[fav.target], "layout");
  return { ok: true };
}
