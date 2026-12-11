-- =============================================================================
-- Baby 360 — 0011 · ensure_household sans conflit entre requêtes simultanées.
-- Après un retrait du foyer, plusieurs requêtes (page, préchargements) peuvent
-- recréer un foyer en même temps : la seconde échouait (un foyer par personne).
-- Un verrou transactionnel par utilisateur sérialise la création.
-- =============================================================================
create or replace function public.ensure_household(p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('baby360.ensure_household:' || v_uid::text, 0));
  select household_id into v_household_id from public.household_members where user_id = v_uid;
  if v_household_id is not null then
    return v_household_id;
  end if;
  insert into public.households (name, created_by)
    values (left(coalesce(nullif(trim(p_name), ''), 'Mon foyer'), 80), v_uid)
    returning id into v_household_id;
  insert into public.household_members (household_id, user_id, role) values (v_household_id, v_uid, 'owner');
  return v_household_id;
end $$;

revoke execute on function public.ensure_household(text) from public, anon;
grant execute on function public.ensure_household(text) to authenticated;
