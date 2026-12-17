-- =============================================================================
-- Baby 360 — 0032 · Stocks : codes-barres, seuil d'alerte, lingettes par change.
--
-- * inventory_barcodes : un code-barres (EAN/UPC) photographié est associé à un
--   stock du foyer, avec la contenance du paquet (52 couches, 1 boîte…) :
--   le scanner à nouveau retrouve le stock et ajoute « 1 paquet » d'un geste.
-- * inventories.alert_threshold : seuil fixé par les parents (en unités du stock).
--   Sans seuil, l'alerte part à 10 % du stock après le dernier achat
--   (restock_level, calculé dans la vue ; règle dans lib/stock.ts).
-- * inventories.per_diaper_change : un stock de lingettes peut être déduit à chaque
--   change (2 lingettes par change, par exemple) ; une activité peut donc déduire
--   plusieurs stocks (couches et lingettes) : unicité (activité, stock).
-- * Notifications : réglage « stock » par appareil, et push_stock_alerts() pour la
--   tâche planifiée (stocks sous le seuil, personnes du domaine « stocks »).
-- =============================================================================

-- Seuil et lingettes ----------------------------------------------------------
alter table public.inventories add column if not exists alert_threshold numeric(10, 2);
alter table public.inventories add column if not exists per_diaper_change numeric(5, 2);

alter table public.inventories drop constraint if exists inventories_alert_threshold_range;
alter table public.inventories
  add constraint inventories_alert_threshold_range check (alert_threshold is null or alert_threshold between 0 and 100000);
alter table public.inventories drop constraint if exists inventories_per_change_wipes;
alter table public.inventories
  add constraint inventories_per_change_wipes check (
    per_diaper_change is null or (category = 'wipes' and per_diaper_change between 0.5 and 20));

create unique index if not exists inventories_one_wipes_deduct
  on public.inventories (household_id) where per_diaper_change is not null and is_active;

-- Une activité peut déduire plusieurs stocks (un mouvement par stock)
alter table public.inventory_movements drop constraint if exists inventory_movements_baby_event_id_key;
alter table public.inventory_movements drop constraint if exists inventory_movements_event_inventory_key;
alter table public.inventory_movements
  add constraint inventory_movements_event_inventory_key unique (baby_event_id, inventory_id);

-- Change de couche : une couche du stock suivi, et les lingettes du stock de lingettes suivi
create or replace function public.deduct_diaper_from_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_inventory uuid;
  v_wipes uuid;
  v_per_change numeric;
begin
  if new.type <> 'diaper' or (tg_op = 'UPDATE' and old.type = 'diaper') then
    return null;
  end if;
  select id into v_inventory
    from public.inventories
   where household_id = new.household_id and deduct_on_diaper_change and is_active;
  if v_inventory is not null then
    insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, baby_event_id)
    values (new.household_id, v_inventory, 'consumption', -1, new.started_at, new.id)
    on conflict (baby_event_id, inventory_id) do nothing;
  end if;
  select id, per_diaper_change into v_wipes, v_per_change
    from public.inventories
   where household_id = new.household_id and per_diaper_change is not null and is_active;
  if v_wipes is not null then
    insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, baby_event_id)
    values (new.household_id, v_wipes, 'consumption', -v_per_change, new.started_at, new.id)
    on conflict (baby_event_id, inventory_id) do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.deduct_diaper_from_stock() from public, anon, authenticated;

-- Biberon : même règle qu'en 0028, avec la nouvelle unicité (activité, stock)
create or replace function public.deduct_bottle_from_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_inventory uuid;
  v_ml_per_unit numeric;
  v_volume numeric;
begin
  v_volume := case
    when new.type = 'bottle' and coalesce(new.data ->> 'milk_type', 'formula') = 'formula'
         and jsonb_typeof(new.data -> 'volume_ml') = 'number'
    then (new.data ->> 'volume_ml')::numeric end;

  if v_volume is null or v_volume <= 0 then
    if tg_op = 'UPDATE' and old.type = 'bottle' then
      delete from public.inventory_movements where baby_event_id = new.id;
    end if;
    return null;
  end if;

  select id, ml_per_unit into v_inventory, v_ml_per_unit
    from public.inventories
   where household_id = new.household_id and deduct_on_bottle and is_active;
  if v_inventory is null then
    return null;
  end if;
  -- Le stock de lait suivi a changé depuis : la déduction passe au nouveau
  delete from public.inventory_movements where baby_event_id = new.id and inventory_id <> v_inventory;
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, baby_event_id)
  values (new.household_id, v_inventory, 'consumption', -round(v_volume / v_ml_per_unit, 4), new.started_at, new.id)
  on conflict (baby_event_id, inventory_id) do update
    set quantity = excluded.quantity, occurred_at = excluded.occurred_at;
  return null;
end;
$$;
revoke execute on function public.deduct_bottle_from_stock() from public, anon, authenticated;

-- Codes-barres ------------------------------------------------------------------
create table if not exists public.inventory_barcodes (
  household_id   uuid not null references public.households (id) on delete cascade,
  barcode        text not null check (barcode ~ '^[0-9]{8,14}$'),
  inventory_id   uuid not null,
  -- unités du stock dans un paquet (52 couches, 64 lingettes, 1 boîte)
  pack_quantity  numeric(10, 2) check (pack_quantity is null or (pack_quantity > 0 and pack_quantity <= 100000)),
  product_name   text check (char_length(product_name) <= 160),
  brand          text check (char_length(brand) <= 80),
  created_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  primary key (household_id, barcode),
  constraint inventory_barcodes_inventory_fk foreign key (inventory_id, household_id)
    references public.inventories (id, household_id) on delete cascade
);
create index if not exists inventory_barcodes_inventory on public.inventory_barcodes (inventory_id);
alter table public.inventory_barcodes enable row level security;

