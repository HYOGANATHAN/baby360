import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";
import { type VapidKeys, encryptPayload, vapidAuthorization } from "./crypto";
import { isAllowedPushEndpoint } from "./endpoints";
import { type StockAlertRow, stockAlerts } from "./stock-alerts";
import { type DueReminder, type ReminderKind, type TickBaby, type TickEvent, type TickTreatment, dueReminders } from "./reminders";

export type PushMessage = DueReminder["message"];
export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** Clés VAPID du site (variables d'environnement) ; null si les notifications ne sont pas configurées. */
export function getVapidKeys(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_SITE_URL || "https://baby360.vercel.app" };
}

/** Envoie une notification chiffrée ; « gone » : l'appareil s'est désabonné (à oublier). */
export async function sendPush(target: PushTarget, message: PushMessage, keys: VapidKeys): Promise<"ok" | "gone" | "error"> {
  if (!isAllowedPushEndpoint(target.endpoint)) return "gone";
  try {
    const res = await fetch(target.endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidAuthorization(target.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "900", // un rappel de plus de 15 min n'a plus de sens
        Urgency: "high",
      },
      body: new Uint8Array(encryptPayload(Buffer.from(JSON.stringify(message)), target)),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "ok";
    if (res.status === 404 || res.status === 410) return "gone";
    console.error("Notification refusée :", res.status, new URL(target.endpoint).hostname);
    return "error";
  } catch (error) {
    console.error("Notification non envoyée :", error instanceof Error ? error.message : error);
    return "error";
  }
}

type TickSubscription = PushTarget & { id: string; user_id: string } & Record<ReminderKind, boolean>;
type TickData = { subscriptions: TickSubscription[]; babies: TickBaby[]; events: TickEvent[]; treatments: TickTreatment[] };

/**
 * Tâche planifiée (chaque minute) : calcule les rappels dus, réserve ceux qui
 * n'ont pas encore été envoyés, puis les envoie à chaque appareil abonné.
 * Accès aux données par le secret partagé (fonctions push_* de la base), sans clé de service.
 */
export async function runPushTick(secret: string, now = new Date()): Promise<{ due: number; sent: number; failed: number; gone: number }> {
  const keys = getVapidKeys();
  const env = getSupabaseEnv();
  if (!keys || !env) throw new Error("Notifications non configurées.");
  const supabase = createSupabaseClient<Database>(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await supabase.rpc("push_tick_data", { p_secret: secret });
  if (error) throw new Error(`Données des rappels indisponibles : ${error.message}`);
  const tick = data as unknown as TickData;
  const due = dueReminders({ babies: tick.babies, events: tick.events, treatments: tick.treatments, now });

  const reminderTargets = (userId: string, kind: ReminderKind) => tick.subscriptions.filter((s) => s.user_id === userId && s[kind]);

  // Stocks sous leur seuil (abonnements « stock ») ; fonction absente (base pas à jour) : rappels seuls.
  const stock = await supabase.rpc("push_stock_alerts", { p_secret: secret });
  if (stock.error) console.error("Alertes de stock indisponibles :", stock.error.code);
  const stockData = (stock.data ?? { alerts: [], subscriptions: [] }) as unknown as { alerts: StockAlertRow[]; subscriptions: TickData["subscriptions"] };
  const stockDue = stockAlerts(stockData.alerts ?? []);
  const stockTargets = (userId: string) => (stockData.subscriptions ?? []).filter((s) => s.user_id === userId);

  const all = [
    ...due.map((r) => ({ key: r.key, userIds: r.userIds, message: r.message, targetsOf: (u: string) => reminderTargets(u, r.kind) })),
    ...stockDue.map((r) => ({ ...r, targetsOf: stockTargets })),
  ];
  const wanted = all.flatMap((r) => r.userIds.filter((u) => r.targetsOf(u).length > 0).map((u) => ({ user_id: u, key: r.key })));
  if (wanted.length === 0) return { due: all.length, sent: 0, failed: 0, gone: 0 };

  const { data: claimed, error: claimError } = await supabase.rpc("push_claim", { p_secret: secret, p_items: wanted });
  if (claimError) throw new Error(`Réservation des rappels impossible : ${claimError.message}`);
  const toSend = new Set((claimed as { user_id: string; key: string }[]).map((c) => `${c.user_id}|${c.key}`));

  const jobs = all.flatMap((r) =>
    r.userIds.filter((u) => toSend.has(`${u}|${r.key}`)).flatMap((u) => r.targetsOf(u).map((s) => ({ s, message: r.message }))),
  );
  const results = await Promise.all(jobs.map(async ({ s, message }) => ({ id: s.id, status: await sendPush(s, message, keys) })));
  const ok = [...new Set(results.filter((r) => r.status === "ok").map((r) => r.id))];
  const gone = [...new Set(results.filter((r) => r.status === "gone").map((r) => r.id))];
  if (ok.length) await supabase.rpc("push_mark_sent", { p_secret: secret, p_ids: ok });
  if (gone.length) await supabase.rpc("push_claim", { p_secret: secret, p_items: [], p_gone: gone });
  return { due: all.length, sent: results.filter((r) => r.status === "ok").length, failed: results.filter((r) => r.status === "error").length, gone: gone.length };
}
