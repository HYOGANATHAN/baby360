-- =============================================================================
-- Baby 360 — 0004 · Catalogue partagé : marques, enseignes, produits, offres,
-- promotions, favoris. Lecture pour tout parent connecté, écriture réservée
-- aux administrateurs (vérifiée par RLS, donc côté serveur).
-- =============================================================================

create table public.brands (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(trim(name)) between 1 and 80),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.retailers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(trim(name)) between 1 and 80),
  website     text check (website is null or website ~ '^https://'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.product_categories (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name                text not null check (char_length(trim(name)) between 1 and 80),
  kind                text not null check (kind in ('diapers', 'equipment', 'consumable')),
  -- équipements de sécurité : jamais classés « meilleurs » sur le seul prix
  is_safety_critical  boolean not null default false,
  sort_order          smallint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid not null references public.product_categories (id) on delete restrict,
  brand_id          uuid not null references public.brands (id) on delete restrict,
  name              text not null check (char_length(trim(name)) between 1 and 120),
  range_name        text check (char_length(range_name) <= 80),
  size_label        text check (size_label ~ '^T[0-7]$'),
  weight_min_kg     numeric(4, 1) check (weight_min_kg >= 0),
  weight_max_kg     numeric(4, 1) check (weight_max_kg >= 0),
  units_per_pack    integer check (units_per_pack > 0),
  ean               text check (ean ~ '^([0-9]{8}|[0-9]{13})$'),
  description       text check (char_length(description) <= 2000),
  image_url         text check (image_url is null or image_url ~ '^https://'),
  source            text check (char_length(source) <= 200),
  is_demo           boolean not null default true,
  is_active         boolean not null default true,
  last_verified_at  timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint products_weight_range check (weight_max_kg is null or weight_min_kg is null or weight_max_kg >= weight_min_kg),
  constraint products_ean_unique unique (ean)
);
-- contrôle des doublons : même marque, même nom, même gamme, même taille, même conditionnement
create unique index products_no_duplicate on public.products
  (brand_id, lower(name), coalesce(lower(range_name), ''), coalesce(size_label, ''), coalesce(units_per_pack, 0));
create index products_category on public.products (category_id) where is_active;

create table public.product_attributes (
  product_id  uuid not null references public.products (id) on delete cascade,
  key         text not null check (char_length(trim(key)) between 1 and 60),
  value       text not null check (char_length(value) <= 200),
  unit        text check (char_length(unit) <= 20),
  sort_order  smallint not null default 0,
  primary key (product_id, key)
);

create table public.product_offers (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.products (id) on delete cascade,
  retailer_id      uuid not null references public.retailers (id) on delete restrict,
  price_eur        numeric(10, 2) not null check (price_eur > 0),
  promo_price_eur  numeric(10, 2) check (promo_price_eur > 0),
  shipping_eur     numeric(10, 2) check (shipping_eur >= 0),
  availability     text not null default 'unknown'
                   check (availability in ('in_stock', 'limited', 'out_of_stock', 'unknown')),
  merchant_url     text check (merchant_url is null or merchant_url ~ '^https://'),
  is_demo          boolean not null default true,
  is_active        boolean not null default true,
  checked_at       timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint product_offers_promo_lower check (promo_price_eur is null or promo_price_eur < price_eur),
  constraint product_offers_unique unique (product_id, retailer_id)
);
create index product_offers_product on public.product_offers (product_id) where is_active;

-- Prix par unité = prix applicable / nombre d'unités ; coût livré affiché séparément.
create view public.offer_prices with (security_invoker = true) as
select o.id as offer_id, o.product_id, o.retailer_id, p.category_id, p.brand_id, p.size_label, p.units_per_pack,
       o.price_eur, o.promo_price_eur, o.shipping_eur, o.availability, o.checked_at, o.is_demo,
       coalesce(o.promo_price_eur, o.price_eur) as applicable_price_eur,
       round(coalesce(o.promo_price_eur, o.price_eur) / nullif(p.units_per_pack, 0), 4) as unit_price_eur,
       case when o.shipping_eur is not null
            then coalesce(o.promo_price_eur, o.price_eur) + o.shipping_eur end as delivered_price_eur,
       case when o.shipping_eur is not null
            then round((coalesce(o.promo_price_eur, o.price_eur) + o.shipping_eur) / nullif(p.units_per_pack, 0), 4) end
         as delivered_unit_price_eur
  from public.product_offers o
  join public.products p on p.id = o.product_id
 where o.is_active and p.is_active;

create table public.promotions (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid references public.products (id) on delete set null,
  retailer_id     uuid not null references public.retailers (id) on delete restrict,
  title           text not null check (char_length(trim(title)) between 1 and 160),
  category        text not null check (category in ('diapers', 'wipes', 'hygiene', 'strollers',
                                                    'equipment', 'clothing', 'toys')),
  original_price_eur numeric(10, 2) not null check (original_price_eur > 0),
  promo_price_eur    numeric(10, 2) not null check (promo_price_eur > 0),
  discount_pct    numeric(5, 2) generated always as
                  (round((original_price_eur - promo_price_eur) / original_price_eur * 100, 2)) stored,
  starts_on       date not null,
  ends_on         date not null,
  conditions      text check (char_length(conditions) <= 500),
  merchant_url    text check (merchant_url is null or merchant_url ~ '^https://'),
  image_url       text check (image_url is null or image_url ~ '^https://'),
  is_demo         boolean not null default true,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint promotions_lower_price check (promo_price_eur < original_price_eur),
  constraint promotions_period check (ends_on >= starts_on)
);
create index promotions_current on public.promotions (ends_on) where is_active;

create table public.favorites (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  product_id    uuid references public.products (id) on delete cascade,
  promotion_id  uuid references public.promotions (id) on delete cascade,
  created_at    timestamptz not null default now(),
  constraint favorites_one_target check (num_nonnulls(product_id, promotion_id) = 1)
);
create unique index favorites_product on public.favorites (user_id, product_id) where product_id is not null;
create unique index favorites_promotion on public.favorites (user_id, promotion_id) where promotion_id is not null;

do $$
declare t text;
begin
  foreach t in array array['brands', 'retailers', 'product_categories', 'products', 'product_offers', 'promotions'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;
