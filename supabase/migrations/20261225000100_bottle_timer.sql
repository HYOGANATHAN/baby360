-- Chronomètre de biberon : un biberon peut être démarré (heure de début) puis arrêté
-- (quantité, type de lait, heure de fin). Pendant le chronomètre, il n'a ni quantité
-- ni fin ; un biberon saisi normalement garde sa quantité obligatoire.
-- Un seul biberon en cours à la fois par bébé, partagé entre les parents.

create or replace function public.baby_event_data_is_valid(p_type text, p_data jsonb, p_ended_at timestamptz)
returns boolean language sql immutable as $$
  select jsonb_typeof(p_data) = 'object'
     and coalesce(char_length(p_data ->> 'comment'), 0) <= 500
     and case p_type
       -- Biberon : quantité obligatoire, sauf chronomètre en cours (ni quantité ni fin).
       when 'bottle' then (p_ended_at is null and not (p_data ? 'volume_ml'))
                          or (public.jsonb_num_between(p_data, 'volume_ml', 1, 400)
                              and coalesce(p_data ->> 'milk_type', 'formula') in ('formula', 'breast_milk', 'other'))
       when 'breastfeeding' then p_ended_at is null
                          or (public.jsonb_num_between(p_data, 'left_min', 0, 180)
                              and public.jsonb_num_between(p_data, 'right_min', 0, 180)
                              and (p_data ->> 'left_min')::numeric + (p_data ->> 'right_min')::numeric > 0)
       when 'pumping' then public.jsonb_num_between(p_data, 'volume_ml', 0, 600)
                          and public.jsonb_num_between(p_data, 'duration_min', 1, 180)
                          and coalesce(p_data ->> 'side', 'both') in ('left', 'right', 'both')
       when 'sleep' then coalesce(p_data ->> 'kind', 'nap') in ('nap', 'night')
       when 'diaper' then p_data ->> 'kind' in ('wet', 'dirty', 'mixed')
       when 'temperature' then public.jsonb_num_between(p_data, 'celsius', 34, 43)
       when 'bath' then true
       when 'solid_food' then public.jsonb_text_ok(p_data, 'food', 80)
       when 'medication' then public.jsonb_text_ok(p_data, 'name', 80)
       when 'note' then public.jsonb_text_ok(p_data, 'text', 1000)
       else false
     end;
$$;

create unique index if not exists baby_events_one_running_bottle
  on public.baby_events (baby_id)
  where type = 'bottle' and ended_at is null and not (data ? 'volume_ml');
