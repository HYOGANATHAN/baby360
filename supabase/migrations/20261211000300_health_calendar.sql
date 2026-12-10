-- =============================================================================
-- Baby 360 — 0003 · Santé, documents, rendez-vous, rappels
-- MVP en DÉMONSTRATION : aucune donnée de santé réelle ne doit être stockée
-- avant validation réglementaire (RGPD, HDS le cas échéant) et technique.
-- =============================================================================

-- Vaccinations, médicaments prescrits, allergies, notes : même structure,
-- distinguées par « kind ».
create table public.medical_records (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null,
  baby_id       uuid not null,
  kind          text not null check (kind in ('vaccination', 'medication', 'allergy', 'note')),
  title         text not null check (char_length(trim(title)) between 1 and 120),
  details       text check (char_length(details) <= 1000),
  occurred_on   date,
  status        text check (status in ('done', 'planned', 'active', 'stopped')),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint medical_records_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete cascade
);
create index medical_records_baby on public.medical_records (baby_id, kind, occurred_on desc);

create trigger medical_records_created_by before insert or update on public.medical_records
  for each row execute function public.set_created_by();
create trigger medical_records_updated_at before update on public.medical_records
  for each row execute function public.set_updated_at();
create trigger medical_records_audit after update or delete on public.medical_records
  for each row execute function public.audit_row_change();

-- Coffre documentaire : métadonnées ici, fichier dans le bucket privé
-- « medical-documents » sous le chemin <household_id>/<uuid>.<ext>.
create table public.medical_documents (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households (id) on delete cascade,
  baby_id        uuid,
  title          text not null check (char_length(trim(title)) between 1 and 120),
  doc_type       text not null check (doc_type in ('prescription', 'insurance_card', 'medical_report',
                                                   'lab_result', 'certificate', 'other')),
  document_date  date,
  expires_on     date,
  comment        text check (char_length(comment) <= 500),
  storage_path   text not null unique
                 check (storage_path like household_id::text || '/%' and storage_path !~ '\.\.'),
  mime_type      text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes     integer not null check (size_bytes between 1 and 10485760),
  is_demo        boolean not null default true,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint medical_documents_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete set null (baby_id)
);
create index medical_documents_household on public.medical_documents (household_id, doc_type, document_date desc);

create trigger medical_documents_created_by before insert or update on public.medical_documents
  for each row execute function public.set_created_by();
create trigger medical_documents_updated_at before update on public.medical_documents
  for each row execute function public.set_updated_at();
create trigger medical_documents_audit after insert or update or delete on public.medical_documents
  for each row execute function public.audit_row_change();

-- Calendrier partagé (rendez-vous médicaux, PMI, crèche, achats, …)
create table public.appointments (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  baby_id       uuid,
  title         text not null check (char_length(trim(title)) between 1 and 120),
  kind          text not null check (kind in ('medical', 'vaccination', 'pmi', 'daycare',
                                              'shopping', 'birthday', 'other')),
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  location      text check (char_length(location) <= 200),
  notes         text check (char_length(notes) <= 1000),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint appointments_id_household unique (id, household_id),
  constraint appointments_period check (ends_at is null or ends_at > starts_at),
  constraint appointments_baby_fk foreign key (baby_id, household_id)
    references public.babies (id, household_id) on delete set null (baby_id)
);
create index appointments_household_starts on public.appointments (household_id, starts_at);

create trigger appointments_created_by before insert or update on public.appointments
  for each row execute function public.set_created_by();
create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- Rappels affichés dans l'application (pas de notification externe dans le MVP)
create table public.reminders (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households (id) on delete cascade,
  appointment_id  uuid,
  title           text not null check (char_length(trim(title)) between 1 and 120),
  remind_at       timestamptz not null,
  done_at         timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint reminders_appointment_fk foreign key (appointment_id, household_id)
    references public.appointments (id, household_id) on delete cascade
);
create index reminders_household_due on public.reminders (household_id, remind_at) where done_at is null;

create trigger reminders_created_by before insert or update on public.reminders
  for each row execute function public.set_created_by();
create trigger reminders_updated_at before update on public.reminders
  for each row execute function public.set_updated_at();
