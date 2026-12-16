"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { CONTACT_KINDS } from "@/lib/care/contacts";
import { careContactSchema } from "@/lib/care/contact-schema";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { MAX_DOCUMENT_BYTES } from "@/lib/health";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { checkUpload, removeFromStorage, uploadToHousehold } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";
import { documentSchema, medicalRecordSchema } from "@/lib/validation/family";

/** Dossier de santé et documents du foyer (RLS + contrôle du foyer ici). */

const formValues = (fd: FormData) =>
  Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

async function ownBaby(babyId: string | null) {
  if (!babyId) return true;
  return (await getBabies()).some((b) => b.id === babyId);
}

export async function saveMedicalRecord(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = medicalRecordSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  if (!(await ownBaby(row.baby_id))) return { status: "error", message: "Bébé introuvable.", values };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("medical_records").update(row).eq("id", id).eq("household_id", household.id).select("id")
    : await supabase.from("medical_records").insert({ ...row, household_id: household.id }).select("id");
  if (error || !data?.length) return { status: "error", message: "L'enregistrement n'a pas abouti.", values };
  revalidatePath("/sante");
  return { status: "success", message: id ? "Modification enregistrée." : "Ajouté au dossier." };
}

export async function deleteMedicalRecord(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("medical_records").delete().eq("id", id).eq("household_id", household.id).select("id");
  if (error || !data.length) return { ok: false };
  revalidatePath("/sante");
  return { ok: true };
}

export async function uploadDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, user } = await getAppContext();
  if (user.isAnonymous) return { status: "error", message: TRIAL_LOCKED.upload };
  const values = formValues(formData);
  const parsed = documentSchema.safeParse(values);
  const file = await checkUpload(formData.get("file"), MAX_DOCUMENT_BYTES, ["application/pdf", "image/jpeg", "image/png", "image/webp"]);
  const fieldErrors = (parsed.success ? {} : toFieldErrors(parsed.error)) ?? {};
  if (!file.ok) fieldErrors.file = [file.error];
  if (!parsed.success || !file.ok) return { status: "error", fieldErrors, values };
  if (!(await ownBaby(parsed.data.baby_id))) return { status: "error", message: "Bébé introuvable.", values };
  if (!(await consumeRateLimit("document"))) return { status: "error", message: RATE_LIMIT_MESSAGE, values };

  const path = await uploadToHousehold("medical-documents", household.id, file);
  if (!path) return { status: "error", message: "Le fichier n'a pas pu être envoyé. Réessayez.", values };
  const supabase = await createClient();
  const { error } = await supabase.from("medical_documents").insert({
    ...parsed.data,
    household_id: household.id,
    storage_path: path,
    mime_type: file.mime,
    size_bytes: file.size,
  });
  if (error) {
    await removeFromStorage("medical-documents", path);
    return { status: "error", message: "Le document n'a pas pu être enregistré.", values };
  }
  revalidatePath("/sante", "layout");
  return { status: "success", message: "Document ajouté." };
}

/** Suppression définitive (confirmée dans l'interface) : fiche puis fichier. */
export async function deleteDocument(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medical_documents")
    .delete()
    .eq("id", id)
    .eq("household_id", household.id)
    .select("storage_path");
  if (error || !data.length) return { ok: false };
  await removeFromStorage("medical-documents", data[0].storage_path);
  revalidatePath("/sante", "layout");
  return { ok: true };
}

/* ------------------------------ Mes soignants ------------------------------ */

export async function saveCareContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const values = formValues(formData);
  const parsed = careContactSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("care_contacts").update(row).eq("id", id).eq("household_id", household.id).select("id")
    : await supabase.from("care_contacts").insert({ ...row, household_id: household.id }).select("id");
  if (error || !data?.length) return { status: "error", message: "L'enregistrement n'a pas abouti.", values };
  revalidatePath("/sante", "layout");
  return { status: "success", message: id ? "Modification enregistrée." : `${CONTACT_KINDS[row.kind]} ajouté.` };
}

export async function deleteCareContact(id: string): Promise<{ ok: boolean }> {
  const { household } = await getAppContext();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("care_contacts").delete().eq("id", id).eq("household_id", household.id).select("id");
  if (error || !data.length) return { ok: false };
  revalidatePath("/sante", "layout");
  return { ok: true };
}
