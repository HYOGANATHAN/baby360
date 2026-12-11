import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { type CareKind, type CarePlace, type Commune, type Radius, distanceKm } from "./search";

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

/** Lieux mis en favori par le compte connecté (RLS), du plus proche au plus éloigné si une position est connue. */
export const getCareFavoriteIds = cache(async (): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("care_place_id").not("care_place_id", "is", null);
  return new Set((data ?? []).flatMap((f) => (f.care_place_id ? [f.care_place_id] : [])));
});

export type CareFavorite = { id: string; label: string; place: CarePlace | null };

export async function getCareFavorites(origin: { lat: number; lon: number } | null): Promise<CareFavorite[]> {
  const supabase = await createClient();
  const { data: favs } = await supabase
    .from("favorites")
    .select("care_place_id, care_place_label")
    .not("care_place_id", "is", null);
  const ids = (favs ?? []).flatMap((f) => (f.care_place_id ? [f.care_place_id] : []));
  if (ids.length === 0) return [];
  const { data: places } = await supabase
    .from("care_places")
    .select("id, kind, name, structure, address, postal_code, city, phone, lat, lon, geo_precision, source")
    .in("id", ids);
  const byId = new Map((places ?? []).map((p) => [p.id, p]));
  const list: CareFavorite[] = (favs ?? []).flatMap((f) => {
    if (!f.care_place_id) return [];
    const p = byId.get(f.care_place_id);
    const place = p
      ? ({ ...p, distance_km: origin ? distanceKm(origin, p) : Number.NaN } as CarePlace)
      : null;
    return [{ id: f.care_place_id, label: f.care_place_label ?? f.care_place_id, place }];
  });
  return list.sort((a, b) => {
    if (!a.place || !b.place) return a.place ? -1 : b.place ? 1 : a.label.localeCompare(b.label, "fr");
    if (origin) return a.place.distance_km - b.place.distance_km;
    return a.place.name.localeCompare(b.place.name, "fr");
  });
}

export const getCareSources = cache(async (): Promise<CareSource[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("care_sources").select("source, label, file_date, row_count").order("source");
  return (data ?? []) as CareSource[];
});
