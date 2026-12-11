"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext } from "@/lib/auth/dal";
import { monthStart } from "@/lib/budget";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { budgetSchema, expenseSchema } from "@/lib/validation/stock";

/** Dépenses et budget mensuel du foyer (RLS : foyer de l'utilisateur). */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

function refresh() {
  revalidatePath("/budget");
  revalidatePath("/tableau-de-bord");
}

export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = expenseSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase.from("expenses").update(row).eq("id", id).eq("household_id", household.id).select("id");
    if (error || !data.length) return { status: "error", message: "La dépense n'a pas pu être modifiée.", values };
    refresh();
    return { status: "success", message: "Dépense modifiée." };
  }
  const { error } = await supabase.from("expenses").insert({ ...row, household_id: household.id });
  if (error) return { status: "error", message: "La dépense n'a pas pu être enregistrée.", values };
  refresh();
  return { status: "success", message: "Dépense ajoutée." };
}

/** Suppression d'une dépense (confirmée dans l'interface). Le stock n'est pas modifié. */
export async function deleteExpense(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("expenses").delete().eq("id", id).eq("household_id", household.id).select("id");
  if (error || !data.length) return { ok: false };
  refresh();
  return { ok: true };
}

export async function saveBudget(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = budgetSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase
    .from("budgets")
    .upsert({ household_id: household.id, month: monthStart(parsed.data.month), amount_eur: parsed.data.amount_eur }, { onConflict: "household_id,month" });
  if (error) return { status: "error", message: "Le budget n'a pas pu être enregistré.", values };
  refresh();
  return { status: "success", message: "Budget du mois enregistré." };
}
