"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccess, getAppContext, getSessionUser } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { requestOrigin } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { invitationSchema, memberSchema, taskSchema } from "@/lib/validation/family";

/** Famille : membres (papa, maman, autres), droits on/off par domaine, invitations, tâches partagées. */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([k, v]) => typeof v === "string" && k !== "areas")) as Record<string, string>;

/** Champs du rôle et des domaines cochés (plusieurs cases « areas »). */
const memberInput = (fd: FormData) => ({ ...formValues(fd), areas: fd.getAll("areas").filter((v) => typeof v === "string") });

/** Messages lisibles pour les refus de la base (les règles y sont appliquées). */
function householdError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  if (message.includes("complet")) return "Le foyer est complet : 8 membres au maximum, invitations en attente comprises.";
  if (message.includes("fait déjà partie")) return "Cette personne fait déjà partie du foyer.";
  if (message.includes("gestion du foyer")) return "Seul le créateur du foyer peut confier ou retirer « Gérer le foyer ».";
  if (message.includes("garde tous les droits")) return "Le créateur du foyer garde tous les droits.";
  if (message.includes("propres droits")) return "Vos propres droits sont réglés par un autre membre qui gère le foyer.";
  if (message.includes("gère le foyer")) return "Seul un membre qui gère le foyer peut faire cela.";
  return fallback;
}

export type InvitationState = FormState & { link?: string; email?: string; firstName?: string };

/**
 * Crée l'invitation (jeton aléatoire, seule son empreinte est stockée) et
 * renvoie le lien une seule fois. Le jeton est placé après « # » : il n'est
 * jamais envoyé au serveur ni conservé dans les journaux.
 */
export async function createInvitation(_prev: InvitationState, formData: FormData): Promise<InvitationState> {
  const { canManage } = await getAccess();
  const values = formValues(formData);
  if (!canManage) return { status: "error", message: "Seul un membre qui gère le foyer peut inviter.", values };
  if ((await getSessionUser())?.isAnonymous) return { status: "error", message: TRIAL_LOCKED.invitation, values };
  const parsed = invitationSchema.safeParse(memberInput(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  if (!(await consumeRateLimit("invitation"))) return { status: "error", message: RATE_LIMIT_MESSAGE, values };
  const { first_name, email, relation, relation_label, areas } = parsed.data;
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_household_invitation", {
    p_email: email,
    p_relation: relation,
    p_relation_label: relation === "autre" ? (relation_label ?? undefined) : undefined,
    p_permissions: areas,
    p_first_name: first_name,
  });
  if (error || !token) return { status: "error", message: householdError(error?.message, "L'invitation n'a pas pu être créée."), values };
  revalidatePath("/famille");
  return { status: "success", message: "Invitation créée.", link: `${await requestOrigin()}/rejoindre#${token}`, email, firstName: first_name };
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

/**
 * Rôle d'un membre (soi-même, ou un autre si l'on gère le foyer) et ses droits on/off
 * (seulement pour un autre membre, si l'on gère le foyer).
 */
export async function updateMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await getAppContext();
  const { canManage } = await getAccess();
  const values = formValues(formData);
  const parsed = memberSchema.safeParse(memberInput(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { user_id, relation, relation_label, areas } = parsed.data;
  const self = user_id === user.id;
  if (!self && !canManage) return { status: "error", message: "Seul un membre qui gère le foyer peut modifier un autre membre.", values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_household_member", {
    p_user_id: user_id,
    p_relation: relation,
    p_relation_label: relation === "autre" ? (relation_label ?? "") : "",
    // droits : seulement pour un autre membre (personne ne règle les siens)
    p_permissions: self || formData.get("with_areas") !== "1" ? undefined : areas,
  });
  if (error) return { status: "error", message: householdError(error.message, "Les modifications n'ont pas pu être enregistrées."), values };
  revalidatePath("/", "layout");
  return { status: "success", message: "Membre mis à jour." };
}

/** Un membre qui gère le foyer retire quelqu'un (confirmé dans l'interface). */
export async function removeMember(userId: string): Promise<{ ok: boolean; message?: string }> {
  const { user } = await getAppContext();
  if (!z.uuid().safeParse(userId).success || userId === user.id) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_household_member", { p_user_id: userId });
  if (error) return { ok: false, message: householdError(error.message, "Ce membre n'a pas pu être retiré.") };
  revalidatePath("/famille");
  return { ok: true };
}

/** Un membre (non créateur) quitte le foyer ; il retrouve un foyer vide. */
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
