-- =============================================================================
-- Baby 360 — 0006 · Row Level Security, privilèges et fonctions exposées
-- Règle : un parent ne voit et ne modifie que les lignes de SON foyer.
-- Le rôle « anon » n'a accès à aucune table.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Privilèges de base (défense en profondeur, en plus de RLS)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Profils : lecture via RLS, modification de deux colonnes seulement (pas is_admin)
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, avatar_color) on public.profiles to authenticated;

-- Foyers, membres, invitations, audit : écritures via fonctions uniquement
revoke insert, update, delete on public.households from authenticated;
grant update (name) on public.households to authenticated;
revoke insert, update, delete on public.household_members from authenticated;
revoke all on public.household_invitations from authenticated;
grant select (id, household_id, email, invited_by, expires_at, accepted_at, revoked_at, created_at)
  on public.household_invitations to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;

-- Mouvements de stock de lait : historique non modifiable (on corrige par un mouvement « adjust »)
revoke update on public.breast_milk_movements from authenticated;

-- -----------------------------------------------------------------------------
-- Activation de RLS sur toutes les tables exposées
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'households', 'household_members', 'household_invitations', 'audit_logs',
    'babies', 'baby_events', 'growth_records', 'breast_milk_stocks', 'breast_milk_movements',
    'medical_records', 'medical_documents', 'appointments', 'reminders',
    'brands', 'retailers', 'product_categories', 'products', 'product_attributes', 'product_offers',
    'promotions', 'favorites',
    'inventories', 'inventory_movements', 'expenses', 'budgets', 'shopping_list_items', 'family_tasks'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Tables « du foyer » : mêmes quatre politiques partout
-- (select public.my_household_ids()) est évalué une seule fois par requête.
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'babies', 'baby_events', 'growth_records', 'breast_milk_stocks', 'breast_milk_movements',
    'medical_records', 'medical_documents', 'appointments', 'reminders',
    'inventories', 'inventory_movements', 'expenses', 'budgets', 'shopping_list_items', 'family_tasks'
  ] loop
    execute format($f$create policy %I on public.%I for select to authenticated
                      using (household_id in (select public.my_household_ids()))$f$, t || '_select_household', t);
    execute format($f$create policy %I on public.%I for insert to authenticated
                      with check (household_id in (select public.my_household_ids()))$f$, t || '_insert_household', t);
    execute format($f$create policy %I on public.%I for update to authenticated
                      using (household_id in (select public.my_household_ids()))
                      with check (household_id in (select public.my_household_ids()))$f$, t || '_update_household', t);
    execute format($f$create policy %I on public.%I for delete to authenticated
                      using (household_id in (select public.my_household_ids()))$f$, t || '_delete_household', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Profils, foyers, membres, invitations, journal
-- -----------------------------------------------------------------------------
create policy profiles_select_self_or_household on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or id in (select m.user_id from public.household_members m
              where m.household_id in (select public.my_household_ids()))
  );
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy households_select_member on public.households for select to authenticated
  using (id in (select public.my_household_ids()));
create policy households_update_owner on public.households for update to authenticated
  using (public.is_household_owner(id)) with check (public.is_household_owner(id));

create policy household_members_select on public.household_members for select to authenticated
  using (household_id in (select public.my_household_ids()));

create policy household_invitations_select on public.household_invitations for select to authenticated
  using (household_id in (select public.my_household_ids()));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using (household_id in (select public.my_household_ids()));

-- -----------------------------------------------------------------------------
-- Catalogue : lecture des éléments actifs pour tout parent, tout pour l'admin
-- -----------------------------------------------------------------------------
create policy brands_read on public.brands for select to authenticated using (true);
create policy product_categories_read on public.product_categories for select to authenticated using (true);
create policy retailers_read on public.retailers for select to authenticated
  using (is_active or (select public.is_admin()));
create policy products_read on public.products for select to authenticated
  using (is_active or (select public.is_admin()));
create policy product_attributes_read on public.product_attributes for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and (p.is_active or (select public.is_admin()))));
create policy product_offers_read on public.product_offers for select to authenticated
  using (is_active or (select public.is_admin()));
-- promotions expirées masquées automatiquement aux parents
create policy promotions_read on public.promotions for select to authenticated
  using ((is_active and current_date between starts_on and ends_on) or (select public.is_admin()));

do $$
declare t text;
begin
  foreach t in array array['brands', 'retailers', 'product_categories', 'products', 'product_attributes',
                           'product_offers', 'promotions'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_admin()))',
                   t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',
                   t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_admin()))',
                   t || '_admin_delete', t);
  end loop;
end $$;

-- Favoris : strictement personnels
create policy favorites_own on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Fonctions : seules les RPC prévues sont appelables par les parents connectés
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.ensure_household(text),
  public.create_household_invitation(text),
  public.accept_household_invitation(text),
  public.revoke_household_invitation(uuid),
  public.remove_household_member(uuid),
  public.my_household_ids(),
  public.is_household_member(uuid),
  public.is_household_owner(uuid),
  public.is_admin(),
  public.current_household_id(),
  public.jsonb_num_between(jsonb, text, numeric, numeric),
  public.jsonb_text_ok(jsonb, text, integer),
  public.baby_event_data_is_valid(text, jsonb, timestamptz)
to authenticated;

-- Les nouvelles fonctions ne sont pas exécutables par défaut
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
