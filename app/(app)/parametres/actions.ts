"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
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

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, members, user } = await getAppContext();
  if (String(formData.get("confirmation") ?? "").trim().toUpperCase() !== "SUPPRIMER") {
    return { status: "error", fieldErrors: { confirmation: ["Tapez SUPPRIMER pour confirmer."] } };
  }
  if (!(await consumeRateLimit("account_delete"))) return { status: "error", message: RATE_LIMIT_MESSAGE };

  const supabase = await createClient();
  // Seul parent du foyer : les fichiers du foyer sont effacés d'abord (API Storage),
  // pour ne rien laisser d'orphelin. En cas d'échec, rien n'est effacé.
  if (!members.some((m) => m.user_id !== user.id)) {
    for (const bucket of ["medical-documents", "baby-photos"] as const) {
      for (;;) {
        const { data: files, error } = await supabase.storage.from(bucket).list(household.id, { limit: 100 });
        if (error) return { status: "error", message: "Vos fichiers n'ont pas pu être effacés : rien n'a été supprimé. Réessayez." };
        if (!files.length) break;
        const { error: removeError } = await supabase.storage.from(bucket).remove(files.map((f) => `${household.id}/${f.name}`));
        if (removeError) return { status: "error", message: "Vos fichiers n'ont pas pu être effacés : rien n'a été supprimé. Réessayez." };
      }
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { status: "error", message: "Le compte n'a pas pu être supprimé. Réessayez plus tard." };
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/connexion?compte=supprime");
}
