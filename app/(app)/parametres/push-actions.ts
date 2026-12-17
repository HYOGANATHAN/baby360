"use server";

import { z } from "zod";
import { getAppContext } from "@/lib/auth/dal";
import { isAllowedPushEndpoint } from "@/lib/push/endpoints";
import { getVapidKeys, sendPush } from "@/lib/push/send";
import { RATE_LIMIT_MESSAGE, consumeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type PushPrefs = { feed: boolean; diaper: boolean; medication: boolean; stock: boolean };
type Result = { ok: boolean; message: string };

const endpoint = z.string().max(1000).refine((v) => isAllowedPushEndpoint(v), "Service de notification inconnu.");
// stock : facultatif (anciennes versions de la page) ; vrai par défaut, comme en base
const prefs = z.object({ feed: z.boolean(), diaper: z.boolean(), medication: z.boolean(), stock: z.boolean().default(true) });
const subscription = z.object({
  endpoint,
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{86,88}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{21,24}$/),
});

/** Abonne cet appareil aux rappels choisis (remplace un abonnement précédent du même appareil). */
export async function savePushSubscription(input: unknown, wanted: unknown): Promise<Result> {
  await getAppContext();
  const sub = subscription.safeParse(input);
  const p = prefs.safeParse(wanted);
  if (!sub.success || !p.success) return { ok: false, message: "Cet appareil ne peut pas recevoir de notifications." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.data.endpoint,
    p_p256dh: sub.data.p256dh,
    p_auth: sub.data.auth,
    p_feed: p.data.feed,
    p_diaper: p.data.diaper,
    p_medication: p.data.medication,
  });
  if (error) {
    console.error("Abonnement aux notifications :", error.code, error.message);
    return { ok: false, message: "Les notifications n'ont pas pu être activées." };
  }
  if (!p.data.stock) await supabase.from("push_subscriptions").update({ stock: false }).eq("endpoint", sub.data.endpoint);
  return { ok: true, message: "Notifications activées sur cet appareil." };
}

/** Rappels de cet appareil (null s'il n'est pas abonné avec ce compte). */
export async function getPushPrefs(device: unknown): Promise<PushPrefs | null> {
  await getAppContext();
  const e = endpoint.safeParse(device);
  if (!e.success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("feed, diaper, medication, stock").eq("endpoint", e.data).maybeSingle();
  if (!error) return data;
  // Colonne « stock » absente (base pas encore à jour)
  const old = await supabase.from("push_subscriptions").select("feed, diaper, medication").eq("endpoint", e.data).maybeSingle();
  return old.data && { ...old.data, stock: true };
}

export async function updatePushPrefs(device: unknown, wanted: unknown): Promise<Result> {
  await getAppContext();
  const e = endpoint.safeParse(device);
  const p = prefs.safeParse(wanted);
  if (!e.success || !p.success) return { ok: false, message: "Réglage invalide." };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").update(p.data).eq("endpoint", e.data);
  return error ? { ok: false, message: "Le réglage n'a pas pu être enregistré." } : { ok: true, message: "Rappels mis à jour." };
}

export async function deletePushSubscription(device: unknown): Promise<Result> {
  await getAppContext();
  const e = endpoint.safeParse(device);
  if (!e.success) return { ok: true, message: "Notifications désactivées sur cet appareil." };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", e.data);
  return error ? { ok: false, message: "Les notifications n'ont pas pu être désactivées." } : { ok: true, message: "Notifications désactivées sur cet appareil." };
}

/** Notification d'essai, envoyée tout de suite à cet appareil. */
export async function sendTestPush(device: unknown): Promise<Result> {
  await getAppContext();
  const keys = getVapidKeys();
  const e = endpoint.safeParse(device);
  if (!keys || !e.success) return { ok: false, message: "Les notifications ne sont pas configurées." };
  if (!(await consumeRateLimit("push_test"))) return { ok: false, message: RATE_LIMIT_MESSAGE };
  const supabase = await createClient();
  const { data: sub } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("endpoint", e.data).maybeSingle();
  if (!sub) return { ok: false, message: "Cet appareil n'est pas abonné." };
  const status = await sendPush(sub, { title: "Baby 360", body: "Les notifications fonctionnent sur cet appareil.", url: "/parametres#notifications", tag: "essai" }, keys);
  if (status === "ok") return { ok: true, message: "Notification d'essai envoyée." };
  if (status === "gone") {
    await supabase.from("push_subscriptions").delete().eq("endpoint", e.data);
    return { ok: false, message: "Cet appareil n'accepte plus les notifications : réactivez-les." };
  }
  return { ok: false, message: "La notification d'essai n'a pas pu être envoyée." };
}
