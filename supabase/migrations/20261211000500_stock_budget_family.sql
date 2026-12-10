-- =============================================================================
-- Baby 360 — 0005 · Stocks, budget, listes de courses et tâches
-- Stock restant = initial + achats − consommations + ajustements
-- (somme signée des mouvements, jamais un champ « quantité » modifié à la main).
-- =============================================================================

create table public.inventories (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 80),
  category      text not null check (category in ('diapers', 'wipes', 'hygiene', 'formula')),
  unit          text not null check (char_length(trim(unit)) between 1 and 20),
  product_id    uuid references public.products (id) on delete set null,
  size_label    text check (size_label ~ '^T[0-7]$'),
  is_active     boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint inventories_id_household unique (id, household_id),
  constraint inventories_name_unique unique (household_id, name)
);

create table public.inventory_movements (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null,
  inventory_id   uuid not null,
  kind           text not null check (kind in ('initial', 'purchase', 'consumption', 'adjustment')),
  quantity       numeric(10, 2) not null,
  occurred_at    timestamptz not null default now(),
  -- un change de couche ne peut déduire qu'une seule unité (unicité) ;
  -- supprimer le change supprime la déduction (cascade) = stock corrigé.
  baby_event_id  uuid unique,
  expense_id     uuid,
  note           text check (char_length(note) <= 200),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint inventory_movements_inventory_fk foreign key (inventory_id, household_id)
    references public.inventories (id, household_id) on delete cascade,
  constraint inventory_movements_event_fk foreign key (baby_event_id, household_id)
    references public.baby_events (id, household_id) on delete cascade,
  constraint inventory_movements_sign check (
       (kind = 'initial' and quantity >= 0)
    or (kind = 'purchase' and quantity > 0)
    or (kind = 'consumption' and quantity < 0)
    or (kind = 'adjustment' and quantity <> 0)),
  constraint inventory_movements_event_is_consumption check (baby_event_id is null or kind = 'consumption')
);
create index inventory_movements_inventory on public.inventory_movements (inventory_id, occurred_at);

-- Modification d'un change de couche : la date du mouvement suit ;
-- s'il ne s'agit plus d'une couche, la déduction est annulée.
create or replace function public.sync_inventory_from_event()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.type <> 'diaper' then
    delete from public.inventory_movements where baby_event_id = new.id;
  elsif new.started_at is distinct from old.started_at then
    update public.inventory_movements set occurred_at = new.started_at where baby_event_id = new.id;
  end if;
  return null;
end $$;

create trigger baby_events_sync_inventory after update of type, started_at on public.baby_events
  for each row execute function public.sync_inventory_from_event();

-- Niveaux de stock : restant et consommation des 14 derniers jours.
-- L'autonomie (restant / moyenne journalière) et le code couleur sont
-- calculés dans lib/stock.ts (testés) pour gérer « Estimation indisponible ».
create view public.inventory_levels with (security_invoker = true) as
select i.id as inventory_id, i.household_id, i.name, i.category, i.unit, i.size_label, i.product_id,
       coalesce(sum(m.quantity), 0) as remaining,
       coalesce(-sum(m.quantity) filter (where m.kind = 'consumption' and m.occurred_at >= now() - interval '14 days'), 0)
         as consumed_14d,
       min(m.occurred_at) as first_movement_at
  from public.inventories i
  left join public.inventory_movements m on m.inventory_id = i.id
 where i.is_active
 group by i.id;

create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households (id) on delete cascade,
  spent_on       date not null,
  description    text not null check (char_length(trim(description)) between 1 and 120),
  category       text not null check (category in ('diapers', 'food', 'health', 'hygiene', 'equipment',
                                                   'clothing', 'childcare', 'toys', 'other')),
  quantity       integer not null default 1 check (quantity between 1 and 1000),
  amount_eur     numeric(10, 2) not null check (amount_eur > 0 and amount_eur < 100000),
  retailer_name  text check (char_length(retailer_name) <= 80),
  -- économie réellement constatée (promo, comparaison) — distincte des estimations
  saving_eur     numeric(10, 2) not null default 0 check (saving_eur >= 0),
  comment        text check (char_length(comment) <= 300),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index expenses_household_date on public.expenses (household_id, spent_on desc);

alter table public.inventory_movements
  add constraint inventory_movements_expense_fk foreign key (expense_id)
  references public.expenses (id) on delete set null;

create table public.budgets (
  household_id  uuid not null references public.households (id) on delete cascade,
  month         date not null check (extract(day from month) = 1),
  amount_eur    numeric(10, 2) not null check (amount_eur > 0 and amount_eur < 100000),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (household_id, month)
);

create table public.shopping_list_items (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  label         text not null check (char_length(trim(label)) between 1 and 120),
  quantity      text check (char_length(quantity) <= 40),
  done_at       timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index shopping_list_items_household on public.shopping_list_items (household_id, done_at);

create table public.family_tasks (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 120),
  assigned_to   uuid references public.profiles (id) on delete set null,
  due_on        date,
  done_at       timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index family_tasks_household on public.family_tasks (household_id, done_at, due_on);

-- La personne assignée doit appartenir au même foyer.
create or replace function public.check_task_assignee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.household_members where household_id = new.household_id and user_id = new.assigned_to
  ) then
    raise exception 'La personne assignée ne fait pas partie du foyer' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger family_tasks_assignee before insert or update on public.family_tasks
  for each row execute function public.check_task_assignee();

do $$
declare t text;
begin
  foreach t in array array['inventories', 'inventory_movements', 'expenses', 'budgets', 'shopping_list_items', 'family_tasks'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.set_created_by()',
                   t || '_created_by', t);
  end loop;
  foreach t in array array['inventories', 'expenses', 'budgets', 'shopping_list_items', 'family_tasks'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;
