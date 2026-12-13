"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { MAX_PHOTO_BYTES } from "@/lib/health";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { checkUpload, removeFromStorage, uploadToHousehold } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { isRunning, isTimerType, parseEventForm, savedMessage } from "@/lib/tracking/events";
import { MAX_BOTTLE_ML, MAX_PRISES, prisesTotal, readPrises } from "@/lib/tracking/prises";
import { normalizeDecimal } from "@/lib/validation/number";
import type { FormState } from "@/lib/validation/auth";
import type { Json } from "@/types/database";

type JsonObject = { [key: string]: Json | undefined };

const uuid = z.uuid();

async function assertBaby(babyId: unknown) {
  const id = uuid.safeParse(babyId);
  const babies = await getBabies();
  return id.success && babies.some((b) => b.id === id.data) ? id.data : null;
}

function dbErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === "23505" && error.message?.includes("one_running_timer")) {
    return "Un chronomètre de ce type est déjà en cours pour ce bébé.";
  }
  if (error.code === "23514") return "Ces valeurs ne sont pas acceptées. Vérifiez la saisie.";
  return "L'activité n'a pas pu être enregistrée. Réessayez.";
}

/**
 * Crée ou modifie une activité. Rejouer la même saisie (même client_id) ne crée pas de doublon.
 * Couche : photo facultative (« photo »), retirée avec « remove_photo=1 ».
 */
