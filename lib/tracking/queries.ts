import "server-only";

import { createClient } from "@/lib/supabase/server";
import { addDays, startOfParisDay } from "@/lib/time";
import type { BabyEvent } from "@/types/app";
import type { BabyEventLike, EventType } from "./events";

export type TimelineEvent = BabyEvent & BabyEventLike;

const asEvent = (row: BabyEvent) => row as TimelineEvent;

/** Activités d'un bébé dont le début tombe entre deux jours de Paris (inclus). RLS filtre le foyer. */
export async function getEventsBetween(babyId: string, fromDay: string, toDay: string): Promise<TimelineEvent[]> {
  const supabase = await createClient();
  // Une marge de 16 h avant le début de période récupère les sommeils commencés la veille.
  const from = new Date(startOfParisDay(fromDay).getTime() - 16 * 3_600_000).toISOString();
  const to = startOfParisDay(addDays(toDay, 1)).toISOString();
  const { data, error } = await supabase
    .from("baby_events")
    .select("*")
    .eq("baby_id", babyId)
    .gte("started_at", from)
    .lt("started_at", to)
    .order("started_at", { ascending: false })
    .limit(2000);
  if (error) throw new Error("Impossible de charger les activités.");
  return data.map(asEvent);
}

/** Chronomètres en cours (sommeil, tétée, biberon), partagés entre les parents. */
export async function getRunningTimers(babyId: string): Promise<TimelineEvent[]> {
  const supabase = await createClient();
  const [timers, bottles] = await Promise.all([
    supabase
      .from("baby_events")
      .select("*")
      .eq("baby_id", babyId)
      .is("ended_at", null)
      .in("type", ["sleep", "breastfeeding"] satisfies EventType[]),
    // Biberon en cours : ni fin ni quantité (un biberon saisi normalement a sa quantité)
    supabase.from("baby_events").select("*").eq("baby_id", babyId).eq("type", "bottle").is("ended_at", null).is("data->volume_ml", null),
  ]);
  if (timers.error || bottles.error) throw new Error("Impossible de charger les chronomètres.");
  return [...timers.data, ...bottles.data].map(asEvent).sort((a, b) => a.started_at.localeCompare(b.started_at));
}

/** Dernière activité de chaque type utile au tableau de bord. */
export async function getLatestEvents(babyId: string, types: EventType[]): Promise<TimelineEvent[]> {
  const supabase = await createClient();
  const results = await Promise.all(
    types.map((type) =>
      supabase
        .from("baby_events")
        .select("*")
        .eq("baby_id", babyId)
        .eq("type", type)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
  );
  return results.flatMap((r) => (r.data ? [asEvent(r.data)] : []));
}
