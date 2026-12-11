import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CareKind, CarePlace, Commune, Radius } from "./search";

export const CARE_RESULT_LIMIT = 100;

export type CareSource = { source: string; label: string; file_date: string | null; row_count: number };

export const searchCommunes = cache(async (query: string): Promise<Commune[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_communes", { p_query: query, p_limit: 6 });
  if (error) throw new Error("Recherche de commune impossible.");
  return (data ?? []) as Commune[];
});

export const getCommune = cache(async (code: string): Promise<Commune | null> => {
  if (!/^[0-9][0-9AB][0-9]{3}$/.test(code)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("communes")
    .select("code, name, postal_codes, department, lat, lon")
    .eq("code", code)
    .maybeSingle();
  return (data as Commune | null) ?? null;
});

export async function searchCarePlaces(lat: number, lon: number, radius: Radius, kinds: readonly CareKind[]): Promise<CarePlace[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_care_places", {
    p_lat: lat,
    p_lon: lon,
    p_radius_km: radius,
    p_kinds: [...kinds],
    p_limit: CARE_RESULT_LIMIT + 1,
  });
  if (error) throw new Error("Recherche de lieux de soins impossible.");
  return (data ?? []) as CarePlace[];
}

export const getCareSources = cache(async (): Promise<CareSource[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("care_sources").select("source, label, file_date, row_count").order("source");
  return (data ?? []) as CareSource[];
});
