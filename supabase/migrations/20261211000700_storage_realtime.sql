-- =============================================================================
-- Baby 360 — 0007 · Stockage privé et temps réel
-- Buckets privés : accès par URL signée de courte durée, générée côté serveur.
-- Chemin imposé : <household_id>/<nom-de-fichier> ; un parent ne peut lire,
-- déposer ou supprimer que dans le dossier de son foyer.
-- Les blocs sont conditionnels pour rester applicables sur un PostgreSQL
-- sans les schémas Storage/Realtime (tests locaux).
-- =============================================================================

create or replace function public.storage_path_household(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and p_name !~ '\.\.'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;
grant execute on function public.storage_path_household(text) to authenticated;

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Schéma storage absent : buckets et politiques non créés (environnement de test).';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('medical-documents', 'medical-documents', false, 10485760,
     array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
    ('baby-photos', 'baby-photos', false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute $p$
    create policy "baby360 lecture fichiers du foyer" on storage.objects for select to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos')
           and public.storage_path_household(name) in (select public.my_household_ids()))
  $p$;
  execute $p$
    create policy "baby360 dépôt fichiers du foyer" on storage.objects for insert to authenticated
    with check (bucket_id in ('medical-documents', 'baby-photos')
                and public.storage_path_household(name) in (select public.my_household_ids()))
  $p$;
  execute $p$
    create policy "baby360 suppression fichiers du foyer" on storage.objects for delete to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos')
           and public.storage_path_household(name) in (select public.my_household_ids()))
  $p$;
end $$;

-- Synchronisation entre les deux parents (Supabase Realtime respecte RLS)
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publication supabase_realtime absente : temps réel non configuré.';
    return;
  end if;
  foreach t in array array['baby_events', 'growth_records', 'breast_milk_movements', 'appointments', 'reminders',
                           'inventory_movements', 'shopping_list_items', 'family_tasks'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
