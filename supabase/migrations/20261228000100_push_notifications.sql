-- Baby 360 - Notifications (Web Push) : rappels de repas, de change et de médicament.
--
-- * push_subscriptions : un abonnement par appareil (clés publiques fournies par
--   le navigateur), avec les rappels choisis. Chacun ne voit que les siens.
-- * push_sent : journal des rappels déjà envoyés (un seul envoi par personne et
--   par rappel, même si la tâche planifiée tourne deux fois).
-- * La tâche planifiée (pg_cron, chaque minute) appelle le site, qui lit les
--   données utiles par push_tick_data() : la fonction n'ouvre rien sans le
--   secret partagé, dont seule l'empreinte est gardée ici (schéma privé, hors API).
--   Aucune clé de service n'est donc nécessaire côté site.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.push_cron (
  id int primary key default 1 check (id = 1),
  secret_hash bytea not null,
  updated_at timestamptz not null default now()
);
revoke all on private.push_cron from public, anon, authenticated;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https?://' and length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{21,24}$'),
  feed boolean not null default true,
  diaper boolean not null default true,
  medication boolean not null default true,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_subscriptions_update_own on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
-- Pas d'insertion directe : save_push_subscription() (un appareil change de main si un autre compte s'y abonne).
revoke all on public.push_subscriptions from anon, authenticated;
grant select, update (feed, diaper, medication), delete on public.push_subscriptions to authenticated;

create table if not exists public.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (length(key) <= 200),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_sent enable row level security; -- aucune politique : accès par les fonctions ci-dessous seulement
revoke all on public.push_sent from anon, authenticated;

-- Abonne l'appareil au compte connecté (remplace un ancien abonnement du même appareil).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_feed boolean, p_diaper boolean, p_medication boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null or public.is_user_blocked((select auth.uid())) then
    raise exception 'Connexion requise.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, feed, diaper, medication)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, p_feed, p_diaper, p_medication)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, boolean, boolean, boolean) to authenticated;

create or replace function private.check_push_secret(p_secret text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or length(p_secret) < 32
     or not exists (select 1 from private.push_cron c where c.secret_hash = extensions.digest(p_secret, 'sha256')) then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
end;
$$;

/*
 * Données de la tâche planifiée : abonnements actifs, bébés que leurs titulaires
 * suivent (domaine « suivi »), activités des 3 derniers jours (repas, changes,
 * prises de médicament) et traitements en cours. Le strict nécessaire aux rappels.
 */
create or replace function public.push_tick_data(p_secret text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform private.check_push_secret(p_secret);
  with subs as (
    select s.* from public.push_subscriptions s
    where (s.feed or s.diaper or s.medication) and not public.is_user_blocked(s.user_id)
  ),
  access as (
    select distinct m.user_id, b.id as baby_id
    from public.household_members m
    join public.babies b on b.household_id = m.household_id
    where m.user_id in (select user_id from subs) and (m.role = 'owner' or 'suivi' = any (m.permissions))
  ),
  bb as (
    select b.id, b.first_name, b.birth_date, b.feed_interval_min, b.diaper_interval_min,
           (select jsonb_agg(a.user_id) from access a where a.baby_id = b.id) as user_ids
    from public.babies b where b.id in (select baby_id from access)
  )
  select jsonb_build_object(
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
                                                                    'feed', s.feed, 'diaper', s.diaper, 'medication', s.medication)) from subs s), '[]'),
    'babies', coalesce((select jsonb_agg(to_jsonb(bb)) from bb), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('baby_id', e.baby_id, 'type', e.type, 'started_at', e.started_at, 'ended_at', e.ended_at,
                                                             'treatment_id', e.data ->> 'treatment_id', 'slot', e.data ->> 'slot', 'volume_ml', e.data -> 'volume_ml'))
                        from public.baby_events e
                        where e.baby_id in (select id from bb) and e.type in ('bottle', 'breastfeeding', 'diaper', 'medication')
                          and e.started_at > now() - interval '3 days'), '[]'),
    'treatments', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'baby_id', t.baby_id, 'name', t.name, 'dose', t.dose, 'starts_on', t.starts_on, 'ends_on', t.ends_on,
                                                                 'morning', t.morning, 'noon', t.noon, 'evening', t.evening,
                                                                 'morning_at', t.morning_at, 'noon_at', t.noon_at, 'evening_at', t.evening_at))
                            from public.treatments t
                            where t.baby_id in (select id from bb) and (t.ends_on is null or t.ends_on >= current_date - 1)), '[]')
  ) into v;
  return v;
end;
$$;

/*
 * Réserve les rappels à envoyer : renvoie ceux qui ne l'ont jamais été
 * (p_items : [{user_id, key}]). Purge le journal de plus de 3 jours et oublie
 * les appareils désabonnés (p_gone : identifiants d'abonnements expirés).
 */
create or replace function public.push_claim(p_secret text, p_items jsonb, p_gone uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform private.check_push_secret(p_secret);
  delete from public.push_sent where sent_at < now() - interval '3 days';
  delete from public.push_subscriptions where id = any (coalesce(p_gone, '{}'));
  with ins as (
    insert into public.push_sent (user_id, key)
    select (i ->> 'user_id')::uuid, i ->> 'key' from jsonb_array_elements(coalesce(p_items, '[]')) i
    on conflict do nothing
    returning user_id, key
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'key', key)), '[]') into v from ins;
  return v;
end;
$$;

/* Note la date du dernier envoi réussi (suivi des appareils encore actifs). */
create or replace function public.push_mark_sent(p_secret text, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_push_secret(p_secret);
  update public.push_subscriptions set last_sent_at = now() where id = any (coalesce(p_ids, '{}'));
end;
$$;

revoke all on function public.push_tick_data(text), public.push_claim(text, jsonb, uuid[]), public.push_mark_sent(text, uuid[]) from public;
grant execute on function public.push_tick_data(text), public.push_claim(text, jsonb, uuid[]), public.push_mark_sent(text, uuid[]) to anon, authenticated;
revoke all on function private.check_push_secret(text) from public, anon, authenticated;
