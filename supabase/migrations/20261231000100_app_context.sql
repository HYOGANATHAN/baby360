-- =============================================================================
-- Baby 360 — 0029 · Contexte de l'application en un seul aller-retour.
-- Chaque page privée lisait, l'une après l'autre : foyer et blocage, puis
-- profil, foyer et membres, puis profils des membres, puis bébés (4 allers-
-- retours vers la base). app_context() renvoie tout d'un coup.
-- Security invoker : les règles d'accès (RLS) sont les mêmes que pour les
-- lectures séparées. Sans foyer, household_id est null : l'application le crée
-- (ensure_household) puis relit par l'ancien chemin.
-- =============================================================================

create or replace function public.app_context()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_household uuid;
begin
  if v_uid is null then
    return null;
  end if;
  if public.my_account_blocked() then
    return jsonb_build_object('blocked', true);
  end if;
  v_household := public.current_household_id();
  return jsonb_build_object(
    'blocked', false,
    'household_id', v_household,
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'household', (select to_jsonb(h) from public.households h where h.id = v_household),
    'members', coalesce((
      select jsonb_agg(
        to_jsonb(m) || jsonb_build_object('profile', (
          select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'avatar_color', p.avatar_color)
          from public.profiles p where p.id = m.user_id))
        order by m.joined_at)
      from public.household_members m where m.household_id = v_household), '[]'::jsonb),
    'babies', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.birth_date)
      from public.babies b where b.household_id = v_household), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.app_context() from public, anon;
grant execute on function public.app_context() to authenticated;
