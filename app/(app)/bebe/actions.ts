"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CURRENT_BABY_COOKIE, getAppContext, getBabies } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { MAX_PHOTO_BYTES } from "@/lib/health";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { checkUpload, removeFromStorage, uploadToHousehold } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey, parisLocalToDate } from "@/lib/time";
import { babySchema, growthSchema } from "@/lib/validation/baby";
import { type FormState, toFieldErrors } from "@/lib/validation/auth";

const babyCookie = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 365 };

export async function saveBaby(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const parsed = babySchema(parisDayKey(new Date())).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  const { id, ...fields } = parsed.data;
  const supabase = await createClient();
  let babyId = id;
  if (id) {
    const { data, error } = await supabase.from("babies").update(fields).eq("id", id).select("id");
    if (error || !data?.length) return { status: "error", message: "Le profil n'a pas pu être enregistré." };
  } else {
    const { data, error } = await supabase
      .from("babies")
      .insert({ ...fields, household_id: household.id })
      .select("id")
      .single();
    if (error || !data) return { status: "error", message: "Le profil n'a pas pu être créé." };
    babyId = data.id;
  }
  (await cookies()).set(CURRENT_BABY_COOKIE, babyId!, babyCookie);
  revalidatePath("/", "layout");
  if (!id) redirect("/tableau-de-bord?bebe=ajoute");
  return { status: "success", message: "Profil enregistré." };
}

/** Change le bébé affiché (foyer avec plusieurs enfants). */
export async function selectBaby(formData: FormData) {
  const babyId = z.uuid().safeParse(formData.get("baby_id"));
  const babies = await getBabies();
  if (babyId.success && babies.some((b) => b.id === babyId.data)) {
    (await cookies()).set(CURRENT_BABY_COOKIE, babyId.data, babyCookie);
  }
  revalidatePath("/", "layout");
}

export async function addGrowthRecord(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household } = await getAppContext();
  const babies = await getBabies();
  const babyId = String(formData.get("baby_id") ?? "");
  if (!babies.some((b) => b.id === babyId)) return { status: "error", message: "Bébé introuvable." };

  const parsed = growthSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };
  const { measured_on, ...measures } = parsed.data;
  if (measured_on > parisDayKey(new Date())) {
    return { status: "error", fieldErrors: { measured_on: ["La date ne peut pas être dans le futur."] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("growth_records").insert({
    ...measures,
    household_id: household.id,
    baby_id: babyId,
    measured_at: parisLocalToDate(`${measured_on}T12:00`)!.toISOString(),
  });
  if (error) return { status: "error", message: "La mesure n'a pas pu être enregistrée." };
  revalidatePath("/statistiques");
  return { status: "success", message: "Mesure enregistrée." };
}

/** Supprime une mesure saisie par erreur (droits vérifiés par la base). */
export async function deleteGrowthRecord(formData: FormData): Promise<{ ok: boolean }> {
  await getAppContext();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("growth_records").delete().eq("id", id.data).select("id");
  revalidatePath("/statistiques");
  return { ok: !error && (data?.length ?? 0) > 0 };
}

/** Photo du bébé : fichier privé du foyer (bucket baby-photos), type vérifié sur le contenu. */
export async function uploadBabyPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, user } = await getAppContext();
  if (user.isAnonymous) return { status: "error", message: TRIAL_LOCKED.upload };
  const babyId = z.uuid().safeParse(formData.get("baby_id"));
  if (!babyId.success) return { status: "error", message: "Bébé introuvable." };
  const baby = (await getBabies()).find((b) => b.id === babyId.data);
  if (!baby) return { status: "error", message: "Bébé introuvable." };
  const file = await checkUpload(formData.get("photo"), MAX_PHOTO_BYTES, ["image/jpeg", "image/png", "image/webp"]);
  if (!file.ok) return { status: "error", fieldErrors: { photo: [file.error] } };
  if (!(await consumeRateLimit("photo"))) return { status: "error", message: RATE_LIMIT_MESSAGE };

  const path = await uploadToHousehold("baby-photos", household.id, file);
  if (!path) return { status: "error", message: "La photo n'a pas pu être envoyée." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("babies").update({ photo_path: path }).eq("id", baby.id).select("id");
  if (error || !data?.length) {
    await removeFromStorage("baby-photos", path);
    return { status: "error", message: "La photo n'a pas pu être enregistrée." };
  }
  if (baby.photo_path) await removeFromStorage("baby-photos", baby.photo_path);
  revalidatePath("/", "layout");
  return { status: "success", message: "Photo enregistrée." };
}

export async function removeBabyPhoto(babyId: string): Promise<{ ok: boolean }> {
  const baby = (await getBabies()).find((b) => b.id === babyId);
  if (!baby?.photo_path) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("babies").update({ photo_path: null }).eq("id", baby.id).select("id");
  if (error || !data?.length) return { ok: false };
  await removeFromStorage("baby-photos", baby.photo_path);
  revalidatePath("/", "layout");
  return { ok: true };
}
