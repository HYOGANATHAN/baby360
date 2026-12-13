import "server-only";

import { createClient } from "@/lib/supabase/server";
import { startOfParisDay } from "@/lib/time";
import type { FavoritePromotion } from "@/lib/reminders";
import { type GivenDose, type Treatment, isSlot } from "./treatments";

/** Traitements en cours ou à venir d'un bébé (RLS : domaine suivi du foyer). */
export async function getTreatments(babyId: string, today: string): Promise<Treatment[]> {
  const supabase = await createClient();
  const columns = "id, name, dose, starts_on, ends_on, morning, noon, evening, morning_at, noon_at, evening_at";
  const query = (select: string) =>
    supabase.from("treatments").select(select).eq("baby_id", babyId).or(`ends_on.is.null,ends_on.gte.${today}`).order("starts_on").limit(50);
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

/** Promotions actives mises en favori par l'utilisateur connecté (favoris personnels, RLS). */
export async function getFavoritePromotions(): Promise<FavoritePromotion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("favorites")
    .select("promotion:promotions(id, title, starts_on, ends_on, is_active, retailer:retailers(name))")
    .not("promotion_id", "is", null)
    .limit(200);
  if (error) return [];
  return data.flatMap((f) => {
    const p = f.promotion as unknown as { id: string; title: string; starts_on: string; ends_on: string; is_active: boolean; retailer: { name: string } | null } | null;
    return p && p.is_active ? [{ id: p.id, title: p.title, starts_on: p.starts_on, ends_on: p.ends_on, retailer: p.retailer?.name ?? null }] : [];
  });
}
