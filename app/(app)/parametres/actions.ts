"use server";

import { revalidatePath } from "next/cache";
import { getAppContext, requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type FormState, householdSchema, profileSchema, toFieldErrors } from "@/lib/validation/auth";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: parsed.data.displayName }).eq("id", user.id);
  if (error) return { status: "error", message: "Le profil n'a pas pu être enregistré." };
  revalidatePath("/", "layout");
  return { status: "success", message: "Profil enregistré." };
}

export async function updateHousehold(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const parsed = householdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  // RLS : seul le propriétaire du foyer peut le renommer ; sinon aucune ligne n'est modifiée.
  const { data, error } = await supabase
    .from("households")
    .update({ name: parsed.data.name })
    .eq("id", household.id)
    .select("id");
  if (error || !data?.length) return { status: "error", message: "Seul le propriétaire du foyer peut le renommer." };
  revalidatePath("/", "layout");
  return { status: "success", message: "Nom du foyer enregistré." };
}