drop policy if exists inventory_barcodes_select_household on public.inventory_barcodes;
drop policy if exists inventory_barcodes_insert_household on public.inventory_barcodes;
drop policy if exists inventory_barcodes_update_household on public.inventory_barcodes;
drop policy if exists inventory_barcodes_delete_household on public.inventory_barcodes;
create policy inventory_barcodes_select_household on public.inventory_barcodes for select to authenticated
  using (household_id in (select public.my_household_ids_for('stocks')));
create policy inventory_barcodes_insert_household on public.inventory_barcodes for insert to authenticated
  with check (household_id in (select public.my_household_ids_for('stocks')));
create policy inventory_barcodes_update_household on public.inventory_barcodes for update to authenticated
  using (household_id in (select public.my_household_ids_for('stocks')))
  with check (household_id in (select public.my_household_ids_for('stocks')));
create policy inventory_barcodes_delete_household on public.inventory_barcodes for delete to authenticated
  using (household_id in (select public.my_household_ids_for('stocks')));
revoke all on public.inventory_barcodes from anon, authenticated;
grant select, insert, update, delete on public.inventory_barcodes to authenticated;

-- Niveaux : seuil, lingettes par change et stock après le dernier achat -------------
drop view if exists public.inventory_levels;
create view public.inventory_levels with (security_invoker = true) as
select i.id as inventory_id, i.household_id, i.name, i.category, i.unit, i.size_label, i.product_id,
       coalesce(sum(m.quantity), 0) as remaining,
       coalesce(-sum(m.quantity) filter (where m.kind = 'consumption' and m.occurred_at >= now() - interval '14 days'), 0)
         as consumed_14d,
       min(m.occurred_at) as first_movement_at,
       i.deduct_on_diaper_change,
       i.expires_on,
       i.opened_on,
       i.deduct_on_bottle,
       i.ml_per_unit,
       i.alert_threshold,
       i.per_diaper_change,
       r.restock_id,
       r.restock_level
  from public.inventories i
  left join public.inventory_movements m on m.inventory_id = i.id
  -- Dernier achat (ou quantité de départ) et stock juste après : base du seuil de 10 %
  left join lateral (
    select p.id as restock_id,
           (select coalesce(sum(q.quantity), 0) from public.inventory_movements q
             where q.inventory_id = i.id and (q.occurred_at, q.created_at) <= (p.occurred_at, p.created_at)) as restock_level
      from public.inventory_movements p
     where p.inventory_id = i.id and p.kind in ('initial', 'purchase')
     order by p.occurred_at desc, p.created_at desc
     limit 1
  ) r on true
 where i.is_active
 group by i.id, r.restock_id, r.restock_level;
grant select on public.inventory_levels to authenticated;

-- Notifications de stock ------------------------------------------------------------
alter table public.push_subscriptions add column if not exists stock boolean not null default true;
grant update (stock) on public.push_subscriptions to authenticated;

/*
 * Stocks sous leur seuil (seuil des parents, sinon 10 % du stock après le dernier
 * achat ; épuisés compris), avec les abonnements « stock » des personnes qui ont le
 * domaine « stocks » dans ce foyer. La tâche planifiée envoie une alerte par
 * personne et par réapprovisionnement (clé stock:<stock>:<dernier achat>).
 */
create or replace function public.push_stock_alerts(p_secret text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform private.check_push_secret(p_secret);
  with low as (
    select l.inventory_id, l.household_id, l.name, l.category, l.unit, l.remaining, l.alert_threshold, l.restock_level, l.restock_id
      from public.inventory_levels l
     where l.restock_id is not null
       and (l.alert_threshold is not null or l.restock_level > 0)
       -- même arrondi que l'écran : unité supérieure, lait au dixième de boîte
       and l.remaining <= coalesce(l.alert_threshold,
             case when l.category = 'formula' then round(l.restock_level * 0.10, 1) else ceil(l.restock_level * 0.10) end)
  ),
  people as (
    select distinct low.inventory_id, m.user_id
      from low
      join public.household_members m on m.household_id = low.household_id
     where (m.role = 'owner' or 'stocks' = any (m.permissions)) and not public.is_user_blocked(m.user_id)
       and exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id and s.stock)
  )
  select jsonb_build_object(
    'alerts', coalesce((select jsonb_agg(jsonb_build_object(
                  'inventory_id', low.inventory_id, 'name', low.name, 'unit', low.unit, 'remaining', low.remaining,
                  'alert_threshold', low.alert_threshold, 'restock_level', low.restock_level, 'restock_id', low.restock_id,
                  'user_ids', (select jsonb_agg(p.user_id) from people p where p.inventory_id = low.inventory_id)))
                from low where exists (select 1 from people p where p.inventory_id = low.inventory_id)), '[]'),
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                from public.push_subscriptions s where s.stock and s.user_id in (select user_id from people)), '[]')
  ) into v;
  return v;
end;
$$;
revoke all on function public.push_stock_alerts(text) from public;
grant execute on function public.push_stock_alerts(text) to anon, authenticated;
