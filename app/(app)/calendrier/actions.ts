"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { reminderAt } from "@/lib/calendar";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { appointmentSchema, reminderSchema } from "@/lib/validation/family";

/** Calendrier partagé et rappels (affichés dans l'application, sans notification externe). */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

function refresh() {
  revalidatePath("/calendrier");
  revalidatePath("/tableau-de-bord");
}

export async function saveAppointment(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = appointmentSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, reminder, starts_at, ends_at, ...rest } = parsed.data;
  if (rest.baby_id && !(await getBabies()).some((b) => b.id === rest.baby_id)) return { status: "error", message: "Bébé introuvable.", values };
  const row = { ...rest, starts_at: starts_at.toISOString(), ends_at: ends_at?.toISOString() ?? null };
  const supabase = await createClient();

  let appointmentId = id;
  if (id) {
    const { data, error } = await supabase.from("appointments").update(row).eq("id", id).eq("household_id", household.id).select("id");
    if (error || !data.length) return { status: "error", message: "Le rendez-vous n'a pas pu être modifié.", values };
  } else {
    const { data, error } = await supabase.from("appointments").insert({ ...row, household_id: household.id }).select("id").single();
    if (error || !data) return { status: "error", message: "Le rendez-vous n'a pas pu être enregistré.", values };
    appointmentId = data.id;
  }

  // Rappel : remplacé par le nouveau choix (les rappels déjà faits restent dans l'historique).
  if (id) await supabase.from("reminders").delete().eq("appointment_id", id).eq("household_id", household.id).is("done_at", null);
  const at = reminderAt(starts_at, reminder);
  if (at) {
    const { error } = await supabase
      .from("reminders")
      .insert({ household_id: household.id, appointment_id: appointmentId!, title: `Rappel : ${row.title}`.slice(0, 120), remind_at: at.toISOString() });
    if (error) return { status: "error", message: "Rendez-vous enregistré, mais le rappel n'a pas pu être créé.", values };
  }
  refresh();
  return { status: "success", message: id ? "Rendez-vous modifié." : "Rendez-vous ajouté." };
}

/** Suppression définitive (confirmée dans l'interface) ; ses rappels suivent. */
export async function deleteAppointment(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").delete().eq("id", id).eq("household_id", household.id).select("id");
  if (error || !data.length) return { ok: false };
  refresh();
  return { ok: true };
}

export async function saveReminder(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = reminderSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { error } = await supabase
    .from("reminders")
    .insert({ household_id: household.id, title: parsed.data.title, remind_at: parsed.data.remind_at.toISOString() });
  if (error) return { status: "error", message: "Le rappel n'a pas pu être enregistré.", values };
  refresh();
  return { status: "success", message: "Rappel ajouté." };
}

export async function markReminderDone(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reminders")
    .update({ done_at: new Date().toISOString() })
    .eq("id", id)
    .eq("household_id", household.id)
    .select("id");
  if (error || !data.length) return { ok: false };
  refresh();
  return { ok: true };
}
