-- =============================================================================
-- Baby 360 — 0002 · Profil bébé et suivi quotidien
-- Chaque table porte household_id ; les clés étrangères composites
-- (id, household_id) empêchent de rattacher une ligne au bébé d'un autre foyer.
-- =============================================================================

create table public.babies (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.households (id) on delete cascade,
  first_name       text not null check (char_length(trim(first_name)) between 1 and 40),
  birth_date       date not null check (birth_date > date '2000-01-01'),
  sex              text check (sex in ('female', 'male')),
  photo_path       text check (photo_path is null or photo_path like household_id::text || '/%'),
  birth_weight_kg  numeric(4, 2) check (birth_weight_kg between 0.3 and 7),
  birth_length_cm  numeric(4, 1) check (birth_length_cm between 20 and 70),
  due_date         date,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint babies_id_household unique (id, household_id)
);
create index babies_household on public.babies (household_id);

create or replace function public.validate_baby()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date > current_date + 1 then
    raise exception 'La date de naissance ne peut pas être dans le futur' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger babies_validate before insert or update on public.babies
  for each row execute function public.validate_baby();
create trigger babies_created_by before insert or update on public.babies
  for each row execute function public.set_created_by();
create trigger babies_updated_at before update on public.babies
  for each row execute function public.set_updated_at();
create trigger babies_audit after update or delete on public.babies
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Événements du quotidien (biberon, tétée, tire-lait, sommeil, couche, …)
-- Une seule table typée par « type » + « data » validé par contrainte :
-- évite une dizaine de tables quasi identiques et simplifie la timeline,
-- la synchronisation temps réel et l'historique.
-- -----------------------------------------------------------------------------
create or replace function public.jsonb_num_between(j jsonb, k text, lo numeric, hi numeric)
returns boolean language sql immutable as $$
  select case when jsonb_typeof(j -> k) = 'number' then (j ->> k)::numeric between lo and hi else false end;
$$;

create or replace function public.jsonb_text_ok(j jsonb, k text, max_len int)
returns boolean language sql immutable as $$
  select case when jsonb_typeof(j -> k) = 'string'
              then char_length(trim(j ->> k)) between 1 and max_len else false end;
$$;

create or replace function public.baby_event_data_is_valid(p_type text, p_data jsonb, p_ended_at timestamptz)
returns boolean language sql immutable as $$
  select jsonb_typeof(p_data) = 'object'
     and coalesce(char_length(p_data ->> 'comment'), 0) <= 500
     and case p_type
       when 'bottle' then public.jsonb_num_between(p_data, 'volume_ml', 1, 400)
                          and coalesce(p_data ->> 'milk_type', 'formula') in ('formula', 'breast_milk', 'other')
       when 'breastfeeding' then p_ended_at is null
                          or (public.jsonb_num_between(p_data, 'left_min', 0, 180)
                              and public.jsonb_num_between(p_data, 'right_min', 0, 180)
                              and (p_data ->> 'left_min')::numeric + (p_data ->> 'right_min')::numeric > 0)
       when 'pumping' then public.jsonb_num_between(p_data, 'volume_ml', 0, 600)
                          and public.jsonb_num_between(p_data, 'duration_min', 1, 180)
                          and coalesce(p_data ->> 'side', 'both') in ('left', 'right', 'both')
       when 'sleep' then coalesce(p_data ->> 'kind', 'nap') in ('nap', 'night')
       when 'diaper' then p_data ->> 'kind' in ('wet', 'dirty', 'mixed')
       when 'temperature' then public.jsonb_num_between(p_data, 'celsius', 34, 43)
       when 'bath' then true
       when 'solid_food' then public.jsonb_text_ok(p_data, 'food', 80)
       when 'medication' then public.jsonb_text_ok(p_data, 'name', 80)
       when 'note' then public.jsonb_text_ok(p_data, 'text', 1000)
       else false
     end;
$$;

create table public.baby_events (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  baby_id       uuid not null,
  type          text not null check (type in ('bottle', 'breastfeeding', 'pumping', 'sleep', 'diaper',
                                              'temperature', 'bath', 'solid_food', 'medication', 'note')),
  started_at    timestamptz not null,
  ended_at      timestamptz,
  data          jsonb not null default '{}'::jsonb,
  client_id     uuid,
  created_by    uuid references public.profiles (id) on delete set null,
  updated_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint baby_events_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete cascade,
  constraint baby_events_id_household unique (id, household_id),
  -- idempotence : une saisie rejouée (réseau instable, double clic) n'est pas dupliquée
  constraint baby_events_client_id unique (household_id, client_id),
  constraint baby_events_period check (
    ended_at is null or (ended_at > started_at and ended_at - started_at <= interval '16 hours')),
  constraint baby_events_data_valid check (public.baby_event_data_is_valid(type, data, ended_at))
);
-- ended_at nul = chronomètre en cours (sommeil, tétée) ; partagé entre les parents.
create index baby_events_timeline on public.baby_events (household_id, baby_id, started_at desc);
create index baby_events_by_type on public.baby_events (baby_id, type, started_at desc);
create unique index baby_events_one_running_timer
  on public.baby_events (baby_id, type) where ended_at is null and type in ('sleep', 'breastfeeding');

