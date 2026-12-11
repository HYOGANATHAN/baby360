"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

const input = z.object({
  target: z.enum(["product", "promotion"]),
  id: z.uuid(),
  on: z.boolean(),
});

/** Ajoute ou retire un favori. Les favoris sont personnels (RLS : user_id = auth.uid()). */
export async function setFavorite(target: "product" | "promotion", id: string, on: boolean): Promise<{ ok: boolean }> {
  await requireUser();
  const parsed = input.safeParse({ target, id, on });
  if (!parsed.success) return { ok: false };
  const column = parsed.data.target === "product" ? "product_id" : "promotion_id";
  const supabase = await createClient();
  if (parsed.data.on) {
    const { error } = await supabase.from("favorites").insert({ [column]: parsed.data.id });
    // 23505 : déjà en favori (double clic, autre onglet) — résultat identique.
    if (error && error.code !== "23505") return { ok: false };
  } else {
    const { error } = await supabase.from("favorites").delete().eq(column, parsed.data.id);
    if (error) return { ok: false };
  }
  revalidatePath(parsed.data.target === "product" ? "/comparateur" : "/promotions", "layout");
  return { ok: true };
}
