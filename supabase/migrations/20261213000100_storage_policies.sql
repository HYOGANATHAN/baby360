-- =============================================================================
-- Baby 360 — 0010 · Espaces de fichiers privés (phase 5).
-- Rejoue, de façon idempotente, la création des buckets et des politiques de
-- 0007 : utile quand le schéma storage n'existait pas encore à ce moment-là.
-- Ajoute la mise à jour (remplacement d'une photo) dans le dossier du foyer.
-- =============================================================================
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

  drop policy if exists "baby360 lecture fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 dépôt fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 suppression fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 remplacement fichiers du foyer" on storage.objects;

  create policy "baby360 lecture fichiers du foyer" on storage.objects for select to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos')
           and public.storage_path_household(name) in (select public.my_household_ids()));
  create policy "baby360 dépôt fichiers du foyer" on storage.objects for insert to authenticated
    with check (bucket_id in ('medical-documents', 'baby-photos')
                and public.storage_path_household(name) in (select public.my_household_ids()));
  create policy "baby360 remplacement fichiers du foyer" on storage.objects for update to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos')
           and public.storage_path_household(name) in (select public.my_household_ids()))
    with check (bucket_id in ('medical-documents', 'baby-photos')
                and public.storage_path_household(name) in (select public.my_household_ids()));
  create policy "baby360 suppression fichiers du foyer" on storage.objects for delete to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos')
           and public.storage_path_household(name) in (select public.my_household_ids()));
end $$;
