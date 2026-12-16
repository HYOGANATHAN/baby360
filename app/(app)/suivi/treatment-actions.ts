"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { MAX_PHOTO_BYTES } from "@/lib/health";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { checkUpload, removeFromStorage, uploadToHousehold } from "@/lib/storage";
import { SLOT_LABELS, dosesOn, isSlot } from "@/lib/health/treatments";
import { treatmentSchema } from "@/lib/health/treatment-schema";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey, startOfParisDay } from "@/lib/time";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";

const uuid = z.uuid();

async function assertBaby(babyId: unknown) {
  const id = uuid.safeParse(babyId);
  const babies = await getBabies();
  return id.success && babies.some((b) => b.id === id.data) ? id.data : null;
}

/** Message d'erreur : signale une base pas encore à jour (migration manquante) plutôt qu'un échec vague. */
function saveError(error: { code?: string; message?: string }, fallback: string): string {
  // 42P01 / PGRST205 : table absente ; 42703 / PGRST204 : colonne absente
  if (["42P01", "PGRST205", "42703", "PGRST204"].includes(error.code ?? "")) {
    return "La base de données n'est pas à jour : les migrations 0024 et 0025 (traitements) doivent être appliquées.";
  }
  if (error.code === "23514") return "Ces valeurs ne sont pas acceptées. Vérifiez les heures et les dates.";
  if (error.code === "42501") return "Vous n'avez pas le droit de modifier le suivi de ce bébé.";
  return fallback;
}

const fields = (fd: FormData) => Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** Crée ou modifie un traitement (médicament sur plusieurs jours), avec sa photo facultative. */
export async function saveTreatment(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, user } = await getAppContext();
  const babyId = await assertBaby(formData.get("baby_id"));
  if (!babyId) return { status: "error", message: "Bébé introuvable." };
  const values = fields(formData);
  const parsed = treatmentSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  // Photo du médicament : vérifiée (taille, type réel) avant tout enregistrement.
  const rawPhoto = formData.get("photo");
  let photoPath: string | null = null;
  if (rawPhoto instanceof File && rawPhoto.size > 0) {
    if (user.isAnonymous) return { status: "error", fieldErrors: { photo: [TRIAL_LOCKED.upload] }, values };
    const file = await checkUpload(rawPhoto, MAX_PHOTO_BYTES, ["image/jpeg", "image/png", "image/webp"]);
    if (!file.ok) return { status: "error", fieldErrors: { photo: [file.error] }, values };
    if (!(await consumeRateLimit("photo"))) return { status: "error", message: RATE_LIMIT_MESSAGE, values };
    photoPath = await uploadToHousehold("baby-photos", household.id, file);
    if (!photoPath) return { status: "error", fieldErrors: { photo: ["La photo n'a pas pu être envoyée. Réessayez."] }, values };
  }
  const discardUpload = async () => {
    if (photoPath) await removeFromStorage("baby-photos", photoPath);
  };
  const row = { ...parsed.data, ...(photoPath ? { photo_path: photoPath } : {}) };

  const supabase = await createClient();
  const id = uuid.safeParse(formData.get("id"));
  if (id.success) {
    const { data: before } = await supabase.from("treatments").select("photo_path").eq("id", id.data).maybeSingle();
    const { data, error } = await supabase.from("treatments").update(row).eq("id", id.data).eq("baby_id", babyId).select("id");
    if (error || !data.length) {
      await discardUpload();
      return { status: "error", message: error ? saveError(error, "Le traitement n'a pas pu être modifié.") : "Ce traitement n'existe plus.", values };
    }
    if (photoPath && before?.photo_path) await removeFromStorage("baby-photos", before.photo_path);
  } else {
    const { error } = await supabase.from("treatments").insert({ ...row, household_id: household.id, baby_id: babyId });
    if (error) {
      await discardUpload();
      console.error("Traitement non enregistré :", error.code, error.message);
      return { status: "error", message: saveError(error, "Le traitement n'a pas pu être enregistré."), values };
    }
  }
  revalidatePath("/", "layout");
  return { status: "success", message: id.success ? "Traitement modifié." : `Traitement enregistré : ${parsed.data.name}.` };
}

/** Supprime un traitement. Les prises déjà notées restent dans l'historique. */
export async function deleteTreatment(id: string): Promise<{ ok: boolean }> {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("treatments").delete().eq("id", parsed.data).select("id, photo_path");
  if (!error && data[0]?.photo_path) await removeFromStorage("baby-photos", data[0].photo_path);
  revalidatePath("/", "layout");
  return { ok: !error && data.length > 0 };
}

/** Note la prise d'un traitement pour un moment de la journée (matin, midi, soir), à l'heure actuelle. */
export async function giveTreatmentDose(treatmentId: string, slot: string): Promise<{ ok: boolean; message: string }> {
  const { household } = await getAppContext();
  const id = uuid.safeParse(treatmentId);
  if (!id.success || !isSlot(slot)) return { ok: false, message: "Prise invalide." };
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("treatments")
    .select("id, baby_id, name, dose, starts_on, ends_on, morning, noon, evening, morning_at, noon_at, evening_at")
    .eq("id", id.data)
    .maybeSingle();
  if (!t) return { ok: false, message: "Ce traitement n'existe plus." };

  const now = new Date();
  const today = parisDayKey(now);
  const dose = dosesOn(t, today).find((d) => d.slot === slot);
  if (!dose) return { ok: false, message: "Pas de prise prévue à ce moment aujourd'hui." };

  // Une seule prise notée par moment et par jour, même si les deux parents cliquent.
  const { data: already } = await supabase
    .from("baby_events")
    .select("id")
    .eq("baby_id", t.baby_id)
    .eq("type", "medication")
    .gte("started_at", startOfParisDay(today).toISOString())
    .eq("data->>treatment_id", t.id)
    .eq("data->>slot", slot)
    .limit(1);
  if (already?.length) return { ok: true, message: `${t.name} (${SLOT_LABELS[slot].toLowerCase()}) : déjà notée aujourd'hui.` };

  const { error } = await supabase.from("baby_events").insert({
    household_id: household.id,
    baby_id: t.baby_id,
    type: "medication",
    started_at: now.toISOString(),
    data: { name: t.name, ...(t.dose ? { dose: t.dose } : {}), treatment_id: t.id, slot, count: dose.count },
  });
  if (error) return { ok: false, message: "La prise n'a pas pu être notée." };
  revalidatePath("/", "layout");
  return { ok: true, message: `${t.name} (${SLOT_LABELS[slot].toLowerCase()}) : prise notée.` };
}
