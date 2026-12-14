-- =============================================================================
-- Baby 360 — 0028 · Lait infantile déduit à chaque biberon.
-- Un stock de lait infantile par foyer peut être « déduit à chaque biberon » :
-- on indique combien de ml de biberon une boîte permet de préparer
-- (ml_per_unit, inscrit sur la boîte) ; chaque biberon de lait infantile noté
-- retire volume / ml_per_unit boîte. Modifier ou supprimer le biberon corrige
-- le stock. Quantités des mouvements : 4 décimales (une fraction de boîte).
-- =============================================================================

alter table public.inventories add column if not exists deduct_on_bottle boolean not null default false;
alter table public.inventories add column if not exists ml_per_unit numeric(7, 1);

alter table public.inventories drop constraint if exists inventories_ml_per_unit_range;
alter table public.inventories
  add constraint inventories_ml_per_unit_range check (ml_per_unit is null or ml_per_unit between 100 and 20000);
alter table public.inventories drop constraint if exists inventories_deduct_bottle_formula;
alter table public.inventories
  add constraint inventories_deduct_bottle_formula check (not deduct_on_bottle or (category = 'formula' and ml_per_unit is not null));

create unique index if not exists inventories_one_bottle_deduct
  on public.inventories (household_id) where deduct_on_bottle and is_active;

-- Fractions de boîte : 120 ml sur 5 600 ml = 0,0214 boîte
drop view if exists public.inventory_levels;
alter table public.inventory_movements alter column quantity type numeric(12, 4);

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
       i.ml_per_unit
  from public.inventories i
  left join public.inventory_movements m on m.inventory_id = i.id
 where i.is_active
 group by i.id;
grant select on public.inventory_levels to authenticated;

-- Déduction : droits de l'utilisateur (RLS) ; sans stock visible et coché, rien n'est déduit.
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
    -- Plus un biberon de lait infantile (type ou lait changé, quantité retirée) : on rend la quantité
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
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, baby_event_id)
  values (new.household_id, v_inventory, 'consumption', -round(v_volume / v_ml_per_unit, 4), new.started_at, new.id)
  on conflict (baby_event_id) do update
    set quantity = excluded.quantity, occurred_at = excluded.occurred_at, inventory_id = excluded.inventory_id;
  return null;
end;
$$;

drop trigger if exists baby_events_deduct_bottle on public.baby_events;
create trigger baby_events_deduct_bottle
  after insert or update of type, data, started_at on public.baby_events
  for each row execute function public.deduct_bottle_from_stock();

revoke execute on function public.deduct_bottle_from_stock() from public, anon, authenticated;

-- La synchronisation d'origine effaçait la déduction de tout ce qui n'est pas une
-- couche : les biberons gardent la leur (gérée ci-dessus).
create or replace function public.sync_inventory_from_event()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.type not in ('diaper', 'bottle') then
    delete from public.inventory_movements where baby_event_id = new.id;
  elsif new.started_at is distinct from old.started_at then
    update public.inventory_movements set occurred_at = new.started_at where baby_event_id = new.id;
  end if;
  return null;
end $$;
