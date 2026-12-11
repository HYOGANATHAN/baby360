"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { type FormState, passwordRule, toFieldErrors } from "@/lib/validation/auth";
import { type AdminTablePage, type AdminUser, adminDbError, fromInputValue, isTableName } from "@/lib/admin/console";

/**
 * Console d'administration. Triple contrôle : requireAdmin (404 sinon), les
 * fonctions SQL admin_* (refus 42501 pour un non-administrateur) et le
 * journal d'audit. Aucun mot de passe n'est journalisé ni renvoyé.
 */

type ActionResult = { ok: boolean; message: string };
const uuid = z.uuid({ error: "Identifiant invalide." });
const BUCKETS = ["medical-documents", "baby-photos"] as const;
type Supabase = Awaited<ReturnType<typeof createClient>>;

async function findUser(supabase: Supabase, id: string): Promise<AdminUser | null> {
  const { data } = await supabase.rpc("admin_users", { p_search: id, p_limit: 1, p_offset: 0 });
  return ((data as { rows: AdminUser[] } | null)?.rows ?? []).find((u) => u.id === id) ?? null;
}

/** Supprime tous les fichiers d'un foyer (politique de stockage « administrateur »). */
async function removeHouseholdFiles(supabase: Supabase, householdId: string): Promise<boolean> {
  for (const bucket of BUCKETS) {
    for (;;) {
      const { data: files, error } = await supabase.storage.from(bucket).list(householdId, { limit: 100 });
      if (error) return false;
      if (!files?.length) break;
      const { error: removeError } = await supabase.storage.from(bucket).remove(files.map((f) => `${householdId}/${f.name}`));
      if (removeError) return false;
      if (files.length < 100) break;
    }
  }
  return true;
}

function refreshAdmin() {
  revalidatePath("/admin", "layout");
}

// -----------------------------------------------------------------------------
// Comptes
// -----------------------------------------------------------------------------
const passwordSchema = z
  .object({ user_id: uuid, password: passwordRule, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: "Les deux mots de passe sont différents.", path: ["confirm"] });

export async function setUserPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_password", { p_user: parsed.data.user_id, p_password: parsed.data.password });
  if (error) return { status: "error", message: adminDbError(error) };
  return { status: "success", message: "Mot de passe modifié. Ses sessions ouvertes ont été fermées." };
}

export async function setUserBlocked(userId: string, blocked: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(userId).success) return { ok: false, message: "Identifiant invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_blocked", { p_user: userId, p_blocked: blocked });
  if (error) return { ok: false, message: adminDbError(error) };
  refreshAdmin();
  return { ok: true, message: blocked ? "Compte bloqué : il ne peut plus se connecter." : "Compte débloqué." };
}

export async function setUserAdmin(userId: string, isAdmin: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(userId).success) return { ok: false, message: "Identifiant invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_admin", { p_user: userId, p_is_admin: isAdmin });
  if (error) return { ok: false, message: adminDbError(error) };
  refreshAdmin();
  return { ok: true, message: isAdmin ? "Rôle administrateur donné." : "Rôle administrateur retiré." };
}

export async function deleteUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "").trim().toLowerCase();
  if (!uuid.safeParse(userId).success) return { status: "error", message: "Identifiant invalide." };
  if (userId === user.id) return { status: "error", message: "Pour votre propre compte, passez par Paramètres." };
  const supabase = await createClient();
  const target = await findUser(supabase, userId);
  if (!target) return { status: "error", message: "Compte introuvable." };
  if (!target.email || confirmation !== target.email.toLowerCase()) {
    return { status: "error", fieldErrors: { confirmation: ["Tapez exactement l'adresse e-mail du compte."] } };
  }
  // Seul membre du foyer : ses fichiers partent avec le foyer. On les efface d'abord.
  if (target.household_id && target.household_members <= 1) {
    const ok = await removeHouseholdFiles(supabase, target.household_id);
    if (!ok) return { status: "error", message: "Les fichiers du foyer n'ont pas pu être effacés : rien n'a été supprimé." };
  }
  const { data, error } = await supabase.rpc("admin_delete_user", { p_user: userId });
  if (error) return { status: "error", message: adminDbError(error) };
  refreshAdmin();
  return {
    status: "success",
    message: data === "left_shared" ? "Compte supprimé. Le foyer partagé reste aux autres membres." : "Compte et données supprimés.",
  };
}

// -----------------------------------------------------------------------------
// Données
// -----------------------------------------------------------------------------
/** Colonnes et types de la table (la base les lit dans son propre catalogue). */
async function getTableMeta(supabase: Supabase, table: string) {
  const { data, error } = await supabase.rpc("admin_table_rows", { p_table: table, p_search: "", p_limit: 1, p_offset: 0 });
  return { meta: error || !data ? null : (data as unknown as AdminTablePage), error };
}

function parseKey(raw: FormDataEntryValue | null): Record<string, unknown> | null {
  try {
    const key = JSON.parse(String(raw ?? ""));
    return key && typeof key === "object" && !Array.isArray(key) ? key : null;
  } catch {
    return null;
  }
}

export async function updateRow(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const table = String(formData.get("table") ?? "");
  const key = parseKey(formData.get("key"));
  if (!isTableName(table) || !key) return { status: "error", message: "Ligne invalide." };
  const supabase = await createClient();
  const { meta, error } = await getTableMeta(supabase, table);
  if (!meta) return { status: "error", message: adminDbError(error) };

  const changes: Record<string, unknown> = {};
  const fieldErrors: Record<string, string[]> = {};
  const values: Record<string, string> = {};
  for (const column of meta.columns.filter((c) => c.editable)) {
    const raw = formData.get(`c:${column.name}`);
    if (raw === null) continue;
    values[`c:${column.name}`] = String(raw);
    if (String(raw) === String(formData.get(`o:${column.name}`) ?? "")) continue; // inchangé
    try {
      changes[column.name] = fromInputValue(column, String(raw));
    } catch (e) {
      fieldErrors[`c:${column.name}`] = [(e as Error).message];
    }
  }
  if (Object.keys(fieldErrors).length) return { status: "error", fieldErrors, values };
  if (!Object.keys(changes).length) return { status: "error", message: "Aucune modification à enregistrer.", values };

  const { error: updateError } = await supabase.rpc("admin_update_row", {
    p_table: table,
    p_key: key as never,
    p_changes: changes as never,
  });
  if (updateError) return { status: "error", message: adminDbError(updateError), values };
  refreshAdmin();
  return { status: "success", message: "Ligne modifiée." };
}

export async function deleteRow(table: string, key: Record<string, unknown>, filePath?: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (!isTableName(table) || !key || typeof key !== "object") return { ok: false, message: "Ligne invalide." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_row", { p_table: table, p_key: key as never });
  if (error) return { ok: false, message: adminDbError(error) };

  // Fichier rattaché à la ligne (document médical, photo) ou à tout un foyer.
  let filesOk = true;
  if (table === "households" && typeof key.id === "string") {
    filesOk = await removeHouseholdFiles(supabase, key.id);
  } else if (filePath && /^[0-9a-f-]{36}\/[\w.-]+$/.test(filePath)) {
    const bucket = table === "medical_documents" ? "medical-documents" : table === "babies" || table === "baby_events" ? "baby-photos" : null;
    if (bucket) filesOk = !(await supabase.storage.from(bucket).remove([filePath])).error;
  }
  refreshAdmin();
  return filesOk
    ? { ok: true, message: "Ligne supprimée." }
    : { ok: true, message: "Ligne supprimée, mais le fichier associé n'a pas pu être effacé." };
}
