-- Baby 360 - Tâche planifiée des notifications (rappels repas, change, médicament)
--
-- À exécuter UNE fois dans l'éditeur SQL du projet Supabase hébergé, APRÈS la
-- migration 20261228000100_push_notifications.sql. Rejouable sans risque
-- (le secret et la tâche sont remplacés, rien n'est supprimé d'autre).
--
-- Avant de lancer : remplacez <CRON_SECRET> ci-dessous par la valeur de
-- CRON_SECRET (celle collée dans Vercel, générée par scripts/notifications-keys.mjs).
-- Ne gardez pas ce fichier modifié : le secret ne doit pas aller dans Git.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  s text := '<CRON_SECRET>';
begin
  if s like '<%' or length(s) < 32 then
    raise exception 'Remplacez d''abord <CRON_SECRET> par la valeur de CRON_SECRET (32 caractères au moins).';
  end if;
  -- Empreinte, pour que la base reconnaisse le site
  insert into private.push_cron (id, secret_hash, updated_at) values (1, extensions.digest(s, 'sha256'), now())
  on conflict (id) do update set secret_hash = excluded.secret_hash, updated_at = now();
  -- Secret chiffré dans le coffre (Vault), pour que la tâche s'annonce au site
  delete from vault.secrets where name = 'baby360_cron_secret';
  perform vault.create_secret(s, 'baby360_cron_secret', 'Baby 360 : secret de la tâche des notifications');
end $$;

-- Chaque minute : le site calcule et envoie les rappels dus.
-- Adresse du site : à adapter si le domaine Vercel est différent.
select cron.schedule(
  'baby360-rappels',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://baby360.vercel.app/notifications/envoi',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'baby360_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
  $job$
);

-- Vérifications (facultatif) :
--   select jobname, schedule, active from cron.job;
--   select status_code, created from net._http_response order by created desc limit 5;  -- 200 attendu
-- Arrêter les notifications :  select cron.unschedule('baby360-rappels');