export async function saveEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const { household, user } = await getAppContext();
  const babyId = await assertBaby(formData.get("baby_id"));
  if (!babyId) return { status: "error", message: "Bébé introuvable." };

  const type = String(formData.get("type") ?? "");
  const rawId = formData.get("id");
  const rawClientId = formData.get("client_id");
  const fields = Object.fromEntries(
    [...formData].filter(([key]) => !["type", "baby_id", "id", "client_id", "photo", "remove_photo"].includes(key)),
  );
  const parsed = parseEventForm(type, fields);
  if (!parsed.success) return { status: "error", fieldErrors: parsed.fieldErrors };
  const { event } = parsed;

  // Photo de couche : vérifiée (taille, type réel) avant tout enregistrement.
  const rawPhoto = formData.get("photo");
  const withPhoto = event.type === "diaper" && rawPhoto instanceof File && rawPhoto.size > 0;
  const removePhoto = event.type === "diaper" && formData.get("remove_photo") === "1";
  let photoPath: string | null = null;
  if (withPhoto) {
    if (user.isAnonymous) return { status: "error", fieldErrors: { photo: [TRIAL_LOCKED.upload] } };
    const file = await checkUpload(rawPhoto, MAX_PHOTO_BYTES, ["image/jpeg", "image/png", "image/webp"]);
    if (!file.ok) return { status: "error", fieldErrors: { photo: [file.error] } };
    if (!(await consumeRateLimit("photo"))) return { status: "error", message: RATE_LIMIT_MESSAGE };
    photoPath = await uploadToHousehold("baby-photos", household.id, file);
    if (!photoPath) return { status: "error", fieldErrors: { photo: ["La photo n'a pas pu être envoyée. Réessayez."] } };
  }
  const discardUpload = async () => {
    if (photoPath) await removeFromStorage("baby-photos", photoPath);
  };

  const row = {
    type: event.type,
    started_at: event.started_at.toISOString(),
    ended_at: event.ended_at?.toISOString() ?? null,
    data: event.data as JsonObject,
    ...(photoPath ? { photo_path: photoPath } : removePhoto ? { photo_path: null } : {}),
  };

  const supabase = await createClient();
  const id = uuid.safeParse(rawId);
  if (id.success) {
    // Ancienne photo : effacée seulement une fois la modification enregistrée.
    const { data: before } = await supabase.from("baby_events").select("photo_path").eq("id", id.data).eq("baby_id", babyId).maybeSingle();
    const { data, error } = await supabase.from("baby_events").update(row).eq("id", id.data).eq("baby_id", babyId).select("id");
    if (error || !data.length) {
      await discardUpload();
      return { status: "error", message: error ? dbErrorMessage(error) : "Cette activité n'existe plus." };
    }
    if (before?.photo_path && (photoPath || removePhoto)) await removeFromStorage("baby-photos", before.photo_path);
  } else {
    const clientId = uuid.safeParse(rawClientId);
    const { error } = await supabase.from("baby_events").insert({
      ...row,
      household_id: household.id,
      baby_id: babyId,
      client_id: clientId.success ? clientId.data : null,
    });
    const replayed = error?.code === "23505" && error.message.includes("client_id");
    if (error || replayed) await discardUpload(); // saisie rejouée : la photo est déjà enregistrée
    if (error && !replayed) return { status: "error", message: dbErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  return { status: "success", message: savedMessage(event.type) };
}

export async function deleteEvent(formData: FormData): Promise<{ ok: boolean }> {
  await getAppContext();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("baby_events").delete().eq("id", id.data).select("id, photo_path");
  const photo = data?.[0]?.photo_path;
  if (!error && photo) await removeFromStorage("baby-photos", photo);
  revalidatePath("/", "layout");
  return { ok: !error && data.length > 0 };
}

const priseSchema = z.object({ id: z.uuid(), ml: z.coerce.number().int().min(1).max(MAX_BOTTLE_ML) });

/** Note une prise sur le biberon en cours (bu en plusieurs fois), à l'heure actuelle. */
export async function addBottlePrise(_prev: FormState, formData: FormData): Promise<FormState> {
  await getAppContext();
  const parsed = priseSchema.safeParse({ id: formData.get("id"), ml: normalizeDecimal(formData.get("ml") ?? "") });
  if (!parsed.success) return { status: "error", message: `Quantité invalide (1 à ${MAX_BOTTLE_ML} ml).` };

  const supabase = await createClient();
  const { data: running } = await supabase
    .from("baby_events")
    .select("id, type, data")
    .eq("id", parsed.data.id)
    .eq("type", "bottle")
    .is("ended_at", null)
    .maybeSingle();
  const data = (running?.data ?? {}) as Record<string, unknown>;
  if (!running || !isRunning({ type: running.type, ended_at: null, data })) return { status: "error", message: "Ce biberon est déjà terminé." };
  const prises = readPrises(data);
  if (prises.length >= MAX_PRISES) return { status: "error", message: `${MAX_PRISES} prises au maximum.` };
  if (prisesTotal(prises) + parsed.data.ml > MAX_BOTTLE_ML) return { status: "error", message: `Total des prises : ${MAX_BOTTLE_ML} ml au maximum.` };

  const next = [...prises, { at: new Date().toISOString(), ml: parsed.data.ml }];
  const { data: updated, error } = await supabase
    .from("baby_events")
    .update({ data: { ...(running.data as JsonObject), prises: next } })
    .eq("id", running.id)
    .is("ended_at", null)
    .select("id");
  if (error || !updated?.length) return { status: "error", message: "La prise n'a pas pu être notée." };
  revalidatePath("/", "layout");
  return { status: "success", message: `${next.length === 1 ? "1re" : `${next.length}e`} prise notée : ${parsed.data.ml} ml.` };
}

/** Démarre un chronomètre partagé (sommeil, tétée ou biberon). */
export async function startTimer(formData: FormData): Promise<{ ok: boolean; message?: string }> {
  const { household } = await getAppContext();
  const babyId = await assertBaby(formData.get("baby_id"));
  const type = String(formData.get("type"));
  if (!babyId || !isTimerType(type)) return { ok: false, message: "Chronomètre invalide." };
  const kind = formData.get("kind") === "night" ? "night" : "nap";

  const supabase = await createClient();
  const { error } = await supabase.from("baby_events").insert({
    household_id: household.id,
    baby_id: babyId,
    type,
    started_at: new Date().toISOString(),
    ended_at: null,
    data: type === "sleep" ? { kind } : {},
  });
  revalidatePath("/", "layout");
  if (error) return { ok: false, message: dbErrorMessage(error) };
  return { ok: true };
}

const stopSchema = z.object({
  id: z.uuid(),
  left_min: z.coerce.number().int().min(0).max(180).optional(),
  right_min: z.coerce.number().int().min(0).max(180).optional(),
  // Biberon : quantité bue et type de lait, demandés à l'arrêt
  volume_ml: z.coerce.number().int().min(1).max(400).optional(),
  milk_type: z.enum(["formula", "breast_milk", "other"]).optional(),
});

/** Arrête un chronomètre. Tétée : durée de chaque sein ; biberon : quantité et type de lait. */
export async function stopTimer(_prev: FormState, formData: FormData): Promise<FormState> {
  await getAppContext();
  const parsed = stopSchema.safeParse(Object.fromEntries([...formData].filter(([, v]) => v !== "")));
  if (!parsed.success) {
    const bottle = formData.has("volume_ml");
    return { status: "error", message: bottle ? "Quantité invalide (1 à 400 ml)." : "Durées invalides (0 à 180 min par sein)." };
  }

  const supabase = await createClient();
  const { data: running } = await supabase
    .from("baby_events")
    .select("id, type, started_at, data")
    .eq("id", parsed.data.id)
    .is("ended_at", null)
    .maybeSingle();
  // Un biberon saisi normalement n'a pas de fin non plus : seul un chronomètre en cours s'arrête.
  if (!running || !isRunning({ ...running, ended_at: null, data: running.data as Record<string, unknown> })) {
    return { status: "error", message: "Ce chronomètre est déjà arrêté." };
  }

  const now = new Date();
  const elapsedMin = (now.getTime() - new Date(running.started_at).getTime()) / 60_000;
  if (elapsedMin > 16 * 60) {
    return { status: "error", message: "Ce chronomètre dépasse 16 h : supprimez-le puis saisissez la période à la main." };
  }

  let update: { ended_at: string; data?: JsonObject };
  if (running.type === "breastfeeding") {
    const left = parsed.data.left_min ?? 0;
    const right = parsed.data.right_min ?? 0;
    if (left + right <= 0) return { status: "error", message: "Indiquez la durée d'au moins un sein." };
    const started = new Date(running.started_at).getTime();
    // La fin correspond aux durées saisies (au plus maintenant).
    const end = Math.min(now.getTime(), started + (left + right) * 60_000);
    update = {
      ended_at: new Date(Math.max(end, started + 60_000)).toISOString(),
      data: { ...(running.data as JsonObject), left_min: left, right_min: right },
    };
  } else if (running.type === "bottle") {
    const endedAt = new Date(Math.max(now.getTime(), new Date(running.started_at).getTime() + 1000)).toISOString();
    // Prises notées pendant le chronomètre : la quantité saisie à l'arrêt est la dernière prise (facultative).
    const noted = readPrises(running.data as Record<string, unknown>);
    const prises = noted.length && parsed.data.volume_ml ? [...noted, { at: endedAt, ml: parsed.data.volume_ml }] : noted;
    const volume = noted.length ? prisesTotal(prises) : parsed.data.volume_ml;
    if (!volume) return { status: "error", message: "Indiquez la quantité bue (en ml)." };
    if (volume > MAX_BOTTLE_ML) return { status: "error", message: `Total des prises : ${MAX_BOTTLE_ML} ml au maximum.` };
    const rest: JsonObject = { ...(running.data as JsonObject) };
    delete rest.prises;
    update = {
      ended_at: endedAt,
      data: { ...rest, volume_ml: volume, milk_type: parsed.data.milk_type ?? "formula", ...(prises.length > 1 ? { prises } : {}) },
    };
  } else {
    update = { ended_at: new Date(Math.max(now.getTime(), new Date(running.started_at).getTime() + 1000)).toISOString() };
  }
  const { error } = await supabase.from("baby_events").update(update).eq("id", running.id);
  if (error) return { status: "error", message: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  const saved = { sleep: "Sommeil enregistré.", bottle: "Biberon enregistré.", breastfeeding: "Tétée enregistrée." } as Record<string, string>;
  return { status: "success", message: saved[running.type] ?? "Enregistré." };
}
