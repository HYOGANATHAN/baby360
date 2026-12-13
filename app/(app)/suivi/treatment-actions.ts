"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { SLOT_LABELS, dosesOn, isSlot, treatmentSchema } from "@/lib/health/treatments";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey, startOfParisDay } from "@/lib/time";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";

const uuid = z.uuid();

async function assertBaby(babyId: unknown) {
  const id = uuid.safeParse(babyId);
  const babies = await getBabies();
  return id.success && babies.some((b) => b.id === id.data) ? id.data : null;
}

const fields = (fd: FormData) => Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;

/** Crée ou modifie un traitement (médicament sur plusieurs jours). */
export async function saveTreatment(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const babyId = await assertBaby(formData.get("baby_id"));
  if (!babyId) return { status: "error", message: "Bébé introuvable." };
  const values = fields(formData);
  const parsed = treatmentSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createClient();
  const id = uuid.safeParse(formData.get("id"));
  if (id.success) {
    const { data, error } = await supabase.from("treatments").update(parsed.data).eq("id", id.data).eq("baby_id", babyId).select("id");
    if (error || !data.length) return { status: "error", message: "Le traitement n'a pas pu être modifié.", values };
  } else {
    const { error } = await supabase.from("treatments").insert({ ...parsed.data, household_id: household.id, baby_id: babyId });
    if (error) return { status: "error", message: "Le traitement n'a pas pu être enregistré.", values };
  }
  revalidatePath("/", "layout");
  return { status: "success", message: id.success ? "Traitement modifié." : `Traitement enregistré : ${parsed.data.name}.` };
}

/** Supprime un traitement. Les prises déjà notées restent dans l'historique. */
export async function deleteTreatment(id: string): Promise<{ ok: boolean }> {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("treatments").delete().eq("id", parsed.data).select("id");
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
