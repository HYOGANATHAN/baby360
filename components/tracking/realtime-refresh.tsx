"use client";

import { randomId } from "@/lib/random-id";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

// Uniquement des tables publiées dans supabase_realtime (migration 0700) :
// un abonnement refusé ferait échouer tout le canal.
export type RealtimeTable = "baby_events" | "growth_records" | "inventory_movements" | "shopping_list_items" | "appointments" | "reminders" | "family_tasks" | "breast_milk_movements" | "treatments";
const DEFAULT_TABLES: RealtimeTable[] = ["baby_events", "growth_records", "treatments"];

/**
 * Temps réel entre les deux parents : quand l'autre parent enregistre une
 * activité, la page se met à jour. Les droits RLS s'appliquent aussi au flux.
 * Désactivable avec NEXT_PUBLIC_SUPABASE_REALTIME=off (pile locale sans Realtime).
 */
export function RealtimeRefresh({ householdId, tables = DEFAULT_TABLES }: { householdId: string; tables?: RealtimeTable[] }) {
  const key = tables.join(",");
  const router = useRouter();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SUPABASE_REALTIME === "off") return;
    const supabase = createClient();
    let channel: RealtimeChannel | undefined;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => router.refresh(), 300);
    };

    (async () => {
      // Le jeton de session doit être transmis AVANT l'abonnement : sinon le
      // serveur vérifie les droits avec le rôle anonyme et refuse le canal.
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      // Nom unique : un canal en cours de fermeture (navigation, remontage)
      // ne doit pas être réutilisé.
      channel = supabase.channel(`foyer-${householdId}-${randomId()}`);
      for (const table of key.split(",")) {
        channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `household_id=eq.${householdId}` }, refresh);
      }
      channel.subscribe();
    })();

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [householdId, router, key]);
  return null;
}
