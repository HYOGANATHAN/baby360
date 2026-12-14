-- =============================================================================
-- Baby 360 — 0027 · Mes soignants : pédiatre, médecin, pharmacie… saisis à la main
-- par le foyer (nom, adresse, téléphone, e-mail). Partagés par le foyer, domaine
-- santé. L'e-mail sert à préparer l'envoi du rapport ou de la carte mutuelle.
-- =============================================================================

create table if not exists public.care_contacts (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  kind          text not null check (kind in ('pediatrician', 'doctor', 'pharmacy', 'pmi', 'other')),
  name          text not null check (char_length(trim(name)) between 1 and 120),
  address       text check (char_length(address) <= 200),
  phone         text check (char_length(phone) <= 30),
  email         text check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes         text check (char_length(notes) <= 500),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists care_contacts_by_household on public.care_contacts (household_id, kind, name);

alter table public.care_contacts enable row level security;

drop trigger if exists care_contacts_created_by on public.care_contacts;
create trigger care_contacts_created_by before insert or update on public.care_contacts
  for each row execute function public.set_created_by();
drop trigger if exists care_contacts_updated_at on public.care_contacts;
create trigger care_contacts_updated_at before update on public.care_contacts
  for each row execute function public.set_updated_at();
drop trigger if exists care_contacts_audit on public.care_contacts;
create trigger care_contacts_audit after update or delete on public.care_contacts
  for each row execute function public.audit_row_change();

drop policy if exists care_contacts_select_household on public.care_contacts;
drop policy if exists care_contacts_insert_household on public.care_contacts;
drop policy if exists care_contacts_update_household on public.care_contacts;
drop policy if exists care_contacts_delete_household on public.care_contacts;
create policy care_contacts_select_household on public.care_contacts for select to authenticated
  using (household_id in (select public.my_household_ids_for('sante')));
create policy care_contacts_insert_household on public.care_contacts for insert to authenticated
  with check (household_id in (select public.my_household_ids_for('sante')));
create policy care_contacts_update_household on public.care_contacts for update to authenticated
  using (household_id in (select public.my_household_ids_for('sante')))
  with check (household_id in (select public.my_household_ids_for('sante')));
create policy care_contacts_delete_household on public.care_contacts for delete to authenticated
  using (household_id in (select public.my_household_ids_for('sante')));

revoke all on public.care_contacts from anon, authenticated;
grant select, insert, update, delete on public.care_contacts to authenticated;
