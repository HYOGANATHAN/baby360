"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAppContext } from "@/lib/auth/dal";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { requestOrigin } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { invitationSchema, taskSchema } from "@/lib/validation/family";

/** Famille : invitation du second parent, membres, tâches partagées. */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

export type InvitationState = FormState & { link?: string; email?: string };

/**
 * Crée l'invitation (jeton aléatoire, seule son empreinte est stockée) et
 * renvoie le lien une seule fois. Le jeton est placé après « # » : il n'est
 * jamais envoyé au serveur ni conservé dans les journaux.
 */
export async function createInvitation(_prev: InvitationState, formData: FormData): Promise<InvitationState> {
  await getAppContext();
  const values = formValues(formData);
  const parsed = invitationSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  if (!(await consumeRateLimit("invitation"))) return { status: "error", message: RATE_LIMIT_MESSAGE, values };
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_household_invitation", { p_email: parsed.data.email });
  if (error || !token) {
    const message =
      error?.message.includes("déjà deux parents") ? "Le foyer compte déjà deux parents, ou une invitation est en attente."
      : error?.message.includes("fait déjà partie") ? "Cette personne fait déjà partie du foyer."
      : "L'invitation n'a pas pu être créée.";
    return { status: "error", message, values };
  }
  revalidatePath("/famille");
  return { status: "success", message: "Invitation créée.", link: `${await requestOrigin()}/rejoindre#${token}`, email: parsed.data.email };
}

export async function revokeInvitation(id: string): Promise<{ ok: boolean }> {
  await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_household_invitation", { p_invitation_id: id });
  if (error) return { ok: false };
  revalidatePath("/famille");
  return { ok: true };
}

/** Le propriétaire retire l'autre parent (confirmé dans l'interface). */
export async function removeMember(userId: string): Promise<{ ok: boolean; message?: string }> {
  const { user } = await getAppContext();
  if (!z.uuid().safeParse(userId).success || userId === user.id) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_household_member", { p_user_id: userId });
  if (error) return { ok: false, message: "Ce parent n'a pas pu être retiré." };
  revalidatePath("/famille");
  return { ok: true };
}

/** Un parent (non propriétaire) quitte le foyer ; il retrouve un foyer vide. */
export async function leaveHousehold(): Promise<{ ok: boolean }> {
  const { user, members } = await getAppContext();
  if (members.find((m) => m.user_id === user.id)?.role === "owner") return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_household_member", { p_user_id: user.id });
  if (error) return { ok: false };
  redirect("/tableau-de-bord");
}

export async function saveTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, members } = await getAppContext();
  const values = formValues(formData);
  const parsed = taskSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  if (row.assigned_to && !members.some((m) => m.user_id === row.assigned_to)) {
    return { status: "error", fieldErrors: { assigned_to: ["Cette personne ne fait pas partie du foyer."] }, values };
  }
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("family_tasks").update(row).eq("id", id).eq("household_id", household.id).select("id")
    : await supabase.from("family_tasks").insert({ ...row, household_id: household.id }).select("id");
  if (error || !data?.length) return { status: "error", message: "La tâche n'a pas pu être enregistrée.", values };
  revalidatePath("/famille");
  revalidatePath("/tableau-de-bord");
  return { status: "success", message: id ? "Tâche modifiée." : "Tâche ajoutée." };
}

export async function setTaskDone(id: string, done: boolean): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("family_tasks")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("household_id", household.id)
    .select("id");
  if (error || !data.length) return { ok: false };
  revalidatePath("/famille");
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

export async function deleteTask(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("family_tasks").delete().eq("id", id).eq("household_id", household.id).select("id");
  if (error || !data.length) return { ok: false };
  revalidatePath("/famille");
  return { ok: true };
}
