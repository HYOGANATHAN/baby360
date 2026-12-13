import "server-only";

import { createClient } from "@/lib/supabase/server";
import { startOfParisDay } from "@/lib/time";
import { type GivenDose, type Treatment, isSlot } from "./treatments";

/**
 * Traitements d'un bébé qui ne sont pas terminés avant `today` (en cours ou à venir),
 * ou, avec `untilDay`, ceux qui touchent la période du rapport. RLS : domaine suivi du foyer.
 */
export async function getTreatments(babyId: string, today: string, untilDay?: string): Promise<Treatment[]> {
  const supabase = await createClient();
  const columns = "id, name, dose, starts_on, ends_on, morning, noon, evening, morning_at, noon_at, evening_at";
  const query = (select: string) =>
    supabase.from("treatments").select(select).eq("baby_id", babyId).or(`ends_on.is.null,ends_on.gte.${today}`).lte("starts_on", untilDay ?? "9999-12-31").order("starts_on").limit(50);
  let { data, error } = await query(`${columns}, photo_path`);
  // Colonne photo absente (migration 0025 pas encore appliquée) : traitements sans photo.
  if (error) ({ data, error } = await query(columns));
  // Jamais bloquant : sans traitements (ou migration 0024 pas encore appliquée), la page s'affiche quand même.
  if (error) {
    console.error("Traitements indisponibles :", error.message);
    return [];
  }
  return (data ?? []) as unknown as Treatment[];
}

/** Prises de traitement notées aujourd'hui (activités medication reliées à un traitement). */
export async function getGivenDoses(babyId: string, today: string): Promise<GivenDose[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("baby_events")
    .select("started_at, data")
    .eq("baby_id", babyId)
    .eq("type", "medication")
    .gte("started_at", startOfParisDay(today).toISOString())
    .not("data->>treatment_id", "is", null)
    .limit(200);
  if (error) {
    console.error("Prises de traitement indisponibles :", error.message);
    return [];
  }
  return data.flatMap((row) => {
    const d = (row.data ?? {}) as Record<string, unknown>;
    return typeof d.treatment_id === "string" && isSlot(d.slot) ? [{ treatment_id: d.treatment_id, slot: d.slot, started_at: row.started_at }] : [];
  });
}
