-- =============================================================================
-- Baby 360 — 0014 · Annuaire de soins : pédiatres, PMI, urgences.
--
-- Données publiques de l'État (Licence Ouverte 2.0), importées par
-- scripts/import-care-data.mjs :
--  * FINESS (ministère de la Santé) : centres de PMI (catégorie 223) et
--    structures des urgences pédiatriques (SUP) ou générales (SU) autorisées ;
--  * Annuaire Santé / RPPS (Agence du Numérique en Santé) : pédiatres libéraux ;
--  * communes (geo.api.gouv.fr) : recherche par nom ou code postal.
-- L'application n'appelle aucun service extérieur : la recherche se fait ici.
-- Lecture pour tout compte connecté ; écriture réservée à l'import (postgres).
-- =============================================================================

create table if not exists public.communes (
  code          text primary key check (code ~ '^[0-9][0-9AB][0-9]{3}$'),   -- code INSEE (communes et arrondissements municipaux)
  name          text not null,
  search_name   text not null,          -- minuscules, sans accents ni tirets (voir lib/care/search.ts)
  postal_codes  text[] not null default '{}',
  department    text not null,
  lat           double precision not null check (lat between -90 and 90),
  lon           double precision not null check (lon between -180 and 180),
  population    integer
);
create index if not exists communes_search_name on public.communes (search_name text_pattern_ops);
create index if not exists communes_postal_codes on public.communes using gin (postal_codes);

create table if not exists public.care_places (
  id             text primary key,
  kind           text not null check (kind in ('pediatrician', 'pmi', 'pediatric_emergency', 'emergency')),
  name           text not null,
  structure      text,
  address        text,
  postal_code    text,
  city           text,
  phone          text,
  lat            double precision not null check (lat between -90 and 90),
  lon            double precision not null check (lon between -180 and 180),
  geo_precision  text not null check (geo_precision in ('address', 'commune')),
  source         text not null check (source in ('FINESS', 'RPPS')),
  source_id      text not null
);
create index if not exists care_places_kind_lat on public.care_places (kind, lat);

create table if not exists public.care_sources (
  source       text primary key,
  label        text not null,
  file_date    date,
  imported_at  timestamptz not null default now(),
  row_count    integer not null default 0
);

alter table public.communes enable row level security;
alter table public.care_places enable row level security;
alter table public.care_sources enable row level security;
revoke insert, update, delete, truncate on public.communes, public.care_places, public.care_sources from anon, authenticated;
revoke all on public.communes, public.care_places, public.care_sources from anon;
grant select on public.communes, public.care_places, public.care_sources to authenticated;

drop policy if exists communes_read on public.communes;
create policy communes_read on public.communes for select to authenticated using (true);
drop policy if exists care_places_read on public.care_places;
create policy care_places_read on public.care_places for select to authenticated using (true);
drop policy if exists care_sources_read on public.care_sources;
create policy care_sources_read on public.care_sources for select to authenticated using (true);

-- -----------------------------------------------------------------------------
-- Communes : par code postal (chiffres) ou par début de nom normalisé.
-- -----------------------------------------------------------------------------
create or replace function public.search_communes(p_query text, p_limit integer default 8)
returns setof public.communes language sql stable set search_path = '' as $$
  select c.* from public.communes c
  where case
          when p_query ~ '^[0-9]{2,5}$' then exists (select 1 from unnest(c.postal_codes) pc where pc like p_query || '%')
          when char_length(p_query) >= 2 then c.search_name like replace(replace(p_query, '%', ''), '_', '') || '%'
          else false
        end
  order by (c.search_name = p_query) desc,
           case when p_query ~ '^[0-9]' then cardinality(c.postal_codes) end asc nulls last, -- arrondissement avant la ville entière
           c.population desc nulls last, c.name
  limit least(greatest(coalesce(p_limit, 8), 1), 20);
$$;

-- -----------------------------------------------------------------------------
-- Lieux de soins dans un rayon de 5, 10, 15, 20 ou 30 km (distance à vol d'oiseau).
-- Pré-filtre par cadre (index sur la latitude), puis formule de haversine.
-- -----------------------------------------------------------------------------
create or replace function public.search_care_places(
  p_lat double precision, p_lon double precision, p_radius_km integer, p_kinds text[], p_limit integer default 60)
returns table (
  id text, kind text, name text, structure text, address text, postal_code text, city text, phone text,
  lat double precision, lon double precision, geo_precision text, source text, distance_km numeric)
language plpgsql stable set search_path = '' as $$
declare
  v_dlat double precision;
  v_dlon double precision;
begin
  if p_radius_km is null or p_radius_km not in (5, 10, 15, 20, 30) then
    raise exception 'Rayon possible : 5, 10, 15, 20 ou 30 km' using errcode = '22023';
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'Position invalide' using errcode = '22023';
  end if;
  v_dlat := p_radius_km / 111.2;
  v_dlon := p_radius_km / (111.2 * greatest(cos(radians(p_lat)), 0.01));
  return query
    select x.id, x.kind, x.name, x.structure, x.address, x.postal_code, x.city, x.phone,
           x.lat, x.lon, x.geo_precision, x.source, round(x.d::numeric, 1)
    from (
      select p.*, 6371.0 * 2 * asin(sqrt(
               power(sin(radians(p.lat - p_lat) / 2), 2)
               + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lon - p_lon) / 2), 2))) as d
      from public.care_places p
      where p.kind = any (coalesce(p_kinds, array['pediatrician', 'pmi', 'pediatric_emergency']))
        and p.lat between p_lat - v_dlat and p_lat + v_dlat
        and p.lon between p_lon - v_dlon and p_lon + v_dlon
    ) x
    where x.d <= p_radius_km
    order by x.d, x.name
    limit least(greatest(coalesce(p_limit, 60), 1), 200);
end $$;

revoke execute on function public.search_communes(text, integer) from public, anon;
grant execute on function public.search_communes(text, integer) to authenticated;
revoke execute on function public.search_care_places(double precision, double precision, integer, text[], integer) from public, anon;
grant execute on function public.search_care_places(double precision, double precision, integer, text[], integer) to authenticated;
