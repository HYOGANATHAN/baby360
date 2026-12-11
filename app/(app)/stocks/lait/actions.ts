"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { milkMoveSchema, milkStockSchema, milkUseSchema } from "@/lib/validation/family";

const values = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
const done = (message: string): FormState => {
  revalidatePath("/stocks/lait");
  return { status: "success", message };
};

export async function addMilk(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const v = values(formData);
  const parsed = milkStockSchema.safeParse(v);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values: v };
  const supabase = await createClient();
  const { error } = await supabase.from("breast_milk_stocks").insert({
    household_id: household.id,
    volume_ml: parsed.data.volume_ml,
    pumped_at: parsed.data.pumped_at.toISOString(),
    storage: parsed.data.storage,
  });
  if (error) return { status: "error", message: "Le contenant n'a pas pu être ajouté.", values: v };
  return done("Lait ajouté au stock.");
}

/** Utilisation (biberon) d'une partie ou de tout le contenant. */
export async function recordMilkUse(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const v = values(formData);
  const parsed = milkUseSchema.safeParse(v);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values: v };
  const supabase = await createClient();
  const { error } = await supabase.from("breast_milk_movements").insert({
    household_id: household.id,
    stock_id: parsed.data.stock_id,
    kind: "use",
    delta_ml: -parsed.data.volume_ml,
  });
  if (error) {
    const message = error.code === "23514" ? "C'est plus que le lait restant dans ce contenant." : "L'utilisation n'a pas pu être enregistrée.";
    return { status: "error", fieldErrors: error.code === "23514" ? { volume_ml: [message] } : undefined, message, values: v };
  }
  return done(`${parsed.data.volume_ml} ml utilisés.`);
}

/** Jette tout ce qui reste (délai dépassé, lait tourné…). L'historique est conservé. */
export async function discardMilk(stockId: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(stockId).success) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.from("breast_milk_stock_levels").select("remaining_ml").eq("id", stockId).maybeSingle();
  const remaining = data?.remaining_ml ?? 0;
  if (remaining <= 0) return { ok: false };
  const { error } = await supabase
    .from("breast_milk_movements")
    .insert({ household_id: household.id, stock_id: stockId, kind: "discard", delta_ml: -remaining });
  if (error) return { ok: false };
  revalidatePath("/stocks/lait");
  return { ok: true };
}

/** Change le lieu de conservation (ex. réfrigérateur → congélateur). */
export async function moveMilk(stockId: string, storage: string): Promise<{ ok: boolean }> {
  await getAppContext();
  const parsed = milkMoveSchema.safeParse({ stock_id: stockId, storage });
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("breast_milk_stocks")
    .update({ storage: parsed.data.storage })
    .eq("id", parsed.data.stock_id)
    .select("id");
  if (error || !data?.length) return { ok: false };
  revalidatePath("/stocks/lait");
  return { ok: true };
}
