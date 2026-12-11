-- =============================================================================
-- Baby 360 — 0009 · Déduction automatique du stock de couches (phase 4).
-- Un seul stock de couches par foyer est « déduit à chaque change ». Chaque
-- change de couche enregistré (par l'un ou l'autre parent, y compris une
-- saisie rejouée) retire une unité de ce stock, une seule fois.
-- =============================================================================

alter table public.inventories
  add column if not exists deduct_on_diaper_change boolean not null default false;

alter table public.inventories drop constraint if exists inventories_deduct_only_diapers;
alter table public.inventories
  add constraint inventories_deduct_only_diapers check (not deduct_on_diaper_change or category = 'diapers');

create unique index if not exists inventories_one_auto_deduct
  on public.inventories (household_id) where deduct_on_diaper_change and is_active;

-- Déduction : exécutée avec les droits de l'utilisateur (RLS s'applique), dans
-- le foyer de l'activité. Sans stock suivi, rien n'est déduit.
create or replace function public.deduct_diaper_from_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_inventory uuid;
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
    on conflict (baby_event_id) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists baby_events_deduct_diaper on public.baby_events;
create trigger baby_events_deduct_diaper
  after insert or update of type on public.baby_events
  for each row execute function public.deduct_diaper_from_stock();

revoke execute on function public.deduct_diaper_from_stock() from public, anon, authenticated;

-- La vue des niveaux expose l'indicateur (security_invoker conservé).
create or replace view public.inventory_levels with (security_invoker = true) as
select i.id as inventory_id, i.household_id, i.name, i.category, i.unit, i.size_label, i.product_id,
       coalesce(sum(m.quantity), 0) as remaining,
       coalesce(-sum(m.quantity) filter (where m.kind = 'consumption' and m.occurred_at >= now() - interval '14 days'), 0)
         as consumed_14d,
       min(m.occurred_at) as first_movement_at,
       i.deduct_on_diaper_change
  from public.inventories i
  left join public.inventory_movements m on m.inventory_id = i.id
 where i.is_active
 group by i.id;
