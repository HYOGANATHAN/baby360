import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Lectures santé, documents, calendrier et famille (RLS : foyer de l'utilisateur). */

export async function getMedicalRecords(babyId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medical_records")
    .select("id, kind, title, details, occurred_on, status, created_at")
    .eq("baby_id", babyId)
    .order("occurred_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger le dossier de santé.");
  return data ?? [];
}
export type MedicalRecordRow = Awaited<ReturnType<typeof getMedicalRecords>>[number];

export async function getDocuments(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medical_documents")
    .select("id, title, doc_type, baby_id, document_date, expires_on, comment, mime_type, size_bytes, created_at")
    .eq("household_id", householdId)
    .order("document_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger les documents.");
  return data ?? [];
}
export type DocumentRow = Awaited<ReturnType<typeof getDocuments>>[number];

export async function getAppointmentsBetween(householdId: string, from: Date, to: Date) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select("id, title, kind, baby_id, starts_at, ends_at, location, notes, reminders(id, remind_at, done_at)")
    .eq("household_id", householdId)
    .gte("starts_at", from.toISOString())
    .lt("starts_at", to.toISOString())
    .order("starts_at");
  if (error) throw new Error("Impossible de charger le calendrier.");
  return data ?? [];
}
export type AppointmentRow = Awaited<ReturnType<typeof getAppointmentsBetween>>[number];

/** Rappels non faits, échus ou à venir dans les 7 jours. */
export async function getDueReminders(householdId: string, now: Date) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reminders")
    .select("id, title, remind_at, appointment:appointments(id, title, starts_at)")
    .eq("household_id", householdId)
    .is("done_at", null)
    .lte("remind_at", new Date(now.getTime() + 7 * 86_400_000).toISOString())
    .order("remind_at");
  if (error) throw new Error("Impossible de charger les rappels.");
  return data ?? [];
}

export async function getTasks(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("family_tasks")
    .select("id, title, assigned_to, due_on, done_at, created_at")
    .eq("household_id", householdId)
    .order("created_at");
  if (error) throw new Error("Impossible de charger les tâches.");
  return data ?? [];
}

export async function getPendingInvitations(householdId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_invitations")
    .select("id, email, expires_at, created_at, relation, relation_label, first_name")
    .eq("household_id", householdId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger les invitations.");
  return data ?? [];
}
