-- =============================================================================
-- Baby 360 — 0024 · Traitements et dates du lait en poudre
-- * treatments : médicament donné sur plusieurs jours (vitamine D…), du
--   starts_on au ends_on (vide = sans fin), avec le nombre de prises le matin,
--   le midi et le soir, et l'heure de chaque moment (8 h, 12 h, 19 h par défaut).
--   Chaque prise donnée reste une activité « medication » du suivi, reliée par
--   data.treatment_id et data.slot (morning, noon, evening).
-- * inventories.expires_on / opened_on : date de péremption et date
--   d'ouverture d'une boîte (lait en poudre), pour les rappels.
-- Rien n'est supprimé ni réécrit dans les données existantes.
-- =============================================================================

create table if not exists public.treatments (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  baby_id       uuid not null,
  name          text not null check (char_length(trim(name)) between 1 and 80),
  dose          text check (char_length(dose) <= 40),
  starts_on     date not null,
  ends_on       date,
  morning       smallint not null default 0 check (morning between 0 and 3),
  noon          smallint not null default 0 check (noon between 0 and 3),
  evening       smallint not null default 0 check (evening between 0 and 3),
  morning_at    time not null default '08:00',
  noon_at       time not null default '12:00',
  evening_at    time not null default '19:00',
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint treatments_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete cascade,
  constraint treatments_period check (ends_on is null or (ends_on >= starts_on and ends_on - starts_on <= 730)),
  constraint treatments_some_dose check (morning + noon + evening > 0),
  constraint treatments_times_order check (morning_at < noon_at and noon_at < evening_at)
);
create index if not exists treatments_by_baby on public.treatments (household_id, baby_id, starts_on);

alter table public.treatments enable row level security;

drop trigger if exists treatments_created_by on public.treatments;
create trigger treatments_created_by before insert or update on public.treatments
  for each row execute function public.set_created_by();
drop trigger if exists treatments_updated_at on public.treatments;
create trigger treatments_updated_at before update on public.treatments
  for each row execute function public.set_updated_at();
drop trigger if exists treatments_audit on public.treatments;
create trigger treatments_audit after update or delete on public.treatments
  for each row execute function public.audit_row_change();

-- Même domaine que les activités du suivi
drop policy if exists treatments_select_household on public.treatments;
drop policy if exists treatments_insert_household on public.treatments;
drop policy if exists treatments_update_household on public.treatments;
drop policy if exists treatments_delete_household on public.treatments;
create policy treatments_select_household on public.treatments for select to authenticated
  using (household_id in (select public.my_household_ids_for('suivi')));
create policy treatments_insert_household on public.treatments for insert to authenticated
  with check (household_id in (select public.my_household_ids_for('suivi')));
create policy treatments_update_household on public.treatments for update to authenticated
  using (household_id in (select public.my_household_ids_for('suivi')))
  with check (household_id in (select public.my_household_ids_for('suivi')));
create policy treatments_delete_household on public.treatments for delete to authenticated
  using (household_id in (select public.my_household_ids_for('suivi')));

grant select, insert, update, delete on public.treatments to authenticated;

-- Dates d'une boîte de lait en poudre (ou de tout autre stock)
alter table public.inventories add column if not exists expires_on date;
alter table public.inventories add column if not exists opened_on date;

-- Colonnes ajoutées en fin de vue (create or replace view l'exige)
create or replace view public.inventory_levels with (security_invoker = true) as
select i.id as inventory_id, i.household_id, i.name, i.category, i.unit, i.size_label, i.product_id,
       coalesce(sum(m.quantity), 0) as remaining,
       coalesce(-sum(m.quantity) filter (where m.kind = 'consumption' and m.occurred_at >= now() - interval '14 days'), 0)
         as consumed_14d,
       min(m.occurred_at) as first_movement_at,
       i.deduct_on_diaper_change,
       i.expires_on,
       i.opened_on
  from public.inventories i
  left join public.inventory_movements m on m.inventory_id = i.id
 where i.is_active
 group by i.id;

-- Temps réel : un traitement créé par un parent apparaît chez l'autre
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publication supabase_realtime absente : temps réel non configuré.';
    return;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'treatments') then
    alter publication supabase_realtime add table public.treatments;
  end if;
end $$;
