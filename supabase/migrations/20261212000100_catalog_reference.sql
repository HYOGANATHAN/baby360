-- =============================================================================
-- Baby 360 — 0008 · Catégories de référence du catalogue (phase 3).
-- Données de structure, pas de démonstration : nécessaires au comparateur.
-- Idempotent : ne remplace rien d'existant.
-- =============================================================================

insert into public.product_categories (slug, name, kind, is_safety_critical, sort_order) values
  ('couches',        'Couches',          'diapers',    false, 10),
  ('lingettes',      'Lingettes',        'consumable', false, 20),
  ('poussettes',     'Poussettes',       'equipment',  true,  30),
  ('sieges-auto',    'Sièges auto',      'equipment',  true,  40),
  ('lits-bebe',      'Lits bébé',        'equipment',  true,  50),
  ('chaises-hautes', 'Chaises hautes',   'equipment',  true,  60),
  ('porte-bebes',    'Porte-bébés',      'equipment',  true,  70)
on conflict (slug) do nothing;

-- Une couche doit avoir une taille et un nombre d'unités : sinon le prix par
-- couche n'a pas de sens. Contrôlé par la base, pas seulement par l'interface.
create or replace function public.check_diaper_product()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select kind from public.product_categories where id = new.category_id) = 'diapers'
     and (new.size_label is null or new.units_per_pack is null) then
    raise exception 'Une couche doit avoir une taille (T0 à T7) et un nombre de couches par paquet'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists products_diaper_check on public.products;
create trigger products_diaper_check
  before insert or update on public.products
  for each row execute function public.check_diaper_product();

revoke execute on function public.check_diaper_product() from public, anon, authenticated;