create or replace function public.set_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create trigger baby_events_created_by before insert or update on public.baby_events
  for each row execute function public.set_created_by();
create trigger baby_events_updated_by before insert or update on public.baby_events
  for each row execute function public.set_updated_by();
create trigger baby_events_updated_at before update on public.baby_events
  for each row execute function public.set_updated_at();
create trigger baby_events_audit after update or delete on public.baby_events
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Croissance (table dédiée : colonnes numériques typées pour les courbes)
-- -----------------------------------------------------------------------------
create table public.growth_records (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  baby_id       uuid not null,
  measured_at   timestamptz not null,
  weight_kg     numeric(5, 3) check (weight_kg between 0.3 and 40),
  length_cm     numeric(4, 1) check (length_cm between 20 and 150),
  head_cm       numeric(4, 1) check (head_cm between 20 and 70),
  comment       text check (char_length(comment) <= 500),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint growth_records_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete cascade,
  constraint growth_records_one_measure check (num_nonnulls(weight_kg, length_cm, head_cm) >= 1)
);
create index growth_records_baby on public.growth_records (baby_id, measured_at);

create trigger growth_records_created_by before insert or update on public.growth_records
  for each row execute function public.set_created_by();
create trigger growth_records_updated_at before update on public.growth_records
  for each row execute function public.set_updated_at();
create trigger growth_records_audit after update or delete on public.growth_records
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Stock de lait maternel : un contenant + ses mouvements (utilisation, perte,
-- correction). Restant = volume initial + somme des mouvements.
-- -----------------------------------------------------------------------------
create table public.breast_milk_stocks (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households (id) on delete cascade,
  pumping_event_id  uuid,
  volume_ml         integer not null check (volume_ml between 1 and 1000),
  pumped_at         timestamptz not null,
  storage           text not null check (storage in ('fridge', 'freezer', 'room')),
  comment           text check (char_length(comment) <= 300),
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint breast_milk_stocks_id_household unique (id, household_id),
  constraint breast_milk_stocks_event_fk foreign key (pumping_event_id, household_id)
    references public.baby_events (id, household_id) on delete set null (pumping_event_id)
);
create index breast_milk_stocks_household on public.breast_milk_stocks (household_id, pumped_at);

create table public.breast_milk_movements (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  stock_id      uuid not null,
  kind          text not null check (kind in ('use', 'discard', 'adjust')),
  delta_ml      integer not null check (delta_ml <> 0 and (kind = 'adjust' or delta_ml < 0)),
  occurred_at   timestamptz not null default now(),
  bottle_event_id uuid,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint breast_milk_movements_stock_fk foreign key (stock_id, household_id)
    references public.breast_milk_stocks (id, household_id) on delete cascade,
  constraint breast_milk_movements_event_fk foreign key (bottle_event_id, household_id)
    references public.baby_events (id, household_id) on delete set null (bottle_event_id)
);
create index breast_milk_movements_stock on public.breast_milk_movements (stock_id, occurred_at);

create or replace function public.check_breast_milk_remaining()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_remaining integer;
begin
  select s.volume_ml + coalesce((select sum(m.delta_ml) from public.breast_milk_movements m where m.stock_id = s.id), 0)
    into v_remaining
    from public.breast_milk_stocks s where s.id = new.stock_id;
  if v_remaining < 0 then
    raise exception 'Quantité supérieure au lait disponible dans ce contenant' using errcode = '23514';
  end if;
  return null;
end $$;

create trigger breast_milk_movements_remaining after insert or update on public.breast_milk_movements
  for each row execute function public.check_breast_milk_remaining();
create trigger breast_milk_stocks_created_by before insert or update on public.breast_milk_stocks
  for each row execute function public.set_created_by();
create trigger breast_milk_stocks_updated_at before update on public.breast_milk_stocks
  for each row execute function public.set_updated_at();
create trigger breast_milk_movements_created_by before insert or update on public.breast_milk_movements
  for each row execute function public.set_created_by();

create view public.breast_milk_stock_levels with (security_invoker = true) as
select s.id, s.household_id, s.pumped_at, s.storage, s.volume_ml,
       s.volume_ml + coalesce(sum(m.delta_ml), 0)::integer as remaining_ml
  from public.breast_milk_stocks s
  left join public.breast_milk_movements m on m.stock_id = s.id
 group by s.id;
