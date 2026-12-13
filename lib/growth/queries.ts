import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parisDayKey } from "@/lib/time";
import type { LatestWeight } from "./milk";

/** Dernier poids connu avec sa date : dernière mesure, sinon poids de naissance. */
export async function getLatestWeightRecord(baby: { id: string; birth_date: string; birth_weight_kg: number | null }): Promise<LatestWeight | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("growth_records")
    .select("weight_kg, measured_at")
    .eq("baby_id", baby.id)
    .not("weight_kg", "is", null)
    .order("measured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data?.weight_kg) return { kg: Number(data.weight_kg), day: parisDayKey(new Date(data.measured_at)) };
  return baby.birth_weight_kg ? { kg: Number(baby.birth_weight_kg), day: baby.birth_date } : null;
}
