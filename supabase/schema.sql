-- ==========================================================================
-- Siaram Jewelry — online store database (Supabase / Postgres)
--
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: it only creates what is missing and replaces functions.
--
-- Day-to-day you manage the store from Table Editor:
--   products        set a price to make a piece purchasable (empty = "Price on request")
--   delivery_areas  which governorates accept orders, and the delivery fee
--   store_settings  your Whish number and name shown at checkout
--   orders          incoming orders; change status when paid / dispatched
--   gift_vouchers   issue vouchers with:
--                     select issue_gift_voucher('Recipient', 'Purchaser', 150, 'recipient@email.com', '+961 70 000 000');
--   store_settings  also holds the next order number (S017, S018, ...) and the next voucher number (GV0001, ...)
-- ==========================================================================

-- ---------------------------------------------------------------- catalogue
create table if not exists public.products (
  slug        text primary key,
  name        text not null,
  category    text not null,
  price       numeric(10,2) check (price >= 0),
  available   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Photo shown in the cart and wishlist, relative to the website (e.g. images/my-piece.jpeg).
-- Each product's page is product-<slug>.html.
alter table public.products add column if not exists image text;

insert into public.products (slug, name, category, image, price) values
  ('horseshoe-necklace', 'Fortune Necklace', 'Necklaces', 'images/products/horseshoe-necklace-1.jpg', 475),
  ('horseshoe-necklace-black-stone', 'Midnight Horseshoe Necklace', 'Necklaces', 'images/products/horseshoe-necklace-black-stone-1.jpg', 500),
  ('horseshoe-bracelet', 'Midnight Horseshoe Bracelet', 'Bracelets', 'images/products/horseshoe-bracelet-1.jpg', 350),
  ('horseshoe-ring', 'Fortune Ring', 'Rings', 'images/products/horseshoe-ring-1.jpg', 310),
  ('horseshoe-chain-earrings', 'Midnight Horseshoe Earring', 'Earrings', 'images/products/horseshoe-chain-earrings-1.jpg', 435),
  ('horse-eye-ring', 'Regard Ring', 'Rings', 'images/products/horse-eye-ring-1.jpg', 575),
  ('horse-eye-stud', 'Regard Stud Earrings', 'Earrings', 'images/products/horse-eye-stud-1.jpg', 410),
  ('horse-eye-bracelet', 'Regard Bracelet', 'Bracelets', 'images/products/horse-eye-bracelet-1.jpg', 450),
  ('horse-eye-necklace', 'Regard Necklace', 'Necklaces', 'images/products/horse-eye-necklace-1.jpg', 605),
  ('curved-marquise-necklace', 'Aria Necklace', 'Necklaces', 'images/products/curved-marquise-necklace-1.jpg', 555),
  ('curved-marquise-bracelet', 'Aria Bracelet', 'Bracelets', 'images/products/curved-marquise-bracelet-1.jpg', 410),
  ('curved-marquise-earrings', 'Aria Earrings', 'Earrings', 'images/products/curved-marquise-earrings-1.jpg', 510),
  ('eye-necklace', 'Nazar Necklace', 'Necklaces', 'images/products/eye-necklace-1.jpg', 555),
  ('fatima-pearl-earrings', 'Hamsa Pearl Asymmetric Earrings', 'Earrings', 'images/products/fatima-pearl-earrings-1.jpg', 390),
  ('fatima-necklace', 'Hamsa Necklace', 'Necklaces', 'images/products/fatima-necklace-1.jpg', 640),
  ('fatima-ring', 'Hamsa Ring', 'Rings', 'images/products/fatima-ring-1.jpg', 340),
  ('fatima-anklet', 'Hamsa Anklet', 'Anklets', 'images/products/fatima-anklet-1.jpg', 400),
  ('v-pendant-necklace', 'Vertex Necklace', 'Necklaces', 'images/products/v-pendant-necklace-1.jpg', 450),
  ('triangle-necklace', 'Tria Necklace', 'Necklaces', 'images/products/triangle-necklace-1.jpg', 450),
  ('v-bird-necklace', 'Envole Necklace', 'Necklaces', 'images/products/v-bird-necklace-1.jpg', 535),
  ('moon-star-handchain', 'Celeste Handchain', 'Bracelets', 'images/products/moon-star-handchain-1.jpg', 620),
  ('moon-star-pendant-earring', 'Celeste Drop Earrings', 'Earrings', 'images/products/moon-star-pendant-earring-1.jpg', 410),
  ('crescent-moon-earrings', 'Lune Pearl Earrings', 'Earrings', 'images/products/crescent-moon-earrings-1.jpg', 465),
  ('star-moon-necklace', 'Celestial Necklace', 'Necklaces', 'images/products/star-moon-necklace-1.jpg', 470),
  ('qamar-ring', 'Qamar Ring', 'Rings', 'images/products/qamar-ring-1.jpg', 430),
  ('crescent-moon-ring', 'Lune Ring', 'Rings', 'images/products/crescent-moon-ring-1.jpg', 340),
  ('sun-necklace', 'Sol Necklace', 'Necklaces', 'images/products/sun-necklace-1.jpg', 585),
  ('sun-ring', 'Sol Ring', 'Rings', 'images/products/sun-ring-1.jpg', 570),
  ('sun-stud-earrings', 'Sol Stud Earrings', 'Earrings', 'images/products/sun-stud-earrings-1.jpg', 530),
  ('seahorse-pearl-bracelet', 'Seahorse Bracelet', 'Bracelets', 'images/products/seahorse-pearl-bracelet-1.jpg', 355),
  ('wave-bracelet', 'Marée Bracelet', 'Bracelets', 'images/products/wave-bracelet-1.jpg', 385),
  ('arrow-necklace', 'Arrow Necklace', 'Necklaces', 'images/products/arrow-necklace-1.jpg', 475),
  ('arrow-bracelet', 'Arrow Bracelet', 'Bracelets', 'images/products/arrow-bracelet-1.jpg', 550),
  ('arrow-earrings', 'Arrow Drop Earrings', 'Earrings', 'images/products/arrow-earrings-1.jpg', 499),
  ('arrow-open-ring', 'Diverge Arrow Ring', 'Rings', 'images/products/arrow-open-ring-1.jpg', 595),
  ('arrow-ring', 'Sahm Ring', 'Rings', 'images/products/arrow-ring-1.jpg', 690)
on conflict (slug) do update set name = excluded.name, category = excluded.category, image = excluded.image;
-- Round prices for the two pieces that were $499.99 and $579.99 (owner, 4 November 2026).
update public.products set price = 499 where slug = 'crescent-moon-earrings' and price = 499.99;
update public.products set price = 579 where slug = 'sun-necklace' and price = 579.99;

-- New prices for the 35 designs in stock (owner, 27 November 2026: 60% markup on the in-stock batch cost).
-- Applied once: a later run of this file leaves any price changed since then as it is.
create schema if not exists private;
create table if not exists private.applied_updates (name text primary key, applied_at timestamptz not null default now());
do $$
begin
  insert into private.applied_updates (name) values ('prices-2026-11-27') on conflict (name) do nothing;
  if found then
    update public.products p set price = v.price
      from (values
    ('fatima-anklet', 430),
    ('seahorse-pearl-bracelet', 380),
    ('horseshoe-bracelet', 320),
    ('moon-star-handchain', 665),
    ('arrow-bracelet', 584),
    ('wave-bracelet', 410),
    ('curved-marquise-bracelet', 410),
    ('horse-eye-bracelet', 450),
    ('fatima-pearl-earrings', 415),
    ('horseshoe-chain-earrings', 435),
    ('moon-star-pendant-earring', 440),
    ('arrow-earrings', 499),
    ('crescent-moon-earrings', 465),
    ('horse-eye-stud', 410),
    ('sun-stud-earrings', 565),
    ('curved-marquise-earrings', 540),
    ('horseshoe-necklace', 445),
    ('eye-necklace', 595),
    ('star-moon-necklace', 500),
    ('arrow-necklace', 505),
    ('horseshoe-necklace-black-stone', 500),
    ('fatima-necklace', 640),
    ('v-bird-necklace', 535),
    ('v-pendant-necklace', 450),
    ('triangle-necklace', 450),
    ('horse-eye-necklace', 605),
    ('sun-necklace', 585),
    ('curved-marquise-necklace', 590),
    ('qamar-ring', 430),
    ('fatima-ring', 340),
    ('horseshoe-ring', 310),
    ('arrow-open-ring', 595),
    ('arrow-ring', 690),
    ('horse-eye-ring', 575),
    ('sun-ring', 610)
      ) as v(slug, price)
     where p.slug = v.slug;
  end if;
end $$;
-- Fortune Necklace $445 (owner, 27 November 2026, after the update above). Applied once, like the update above.
do $$
begin
  insert into private.applied_updates (name) values ('fortune-necklace-445') on conflict (name) do nothing;
  if found then
    update public.products set price = 445 where slug = 'horseshoe-necklace';
  end if;
end $$;
-- New prices for 15 designs (owner, 30 November 2026), including the Fortune Necklace at $475. Applied once.
do $$
begin
  insert into private.applied_updates (name) values ('prices-2026-11-30') on conflict (name) do nothing;
  if found then
    update public.products p set price = v.price
      from (values
    ('fatima-anklet', 400),
    ('seahorse-pearl-bracelet', 355),
    ('moon-star-handchain', 620),
    ('arrow-bracelet', 550),
    ('wave-bracelet', 385),
    ('fatima-pearl-earrings', 390),
    ('moon-star-pendant-earring', 410),
    ('sun-stud-earrings', 530),
    ('curved-marquise-earrings', 510),
    ('eye-necklace', 555),
    ('star-moon-necklace', 470),
    ('arrow-necklace', 475),
    ('horseshoe-necklace', 475),
    ('curved-marquise-necklace', 555),
    ('sun-ring', 570)
      ) as v(slug, price)
     where p.slug = v.slug;
  end if;
end $$;
-- The Midnight Horseshoe Bracelet at $350 (owner, 30 November 2026). Applied once.
do $$
begin
  insert into private.applied_updates (name) values ('midnight-bracelet-350') on conflict (name) do nothing;
  if found then
    update public.products set price = 350 where slug = 'horseshoe-bracelet';
  end if;
end $$;

-- The product code from the finance workbook (Products tab). Shown on orders so they match the spreadsheet.
-- Earring pairs have one code each since the workbook's 22 October 2026 renumbering.
alter table public.products add column if not exists sku text;
update public.products p set sku = v.sku
  from (values
    ('horseshoe-necklace', 'NK-01'), ('horseshoe-necklace-black-stone', 'NK-05'), ('horseshoe-bracelet', 'BR-02'),
    ('horseshoe-ring', 'RG-04'), ('horseshoe-chain-earrings', 'EA-02'), ('horse-eye-ring', 'RG-07'),
    ('horse-eye-stud', 'EA-06'), ('horse-eye-bracelet', 'BR-08'), ('horse-eye-necklace', 'NK-10'),
    ('curved-marquise-necklace', 'NK-12'), ('curved-marquise-bracelet', 'BR-07'), ('curved-marquise-earrings', 'EA-08'),
    ('eye-necklace', 'NK-02'), ('fatima-pearl-earrings', 'EA-01'), ('fatima-necklace', 'NK-06'),
    ('fatima-ring', 'RG-03'), ('fatima-anklet', 'AK-01'), ('v-pendant-necklace', 'NK-08'),
    ('triangle-necklace', 'NK-09'), ('v-bird-necklace', 'NK-07'), ('moon-star-handchain', 'BR-04'),
    ('moon-star-pendant-earring', 'EA-03'), ('crescent-moon-earrings', 'EA-05'), ('star-moon-necklace', 'NK-03'),
    ('qamar-ring', 'RG-02'), ('crescent-moon-ring', 'RG-01'), ('sun-necklace', 'NK-11'),
    ('sun-ring', 'RG-08'), ('sun-stud-earrings', 'EA-07'), ('seahorse-pearl-bracelet', 'BR-01'),
    ('wave-bracelet', 'BR-06'), ('arrow-necklace', 'NK-04'), ('arrow-bracelet', 'BR-05'),
    ('arrow-earrings', 'EA-04'), ('arrow-open-ring', 'RG-05'), ('arrow-ring', 'RG-06')
  ) as v(slug, sku)
 where p.slug = v.slug and p.sku is distinct from v.sku;

-- Sizes a piece can be ordered in (rings and bracelets; empty = no size to choose).
-- Every piece is made to order. Filled in by tools/build_products.py.
alter table public.products add column if not exists sizes text[];
-- product sizes start
update public.products p set sizes = v.sizes
  from (values
    ('horseshoe-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15–17 cm', '17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('horseshoe-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('horse-eye-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('horse-eye-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15 cm', '15.5 cm', '16–17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('curved-marquise-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15–17 cm', '17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('fatima-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('moon-star-handchain', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15 cm', '15.5 cm', '16–18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('qamar-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('crescent-moon-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('sun-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('seahorse-pearl-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15–16 cm', '16.5 cm', '17 cm', '17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('wave-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15–16.5 cm', '17 cm', '17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('arrow-bracelet', array['11 cm', '11.5 cm', '12 cm', '12.5 cm', '13 cm', '13.5 cm', '14 cm', '14.5 cm', '15 cm', '15.5 cm', '16–17 cm', '17.5 cm', '18 cm', '18.5 cm', '19 cm', '19.5 cm', '20 cm', '20.5 cm', '21 cm', '21.5 cm', '22 cm']),
    ('arrow-open-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70']),
    ('arrow-ring', array['EU 44', 'EU 45', 'EU 47', 'EU 48', 'EU 49', 'EU 50', 'EU 51', 'EU 52', 'EU 54', 'EU 55', 'EU 56', 'EU 58', 'EU 59', 'EU 61', 'EU 62', 'EU 63', 'EU 65', 'EU 66', 'EU 67', 'EU 69', 'EU 70'])
  ) as v(slug, sizes)
 where p.slug = v.slug;
-- product sizes end

-- Lebanon only. South Lebanon does not accept orders.
create table if not exists public.delivery_areas (
  governorate     text primary key,
  accepts_orders  boolean not null default true,
  delivery_fee    numeric(10,2) check (delivery_fee >= 0),  -- empty = confirmed after ordering
  sort            int not null default 0
);

insert into public.delivery_areas (governorate, accepts_orders, sort) values
  ('Beirut', true, 1), ('Mount Lebanon', true, 2), ('North', true, 3), ('Akkar', true, 4),
  ('Bekaa', true, 5), ('Baalbek-Hermel', true, 6), ('Nabatieh', false, 7), ('South', false, 8)
on conflict (governorate) do nothing;
-- No delivery to Nabatieh or the South (owner, 4 November 2026).
update public.delivery_areas set accepts_orders = false where governorate in ('Nabatieh', 'South');

create table if not exists public.store_settings (
  id                    int primary key default 1 check (id = 1),
  whish_number          text,
  whish_name            text,
  voucher_valid_months  int not null default 6
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- Order numbers carry on from the finance workbook's invoice numbers (last sale S016, in person); gift vouchers start at GV0001.
-- Taken inside the same transaction as the order or voucher, so a failed order never skips a number.
alter table public.store_settings add column if not exists next_order_number int not null default 16;
alter table public.store_settings add column if not exists next_voucher_number int not null default 1;
-- S016 went to an in-person sale on 29 October 2026, so website orders start at S017. Never moves the number back.
update public.store_settings set next_order_number = 17 where id = 1 and next_order_number < 17;

-- ---------------------------------------------------------------- customers
create table if not exists public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  first_name              text not null,
  last_name               text not null,
  phone                   text not null,
  date_of_birth           date,                       -- optional, for birthday offers
  age_confirmed           boolean not null default false,
  marketing_email         boolean not null default false,
  marketing_whatsapp      boolean not null default false,
  marketing_updated_at    timestamptz,
  created_at              timestamptz not null default now(),
  last_active_at          timestamptz not null default now(),
  inactivity_reminder_at  timestamptz,
  deletion_notice_at      timestamptz
);
-- Earlier versions of this file required a date of birth; the birthday is now optional.
alter table public.profiles alter column date_of_birth drop not null;
-- How the customer prefers to be contacted (also asked on every form): Call, Text message, WhatsApp or Email.
alter table public.profiles add column if not exists preferred_contact text check (preferred_contact in ('Call', 'Text message', 'WhatsApp', 'Email'));
alter table public.profiles add column if not exists age_confirmed boolean not null default false;
alter table public.profiles add column if not exists marketing_email boolean not null default false;
alter table public.profiles add column if not exists marketing_whatsapp boolean not null default false;
alter table public.profiles add column if not exists marketing_updated_at timestamptz;

-- A birthday, when given, must be at least 18 years ago.
create or replace function public.assert_adult(dob date) returns void
language plpgsql stable as $$
begin
  if dob is not null and dob > (current_date - interval '18 years')::date then
    raise exception 'You must be 18 or older to create an account.' using errcode = 'P0001';
  end if;
end $$;

-- A profile is created with every new login. Sign-up fails unless the person confirms
-- they are 18 or older (and any birthday they give agrees).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  dob  date;
begin
  begin
    dob := nullif(meta->>'date_of_birth', '')::date;
  exception when others then
    dob := null;
  end;
  if coalesce((meta->>'age_confirmed')::boolean, false) is not true then
    raise exception 'You must be 18 or older to create an account.' using errcode = 'P0001';
  end if;
  perform public.assert_adult(dob);
  insert into public.profiles (id, first_name, last_name, phone, date_of_birth, age_confirmed,
                               marketing_email, marketing_whatsapp, marketing_updated_at)
  values (new.id,
          coalesce(nullif(trim(meta->>'first_name'), ''), ''),
          coalesce(nullif(trim(meta->>'last_name'), ''), ''),
          coalesce(nullif(trim(meta->>'phone'), ''), ''),
          dob, true,
          coalesce((meta->>'marketing_email')::boolean, false),
          coalesce((meta->>'marketing_whatsapp')::boolean, false),
          now());
  return new;
end $$;

-- Customers may add or change their birthday later (still 18+), and every change to their
-- marketing choices is time-stamped as a record of consent.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_adult(new.date_of_birth);
  if new.marketing_email is distinct from old.marketing_email
     or new.marketing_whatsapp is distinct from old.marketing_whatsapp then
    new.marketing_updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.addresses (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label           text,
  recipient_name  text not null,
  phone           text not null,
  governorate     text not null references public.delivery_areas (governorate),
  city            text not null,
  street          text not null,
  building        text,
  floor           text,
  notes           text,
  is_default      boolean not null default false,
  created_at      timestamptz not null default now()
);
create unique index if not exists addresses_one_default on public.addresses (user_id) where is_default;

-- Only one default ("preferred") address per customer.
create or replace function public.addresses_single_default() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_default then
    update public.addresses set is_default = false
     where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end $$;

drop trigger if exists addresses_single_default on public.addresses;
create trigger addresses_single_default before insert or update of is_default on public.addresses
  for each row execute function public.addresses_single_default();

create table if not exists public.wishlist (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_slug  text not null references public.products (slug) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, product_slug)
);

-- ---------------------------------------------------------------- orders
create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique,
  user_id         uuid references auth.users (id) on delete set null,
  customer_name   text not null,
  email           text not null,
  phone           text not null,
  fulfilment      text not null default 'delivery' check (fulfilment in ('delivery', 'collection')),
  governorate     text,            -- empty for pick-up by appointment ('collection')
  city            text,
  street          text,
  building        text,
  floor           text,
  notes           text,
  subtotal        numeric(10,2) not null,
  delivery_fee    numeric(10,2),   -- paid to the courier in cash; not part of total
  voucher_code    text,
  voucher_amount  numeric(10,2) not null default 0,
  total           numeric(10,2) not null,
  payment_method  text not null default 'whish',
  status          text not null default 'awaiting_payment'
                  check (status in ('awaiting_payment','paid','preparing','dispatched','delivered','cancelled')),
  age_confirmed   boolean not null,
  created_at      timestamptz not null default now()
);

alter table public.orders add column if not exists fulfilment text not null default 'delivery';
-- When the customer ticked "I agree to the delivery and returns terms" at checkout.
alter table public.orders add column if not exists terms_accepted_at timestamptz;
-- Gift orders: delivered to someone else, with a message card and no prices in the parcel.
alter table public.orders add column if not exists is_gift boolean not null default false;
alter table public.orders add column if not exists gift_recipient_name text;
alter table public.orders add column if not exists gift_recipient_phone text;
alter table public.orders add column if not exists gift_message text;
-- How the customer pays: 'whish' (payment link), or 'cash' to the courier on delivery or at pick-up ('collection').
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('whish', 'cash', 'card', 'bank', 'voucher'));  -- card, bank, voucher: sales recorded by the owner
-- Website orders are cash only (Whish stays allowed for older orders). A new order starts as 'received':
-- submitted by the customer and waiting for us to confirm it.
alter table public.orders alter column payment_method set default 'cash';
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('received','awaiting_payment','paid','preparing','ready','dispatched','delivered','cancelled'));
-- One order per checkout submission: a repeated or double-clicked submission returns the first order.
alter table public.orders add column if not exists submission_id text unique;
alter table public.orders alter column governorate drop not null;
-- For the "on its way" email (see order_dispatched below): the courier's tracking number, and when it was sent.
alter table public.orders add column if not exists tracking_number text;
alter table public.orders add column if not exists preferred_contact text check (preferred_contact in ('Call', 'Text message', 'WhatsApp', 'Email'));
alter table public.orders add column if not exists courier_tracking_url text;  -- Wakilni's tracking page (see courier below)
alter table public.orders add column if not exists dispatched_email_at timestamptz;
alter table public.orders alter column city drop not null;
alter table public.orders alter column street drop not null;

create table if not exists public.order_items (
  order_id      uuid not null references public.orders (id) on delete cascade,
  product_slug  text not null,
  name          text not null,
  unit_price    numeric(10,2) not null,
  quantity      int not null check (quantity between 1 and 10),
  primary key (order_id, product_slug)
);
alter table public.order_items add column if not exists sku text;
-- The same piece can be ordered in more than one metal or size, so each combination is its own line.
alter table public.order_items add column if not exists metal text not null default 'yellow'
  check (metal in ('yellow', 'rose', 'white'));
alter table public.order_items add column if not exists size text not null default '';
-- A different stone or pearl chosen on the product page ('' when made as shown), e.g. 'black zircon' or
-- 'black zircon, blue freshwater pearls'. Such a piece is always made to order.
alter table public.order_items add column if not exists stone text not null default '';
-- True when the piece was not in stock when ordered: made to order (usually 7-10 days, up to 2-3 weeks in busy seasons; paid by Whish, final sale).
alter table public.order_items add column if not exists made_to_order boolean not null default false;
-- One line per piece, metal, size and stone, split in two when only some are in stock (e.g. 1 in stock + 1 made to order).
alter table public.order_items drop constraint if exists order_items_pkey;
alter table public.order_items add constraint order_items_pkey primary key (order_id, product_slug, metal, size, stone, made_to_order);

-- ---------------------------------------------------------------- stock
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Pieces ready to ship, per piece, metal and size ('' for pieces without sizes). Edit quantities in the
-- Table Editor. Anything not listed here (or at 0) is made to order. Website orders take pieces off
-- automatically, and cancelling an order puts them back.
create table if not exists public.stock (
  product_slug text not null references public.products (slug) on update cascade on delete cascade,
  metal        text not null default 'yellow' check (metal in ('yellow', 'rose', 'white')),
  size         text not null default '',
  quantity     int  not null default 0 check (quantity >= 0),
  updated_at   timestamptz not null default now(),
  primary key (product_slug, metal, size)
);
alter table public.stock enable row level security;

-- Stock on 2 November 2026 (finance workbook, Production Batches): all 18k yellow gold; rings in the
-- sizes made, bracelets in their standard length. Only added once, so later edits are kept.
insert into public.stock (product_slug, metal, size, quantity) values
  ('fatima-anklet', 'yellow', '', 1),
  ('seahorse-pearl-bracelet', 'yellow', '15–16 cm', 1),
  ('moon-star-handchain', 'yellow', '16–18 cm', 1),
  ('arrow-bracelet', 'yellow', '16–17 cm', 1),
  ('wave-bracelet', 'yellow', '15–16.5 cm', 1),
  ('curved-marquise-bracelet', 'yellow', '15–17 cm', 1),
  ('horse-eye-bracelet', 'yellow', '16–17.5 cm', 1),
  ('fatima-pearl-earrings', 'yellow', '', 1),
  ('horseshoe-chain-earrings', 'yellow', '', 1),
  ('moon-star-pendant-earring', 'yellow', '', 1),
  ('arrow-earrings', 'yellow', '', 1),
  ('crescent-moon-earrings', 'yellow', '', 1),
  ('horse-eye-stud', 'yellow', '', 1),
  ('sun-stud-earrings', 'yellow', '', 1),
  ('curved-marquise-earrings', 'yellow', '', 1),
  ('horseshoe-necklace', 'yellow', '', 1),
  ('eye-necklace', 'yellow', '', 1),
  ('star-moon-necklace', 'yellow', '', 1),
  ('arrow-necklace', 'yellow', '', 1),
  ('horseshoe-necklace-black-stone', 'yellow', '', 1),
  ('fatima-necklace', 'yellow', '', 1),
  ('v-bird-necklace', 'yellow', '', 1),
  ('horse-eye-necklace', 'yellow', '', 1),
  ('sun-necklace', 'yellow', '', 1),
  ('curved-marquise-necklace', 'yellow', '', 1),
  ('qamar-ring', 'yellow', 'EU 55', 1),
  ('fatima-ring', 'yellow', 'EU 54', 1),
  ('horseshoe-ring', 'yellow', 'EU 54', 1),
  ('arrow-open-ring', 'yellow', 'EU 55', 1),
  ('arrow-ring', 'yellow', 'EU 55', 1),
  ('horse-eye-ring', 'yellow', 'EU 54', 1),
  ('sun-ring', 'yellow', 'EU 54', 1)
on conflict (product_slug, metal, size) do nothing;

-- Stock missing from the 2 November list (added once): the V Pendant and the Crescent Moon Ring were in stock;
-- the Midnight Horse Shoe Bracelet (sold as S016) and the Triangle Necklace are listed at 0 so every piece shows.
insert into public.stock (product_slug, metal, size, quantity) values
  ('v-pendant-necklace', 'yellow', '', 1),
  ('crescent-moon-ring', 'yellow', 'EU 54', 1),
  ('horseshoe-bracelet', 'yellow', '15–17 cm', 0),
  ('triangle-necklace', 'yellow', '', 0)
on conflict (product_slug, metal, size) do nothing;

-- For reading the table: each row's piece name and SKU, and the chain length of pieces that have no size to
-- choose (necklaces, earrings, the anklet). Information only; the website uses product_slug, metal and size.
alter table public.stock add column if not exists piece text;
alter table public.stock add column if not exists length text;
update public.stock s set piece = p.name || coalesce(' (' || p.sku || ')', '')
  from public.products p where p.slug = s.product_slug and s.piece is distinct from p.name || coalesce(' (' || p.sku || ')', '');
update public.stock s set length = v.length
  from (values
  ('arrow-earrings', 'Drop chain: 4 cm'),
  ('arrow-necklace', '41 cm chain + 5.5 cm drop chain'),
  ('curved-marquise-earrings', 'Drop chain: 2 cm'),
  ('curved-marquise-necklace', '50–52 cm chain (adjustable)'),
  ('eye-necklace', '40–52.5 cm chain (adjustable)'),
  ('fatima-anklet', 'Chain: 21–22 cm (adjustable)'),
  ('fatima-necklace', '38–40 cm chain (adjustable) + 5.5 cm drop chain (blue pearls to white pearl)'),
  ('fatima-pearl-earrings', 'Drop chain: 3 cm'),
  ('horse-eye-necklace', '37–40 cm chain (adjustable)'),
  ('horse-eye-stud', 'Stud earrings'),
  ('horseshoe-necklace', '40 cm chain + 6 cm drop chain'),
  ('horseshoe-necklace-black-stone', '39.5–41.5 cm chain (adjustable) + 5 cm drop chain'),
  ('moon-star-handchain', 'Moon to star: 2.5 cm; Finger chain: 7 cm'),
  ('moon-star-pendant-earring', 'Star chain: 2.5 cm; Moon chain: 3.5 cm'),
  ('star-moon-necklace', '43 cm chain + 3 cm drop chain'),
  ('sun-necklace', '35–38 cm chain (adjustable)'),
  ('sun-stud-earrings', 'Stud earrings'),
  ('triangle-necklace', '50–52 cm chain (adjustable)'),
  ('v-bird-necklace', '39–41.5 cm chain (adjustable)'),
  ('v-pendant-necklace', '50–52 cm chain (adjustable)')
  ) as v(slug, length)
 where s.product_slug = v.slug and s.length is distinct from v.length;

-- What the website may show: which piece, metal and size combinations are ready to ship, and how many, so the
-- cart and checkout can say "made to order" before an order asks for more than there is in stock.
drop function if exists public.available_stock();
create function public.available_stock() returns table (product_slug text, metal text, size text, quantity int)
language sql stable security definer set search_path = public as $$
  select s.product_slug, s.metal, s.size, s.quantity from public.stock s where s.quantity > 0;
$$;

-- Cancelling an order puts its in-stock pieces back.
create or replace function private.order_cancelled() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.stock (product_slug, metal, size, quantity)
  select i.product_slug, i.metal, i.size, i.quantity from public.order_items i
   where i.order_id = new.id and not i.made_to_order
     and exists (select 1 from public.products p where p.slug = i.product_slug)  -- a custom piece has no stock
  on conflict (product_slug, metal, size)
    do update set quantity = stock.quantity + excluded.quantity, updated_at = now();
  return new;
end;
$$;

drop trigger if exists order_cancelled on public.orders;
create trigger order_cancelled after update of status on public.orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function private.order_cancelled();

-- ---------------------------------------------------------------- gift vouchers
create table if not exists public.gift_vouchers (
  code            text primary key,
  recipient_name  text not null,
  purchaser_name  text not null,
  amount          numeric(10,2) not null check (amount > 0),
  balance         numeric(10,2) not null check (balance >= 0),
  issued_at       timestamptz not null default now(),
  expires_at      timestamptz not null,
  status          text not null default 'active' check (status in ('active','void')),
  notes           text
);
-- Only the named recipient may redeem a voucher: checkout asks for their email or phone number.
alter table public.gift_vouchers add column if not exists recipient_email text;
alter table public.gift_vouchers add column if not exists recipient_phone text;

create table if not exists public.voucher_redemptions (
  id            uuid primary key default gen_random_uuid(),
  voucher_code  text not null references public.gift_vouchers (code),
  order_id      uuid not null references public.orders (id) on delete cascade,
  amount        numeric(10,2) not null,
  created_at    timestamptz not null default now()
);

-- Run from the SQL Editor, with the recipient's email and/or phone number from the purchaser:
--   select issue_gift_voucher('Recipient Name', 'Purchaser Name', 150, 'recipient@email.com', '+961 70 000 000');
-- Codes look like GV0001-K7QM4X: the GV number for the finance workbook, plus a random part so that
-- nobody can spend a voucher by guessing the next number.
drop function if exists public.issue_gift_voucher(text, text, numeric);
create or replace function public.issue_gift_voucher(p_recipient text, p_purchaser text, p_amount numeric,
                                                     p_recipient_email text default null,
                                                     p_recipient_phone text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  -- No I or O, which are easily mistaken for 1 and 0.
  c_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_number int;
  v_months int;
  v_random bytea;
  v_code   text;
begin
  if p_amount is null or p_amount < 100 then
    raise exception 'Gift vouchers start at $100.';
  end if;
  if coalesce(trim(p_recipient_email), '') = '' and coalesce(trim(p_recipient_phone), '') = '' then
    raise exception 'Add the recipient''s email or phone number, so that only they can use the voucher.';
  end if;
  update public.store_settings set next_voucher_number = next_voucher_number + 1 where id = 1
  returning next_voucher_number - 1, voucher_valid_months into v_number, v_months;
  v_random := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code := 'GV' || lpad(v_number::text, greatest(4, length(v_number::text)), '0') || '-';
  for i in 0..5 loop
    v_code := v_code || substr(c_letters, get_byte(v_random, i) % 32 + 1, 1);
  end loop;
  insert into public.gift_vouchers (code, recipient_name, purchaser_name, amount, balance, expires_at,
                                    recipient_email, recipient_phone)
  values (v_code, p_recipient, p_purchaser, p_amount, p_amount,
          now() + make_interval(months => coalesce(v_months, 6)),
          nullif(lower(trim(p_recipient_email)), ''), nullif(trim(p_recipient_phone), ''));
  return v_code;
end $$;

-- Returns the usable voucher, or raises a customer-facing error.
create or replace function public.usable_voucher(p_code text, p_lock boolean default false)
returns public.gift_vouchers language plpgsql security definer set search_path = public as $$
declare
  v      public.gift_vouchers;
  -- Customers may type the code in lower case, or with spaces or without the dash.
  v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  if p_lock then
    select * into v from public.gift_vouchers where replace(code, '-', '') = v_code for update;
  else
    select * into v from public.gift_vouchers where replace(code, '-', '') = v_code;
  end if;
  if not found or v.status <> 'active' then
    raise exception 'This gift voucher code is not valid.' using errcode = 'P0001';
  end if;
  if v.expires_at <= now() then
    raise exception 'This gift voucher expired on %.', to_char(v.expires_at, 'DD Mon YYYY') using errcode = 'P0001';
  end if;
  if v.balance <= 0 then
    raise exception 'This gift voucher has already been fully used.' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- True when the email or phone given at checkout is the recipient's. Phone numbers are compared on
-- their last 8 digits, so "+961 70 123 456" and "70123456" match.
create or replace function public.is_voucher_recipient(v public.gift_vouchers, p_email text, p_phone text)
returns boolean language sql immutable set search_path = public as $$
  select (v.recipient_email is null and v.recipient_phone is null)
      or lower(trim(coalesce(p_email, ''))) = v.recipient_email
      or (length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 7
          and right(regexp_replace(p_phone, '\D', '', 'g'), 8) = right(regexp_replace(coalesce(v.recipient_phone, ''), '\D', '', 'g'), 8));
$$;

create or replace function public.voucher_for_recipient(p_code text, p_email text, p_phone text, p_lock boolean default false)
returns public.gift_vouchers language plpgsql security definer set search_path = public as $$
declare
  v public.gift_vouchers := public.usable_voucher(p_code, p_lock);
begin
  if not public.is_voucher_recipient(v, p_email, p_phone) then
    raise exception 'This gift voucher can only be used by its recipient. Please enter the email or phone number it was sent to in your details above.'
      using errcode = 'P0001';
  end if;
  return v;
end $$;

drop function if exists public.check_voucher(text);
create or replace function public.check_voucher(p_code text, p_email text default null, p_phone text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.gift_vouchers := public.voucher_for_recipient(p_code, p_email, p_phone);
begin
  return jsonb_build_object('code', v.code, 'balance', v.balance, 'expires_at', v.expires_at,
                            'recipient_name', v.recipient_name);
end $$;

-- ---------------------------------------------------------------- place an order
-- Called only by the website's server (Netlify function) with the service key.
-- Prices, delivery rules and vouchers are all checked here, never trusted from the browser.
-- A discount the owner gave on a recorded sale, as a percentage of the full price (10 = 10% off), and what it came to.
alter table public.orders add column if not exists discount_percent numeric(5,2) not null default 0
  check (discount_percent >= 0 and discount_percent <= 100);
alter table public.orders add column if not exists discount_amount numeric(10,2) not null default 0;

-- Delivery outside Lebanon ('international', from 5 December 2026): the country and postcode. Shipping is quoted
-- on WhatsApp and paid with the jewellery by Whish payment link; customs and import duties are paid by the customer.
alter table public.orders drop constraint if exists orders_fulfilment_check;
alter table public.orders add constraint orders_fulfilment_check check (fulfilment in ('delivery', 'collection', 'international'));
alter table public.orders add column if not exists country text;
alter table public.orders add column if not exists postal_code text;

-- Pick-up orders: the date and time the customer chose (business days, 10 am to 12 pm and 2 pm to 4 pm, Lebanon time; confirmed on WhatsApp).
alter table public.orders add column if not exists pickup_date date;
alter table public.orders add column if not exists pickup_time text;

-- What the website and the order emails get back about an order.
-- What the courier collects in cash for the jewellery on an order you sent yourself (a recorded sale or a custom order),
-- not counting the delivery fee; empty for website orders, where the payment method decides it.
alter table public.orders add column if not exists courier_collect numeric(10,2) check (courier_collect >= 0);

create or replace function public.order_summary(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
      'reference', o.reference, 'customer_name', o.customer_name, 'email', o.email, 'phone', o.phone,
      'fulfilment', o.fulfilment, 'payment_method', o.payment_method, 'status', o.status,
      'governorate', o.governorate, 'country', o.country, 'postal_code', o.postal_code,
      'city', o.city, 'street', o.street, 'building', o.building,
      'floor', o.floor, 'notes', o.notes, 'subtotal', o.subtotal, 'delivery_fee', o.delivery_fee,
      'voucher_code', o.voucher_code, 'voucher_amount', o.voucher_amount, 'total', o.total,
      'discount_percent', o.discount_percent, 'discount_amount', o.discount_amount,
      'tracking_number', o.tracking_number, 'preferred_contact', o.preferred_contact, 'courier_tracking_url', o.courier_tracking_url, 'is_gift', o.is_gift, 'gift_recipient_name', o.gift_recipient_name,
      'gift_recipient_phone', o.gift_recipient_phone, 'gift_message', o.gift_message,
      'pickup_date', o.pickup_date, 'pickup_time', o.pickup_time, 'courier_collect', o.courier_collect,
      'items', (select jsonb_agg(jsonb_build_object('sku', i.sku, 'name', i.name, 'unit_price', i.unit_price,
                                                    'quantity', i.quantity, 'metal', i.metal, 'size', i.size,
                                                    'stone', i.stone, 'made_to_order', i.made_to_order)
                                                    order by i.name)
                  from public.order_items i where i.order_id = o.id))
      from public.orders o cross join public.store_settings s
     where o.id = p_order_id and s.id = 1;
$$;
revoke all on function public.order_summary(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 10% off a first order (welcome codes)
-- Each new mailing-list subscriber gets their own code in the welcome email: 10% off the jewellery in their first
-- website order (delivery stays full price). A code works once, for 30 days from the later of the day it was given
-- and the launch day (store_settings.launch_date; until that is set, codes do not expire), and only for someone who
-- has not bought from Siaram before: the name, phone and email at checkout are each checked against past orders (website
-- and recorded sales) and the Customers tab of the finance workbook (past_customers, refreshed by workbook-sync).
-- Any one of them matching is enough to refuse the code.
alter table public.store_settings add column if not exists launch_date date;
alter table public.orders add column if not exists welcome_code text;

create table if not exists public.welcome_codes (
  code       text primary key,
  email      text not null unique,
  issued_at  timestamptz not null default now(),
  order_id   uuid references public.orders (id) on delete set null,
  used_at    timestamptz
);
alter table public.welcome_codes enable row level security;

create table if not exists public.past_customers (
  phone_key  text,
  email      text
);
alter table public.past_customers add column if not exists name_key text;
create index if not exists past_customers_name_idx on public.past_customers (name_key);
create index if not exists past_customers_phone_idx on public.past_customers (phone_key);
create index if not exists past_customers_email_idx on public.past_customers (email);
alter table public.past_customers enable row level security;

-- Phone numbers are compared on their digits without 00, +961 or a leading 0, so '+961 3 123 456', '03 123456'
-- and '3123456' are the same number. Fewer than 6 digits is not a phone number.
create or replace function public.phone_key(p text) returns text
language sql immutable as $$
  select case when length(k) >= 6 then k end
    from (select regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^(00)?961', ''), '^0+', '') as k) x;
$$;

-- Names are compared without capitals, accents, punctuation or extra spaces: 'Maya  Aoun' = 'maya aoun' = 'Maya Aoun.'.
-- A full name must match ('Maya' alone is not 'Maya Aoun').
create or replace function public.name_key(p text) returns text
language sql immutable as $$
  select nullif(trim(regexp_replace(regexp_replace(lower(translate(coalesce(p, ''),
           'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñÝýÿ', 'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyy')),
           '[^[:alpha:][:space:]]', '', 'g'), '\s+', ' ', 'g')), '');
$$;

-- Has this name, email or phone bought from Siaram before? (Cancelled orders do not count; p_except is the order being placed.)
create or replace function public.is_past_customer(p_email text, p_phone text, p_except uuid default null, p_name text default null)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders o
                  where o.status <> 'cancelled' and o.id is distinct from p_except
                    and (lower(o.email) = nullif(lower(trim(coalesce(p_email, ''))), '')
                         or public.phone_key(o.phone) = public.phone_key(p_phone)
                         or public.name_key(o.customer_name) = public.name_key(p_name)))
      or exists (select 1 from public.past_customers c
                  where c.email = nullif(lower(trim(coalesce(p_email, ''))), '')
                     or c.phone_key = public.phone_key(p_phone)
                     or c.name_key = public.name_key(p_name));
$$;
revoke all on function public.is_past_customer(text, text, uuid, text) from public, anon, authenticated;

-- The code for a new subscriber (the same one if they sign up again; none once it is used, or for a past customer).
create or replace function public.issue_welcome_code(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row   public.welcome_codes;
  v_code  text;
begin
  select * into v_row from public.welcome_codes where email = v_email;
  if found then
    return case when v_row.used_at is null then v_row.code end;
  end if;
  if v_email = '' or public.is_past_customer(v_email, null) then
    return null;
  end if;
  loop
    v_code := 'WELCOME10-' || (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                                 from generate_series(1, 6));
    begin
      insert into public.welcome_codes (code, email) values (v_code, v_email);
      return v_code;
    exception when unique_violation then
      select * into v_row from public.welcome_codes where email = v_email;
      if found then
        return case when v_row.used_at is null then v_row.code end;
      end if;
    end;
  end loop;
end $$;
revoke all on function public.issue_welcome_code(text) from public, anon, authenticated;

-- The welcome code if it can be used for this name, email and phone; otherwise a message for the customer.
create or replace function public.usable_welcome_code(p_code text, p_email text, p_phone text,
                                                      p_lock boolean default false, p_except uuid default null,
                                                      p_name text default null)
returns public.welcome_codes
language plpgsql security definer set search_path = public as $$
declare
  v_code   public.welcome_codes;
  v_launch date;
  v_until  date;
begin
  if p_lock then
    select * into v_code from public.welcome_codes where code = upper(trim(coalesce(p_code, ''))) for update;
  else
    select * into v_code from public.welcome_codes where code = upper(trim(coalesce(p_code, '')));
  end if;
  if not found then
    raise exception 'We could not find this code. Please check it and try again.' using errcode = 'P0001';
  end if;
  if v_code.used_at is not null then
    raise exception 'This code has already been used.' using errcode = 'P0001';
  end if;
  select launch_date into v_launch from public.store_settings where id = 1;
  if v_launch is not null then
    v_until := greatest((v_code.issued_at at time zone 'Asia/Beirut')::date, v_launch) + 30;
    if (now() at time zone 'Asia/Beirut')::date > v_until then
      raise exception 'This code was valid until %.', to_char(v_until, 'FMDD FMMonth YYYY') using errcode = 'P0001';
    end if;
  end if;
  if public.is_past_customer(p_email, p_phone, p_except, p_name) then
    raise exception 'This code is for a first order with Siaram, and it looks like you have ordered from us before, so it cannot be used here. Thank you for coming back to us!'
      using errcode = 'P0001';
  end if;
  return v_code;
end $$;
revoke all on function public.usable_welcome_code(text, text, text, boolean, uuid, text) from public, anon, authenticated;

-- For the checkout's Apply button (service role only, through the check-voucher function).
create or replace function public.check_welcome_code(p_code text, p_email text, p_phone text, p_name text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code public.welcome_codes := public.usable_welcome_code(p_code, p_email, p_phone, false, null, p_name);
begin
  return jsonb_build_object('code', v_code.code, 'percent', 10);
end $$;
revoke all on function public.check_welcome_code(text, text, text, text) from public, anon, authenticated;

-- The names, phones and emails on the Customers tab of the finance workbook (workbook-sync, every 10 minutes).
-- An empty list is ignored, so a failed read of the sheet never opens the offer to everyone.
create or replace function public.set_past_customers(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then
    return (select count(*) from public.past_customers);
  end if;
  delete from public.past_customers where true;
  insert into public.past_customers (phone_key, email, name_key)
  select public.phone_key(x->>'phone'), nullif(lower(trim(coalesce(x->>'email', ''))), ''), public.name_key(x->>'name')
    from jsonb_array_elements(p) x
   where public.phone_key(x->>'phone') is not null or nullif(trim(coalesce(x->>'email', '')), '') is not null
      or public.name_key(x->>'name') is not null;
  return (select count(*) from public.past_customers);
end $$;
revoke all on function public.set_past_customers(jsonb) from public, anon, authenticated;

create or replace function public.place_order(p jsonb, p_user_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_area      public.delivery_areas;
  v_voucher   public.gift_vouchers;
  v_item      jsonb;
  v_product   public.products;
  v_qty       int;
  v_metal     text;
  v_size      text;
  v_stone     text;
  v_subtotal  numeric(10,2) := 0;
  v_discount  numeric(10,2) := 0;
  v_total     numeric(10,2);
  v_ref       text;
  v_order_id  uuid;
  v_field     text;
  v_collect   boolean := coalesce(p->>'fulfilment', 'delivery') = 'collection';
  v_intl      boolean := coalesce(p->>'fulfilment', 'delivery') = 'international';
  v_have      int;
  v_ready     int;
  v_existing  uuid;
  v_today     date := (now() at time zone 'Asia/Beirut')::date;
  v_pickup    date;
  v_welcome   public.welcome_codes;
  v_off       numeric(10,2) := 0;
begin
  -- A repeated submission (double click, retry after a dropped connection) returns the order already placed.
  if coalesce(p->>'submission_id', '') <> '' then
    perform pg_advisory_xact_lock(hashtext('order:' || (p->>'submission_id')));
    select id into v_existing from public.orders where submission_id = p->>'submission_id';
    if found then
      return public.order_summary(v_existing) || jsonb_build_object('duplicate', true);
    end if;
  end if;

  if coalesce((p->>'age_confirmed')::boolean, false) is not true then
    raise exception 'You must confirm you are 18 or older to order.' using errcode = 'P0001';
  end if;

  if coalesce((p->>'terms_accepted')::boolean, false) is not true then
    raise exception 'Please agree to the delivery and returns terms to place your order.' using errcode = 'P0001';
  end if;

  -- Delivery by courier in Lebanon, free pick-up by appointment ('collection'), or delivery outside Lebanon ('international').
  if coalesce(p->>'fulfilment', 'delivery') not in ('delivery', 'collection', 'international') then
    raise exception 'Please choose delivery or pick-up.' using errcode = 'P0001';
  end if;
  -- In-stock pieces: cash (on delivery or at pick-up), or a Whish payment link before dispatch or pick-up ('whish').
  if coalesce(p->>'payment_method', 'cash') not in ('cash', 'whish') then
    raise exception 'Please choose cash or a Whish payment link.' using errcode = 'P0001';
  end if;
  foreach v_field in array (case when v_collect then array['customer_name','email','phone']
                                 when v_intl then array['customer_name','email','phone','country','city','street']
                                 else array['customer_name','email','phone','governorate','city','street'] end) loop
    if coalesce(trim(p->>v_field), '') = '' then
      raise exception 'Please fill in your %.', replace(v_field, '_', ' ') using errcode = 'P0001';
    end if;
  end loop;
  if (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;

  -- Pick-up: a business day (Monday to Friday) from tomorrow and within 90 days, at 10, 11 or 12 am or 2, 3 or 4 pm.
  if v_collect then
    begin
      v_pickup := (p->>'pickup_date')::date;
    exception when others then
      v_pickup := null;
    end;
    if v_pickup is null then
      raise exception 'Please choose a pick-up date.' using errcode = 'P0001';
    end if;
    if v_pickup <= v_today or v_pickup > v_today + 90 or extract(isodow from v_pickup) > 5 then
      raise exception 'Please choose a pick-up date from Monday to Friday, from tomorrow onwards.' using errcode = 'P0001';
    end if;
    if coalesce(p->>'pickup_time', '') not in ('10:00','11:00','12:00','14:00','15:00','16:00') then
      raise exception 'Please choose a pick-up time.' using errcode = 'P0001';
    end if;
  end if;

  if v_intl and lower(trim(p->>'country')) = 'lebanon' then
    raise exception 'For an address in Lebanon, please choose delivery by courier.' using errcode = 'P0001';
  end if;

  -- Collection by appointment is free and needs no address; delivery abroad is quoted, so it needs no area.
  if not v_collect and not v_intl then
    select * into v_area from public.delivery_areas where governorate = p->>'governorate';
    if not found then
      raise exception 'We only deliver within Lebanon. Please choose your governorate.' using errcode = 'P0001';
    end if;
    if not v_area.accepts_orders then
      raise exception 'Sorry, we do not currently deliver to %.', v_area.governorate using errcode = 'P0001';
    end if;
  end if;

  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Your cart is empty.' using errcode = 'P0001';
  end if;
  if coalesce((p->>'is_gift')::boolean, false) and coalesce(trim(p->>'gift_recipient_name'), '') = '' then
    raise exception 'Please enter the name of the person receiving the gift.' using errcode = 'P0001';
  end if;

  update public.store_settings set next_order_number = next_order_number + 1 where id = 1
  returning 'S' || lpad((next_order_number - 1)::text, 3, '0') into v_ref;
  insert into public.orders (reference, user_id, customer_name, email, phone, fulfilment, governorate, city, street,
                             building, floor, notes, subtotal, delivery_fee, total, age_confirmed,
                             payment_method, status, terms_accepted_at, submission_id,
                             is_gift, gift_recipient_name, gift_recipient_phone, gift_message, preferred_contact,
                             pickup_date, pickup_time, country, postal_code)
  values (v_ref, p_user_id, trim(p->>'customer_name'), lower(trim(p->>'email')), trim(p->>'phone'),
          case when v_collect then 'collection' when v_intl then 'international' else 'delivery' end,
          v_area.governorate, nullif(trim(p->>'city'), ''), nullif(trim(p->>'street'), ''),
          nullif(trim(p->>'building'), ''), nullif(trim(p->>'floor'), ''), nullif(trim(p->>'notes'), ''),
          0, case when v_collect then 0 when v_intl then null else v_area.delivery_fee end, 0, true,  -- pick-up is free; abroad is quoted
          -- Cash orders are paid on delivery or at pick-up. Orders abroad are always paid by Whish payment link.
          case when p->>'payment_method' = 'whish' or v_intl then 'whish' else 'cash' end, 'received', now(), nullif(p->>'submission_id', ''),
          coalesce((p->>'is_gift')::boolean, false),
          case when coalesce((p->>'is_gift')::boolean, false) then nullif(left(trim(p->>'gift_recipient_name'), 200), '') end,
          case when coalesce((p->>'is_gift')::boolean, false) then nullif(left(trim(p->>'gift_recipient_phone'), 40), '') end,
          case when coalesce((p->>'is_gift')::boolean, false) then nullif(left(trim(p->>'gift_message'), 300), '') end,
          case when p->>'preferred_contact' in ('Call', 'Text message', 'WhatsApp', 'Email') then p->>'preferred_contact' end,
          case when v_collect then v_pickup end, case when v_collect then p->>'pickup_time' end,
          case when v_intl then left(trim(p->>'country'), 80) end, case when v_intl then nullif(left(trim(p->>'postal_code'), 20), '') end)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_product := null;
    select * into v_product from public.products where slug = v_item->>'slug';
    if not found or not v_product.available or v_product.price is null then
      raise exception 'Sorry, "%" is not available to order online right now.',
        coalesce(v_product.name, v_item->>'slug') using errcode = 'P0001';
    end if;
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    if v_qty < 1 or v_qty > 10 then
      raise exception 'Please choose a quantity between 1 and 10.' using errcode = 'P0001';
    end if;
    v_metal := coalesce(nullif(v_item->>'metal', ''), 'yellow');
    if v_metal not in ('yellow', 'rose', 'white') then
      raise exception 'Please choose yellow, rose or white gold.' using errcode = 'P0001';
    end if;
    v_size := coalesce(trim(v_item->>'size'), '');
    if v_product.sizes is null then
      v_size := '';
    elsif not (v_size = any(v_product.sizes)) then
      raise exception 'Please choose a size for the %.', v_product.name using errcode = 'P0001';
    end if;
    -- A different stone or pearl: at most one stone and one pearl, from those offered on the product pages
    -- (ZIRCONS, GEMSTONES and PEARLS in tools/build_products.py), e.g. 'emerald, pink freshwater pearls'.
    v_stone := lower(coalesce(trim(v_item->>'stone'), ''));
    if v_stone <> '' and (
         coalesce(array_length(string_to_array(v_stone, ', '), 1), 0) > 2
         or exists (select 1 from unnest(string_to_array(v_stone, ', ')) x
                     where x <> all (array['white zircon', 'black zircon', 'red zircon', 'blue zircon', 'emerald', 'ruby',
                                           'sapphire', 'amethyst', 'aquamarine', 'topaz', 'garnet', 'peridot', 'turquoise',
                                           'white freshwater pearls', 'cream freshwater pearls', 'pink freshwater pearls',
                                           'blue freshwater pearls']))) then
      raise exception 'Please choose the stone or pearl for the % again.', v_product.name using errcode = 'P0001';
    end if;
    -- The pieces in stock are taken off now (row-locked, so two orders cannot take the same piece) and the rest
    -- are made to order, as two lines (e.g. 1 in stock + 1 made to order; the customer agreed to wait for both
    -- in the cart). A different stone or pearl is always made to order.
    v_ready := 0;
    if v_stone = '' then
      select quantity into v_have from public.stock
       where product_slug = v_product.slug and metal = v_metal and size = v_size for update;
      v_ready := least(greatest(coalesce(v_have, 0), 0), v_qty);
      if v_ready > 0 then
        update public.stock set quantity = quantity - v_ready, updated_at = now()
         where product_slug = v_product.slug and metal = v_metal and size = v_size;
      end if;
    end if;
    if v_ready > 0 then
      insert into public.order_items (order_id, product_slug, sku, name, unit_price, quantity, metal, size, stone, made_to_order)
      values (v_order_id, v_product.slug, v_product.sku, v_product.name, v_product.price, v_ready, v_metal, v_size, v_stone, false)
      on conflict (order_id, product_slug, metal, size, stone, made_to_order)
        do update set quantity = least(order_items.quantity + excluded.quantity, 10);
    end if;
    if v_qty > v_ready then
      insert into public.order_items (order_id, product_slug, sku, name, unit_price, quantity, metal, size, stone, made_to_order)
      values (v_order_id, v_product.slug, v_product.sku, v_product.name, v_product.price, v_qty - v_ready, v_metal, v_size, v_stone, true)
      on conflict (order_id, product_slug, metal, size, stone, made_to_order)
        do update set quantity = least(order_items.quantity + excluded.quantity, 10);
    end if;
    v_subtotal := v_subtotal + v_product.price * v_qty;
  end loop;

  -- A welcome code: 10% off the jewellery in a first order, piece by piece as the workbook works it out.
  if coalesce(trim(p->>'welcome_code'), '') <> '' then
    v_welcome := public.usable_welcome_code(p->>'welcome_code', p->>'email', p->>'phone', true, v_order_id, p->>'customer_name');
    select coalesce(sum(round(unit_price * quantity * 10 / 100, 2)), 0) into v_off
      from public.order_items where order_id = v_order_id;
    update public.welcome_codes set used_at = now(), order_id = v_order_id where code = v_welcome.code;
  end if;

  -- The total is the price of the jewellery (less any welcome discount), paid by Whish or in cash on delivery. The
  -- delivery fee is paid to the courier in cash, so it is not included, and a gift voucher cannot cover it.
  v_total := v_subtotal - v_off;

  if coalesce(trim(p->>'voucher_code'), '') <> '' then
    v_voucher := public.voucher_for_recipient(p->>'voucher_code', p->>'email', p->>'phone', true);
    v_discount := least(v_voucher.balance, v_total);
    update public.gift_vouchers set balance = balance - v_discount where code = v_voucher.code;
    insert into public.voucher_redemptions (voucher_code, order_id, amount)
    values (v_voucher.code, v_order_id, v_discount);
    v_total := v_total - v_discount;
  end if;

  -- Pieces made to order usually take 7-10 days: a pick-up must be at least 10 days away.
  if v_collect and v_pickup < v_today + 10
     and exists (select 1 from public.order_items where order_id = v_order_id and made_to_order) then
    raise exception 'Pieces made to order usually take 7 to 10 days: please choose a pick-up date from %.',
      to_char(v_today + 10, 'FMDD FMMonth YYYY') using errcode = 'P0001';
  end if;

  update public.orders
     set subtotal = v_subtotal, voucher_code = v_voucher.code, voucher_amount = v_discount, total = v_total,
         discount_percent = case when v_off > 0 then 10 else 0 end, discount_amount = v_off, welcome_code = v_welcome.code
   where id = v_order_id;

  if p_user_id is not null then
    update public.profiles set last_active_at = now(), inactivity_reminder_at = null, deletion_notice_at = null
     where id = p_user_id;
  end if;

  return public.order_summary(v_order_id);
end $$;

-- ---------------------------------------------------------------- sales recorded by the owner
-- In-person, Instagram, WhatsApp and event sales, recorded on the account page (Record a Sale tab). They are
-- orders like website ones (same S numbers, so the workbook invoice numbers stay in one sequence), with the
-- sales channel, the agreed price per piece and how it was paid. Pieces taken from stock come off it.
alter table public.orders add column if not exists channel text not null default 'Website';
alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders add constraint orders_channel_check
  check (channel in ('Website', 'In person', 'Instagram', 'WhatsApp', 'Event', 'Other'));
create or replace function public.record_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_item      jsonb;
  v_product   public.products;
  v_voucher   public.gift_vouchers;
  v_qty       int;
  v_metal     text;
  v_size      text;
  v_price     numeric(10,2);
  v_subtotal  numeric(10,2) := 0;
  v_discount  numeric(10,2) := 0;
  v_ref       text;
  v_order_id  uuid;
  v_made      boolean := false;
  v_date      date := coalesce(nullif(p->>'sale_date', '')::date, (now() at time zone 'Asia/Beirut')::date);
  v_pct       numeric(5,2) := coalesce(nullif(p->>'discount_percent', '')::numeric, 0);
  v_off       numeric(10,2) := 0;
  -- 'courier': booked with Wakilni at once (or when a piece being made is ready); otherwise handed over or collected.
  v_courier   boolean := coalesce(p->>'handover', '') = 'courier';
  v_collects  boolean := coalesce((p->>'courier_collects')::boolean, false);
begin
  if coalesce(trim(p->>'customer_name'), '') = '' then
    raise exception 'Please enter the customer''s name.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'channel', '') not in ('In person', 'Instagram', 'WhatsApp', 'Event', 'Other') then
    raise exception 'Please choose where the sale was made.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'payment_method', '') not in ('cash', 'whish', 'card', 'bank', 'voucher') then
    raise exception 'Please choose how it was paid.' using errcode = 'P0001';
  end if;
  if v_date > (now() at time zone 'Asia/Beirut')::date then
    raise exception 'The sale date cannot be in the future.' using errcode = 'P0001';
  end if;
  if v_pct < 0 or v_pct > 100 then
    raise exception 'Please enter a discount between 0%% and 100%%.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Please add at least one piece.' using errcode = 'P0001';
  end if;
  if v_courier and p->>'channel' = 'In person' then
    raise exception 'A sale made in person is handed over there: choose Given in person or collected.' using errcode = 'P0001';
  end if;
  if v_courier and v_collects and p->>'payment_method' <> 'cash' then
    raise exception 'When the courier collects the payment, it is paid in cash.' using errcode = 'P0001';
  end if;

  update public.store_settings set next_order_number = next_order_number + 1 where id = 1
  returning 'S' || lpad((next_order_number - 1)::text, 3, '0') into v_ref;
  insert into public.orders (reference, customer_name, email, phone, street, fulfilment, notes, subtotal, total, age_confirmed,
                             payment_method, status, channel, created_at)
  values (v_ref, trim(p->>'customer_name'), lower(trim(coalesce(p->>'email', ''))), trim(coalesce(p->>'phone', '')),
          nullif(left(trim(coalesce(p->>'address', '')), 300), ''), 'collection', nullif(trim(p->>'notes'), ''), 0, 0, true, p->>'payment_method',
          case when v_courier then 'preparing' else 'delivered' end, p->>'channel',
          (v_date + time '12:00') at time zone 'Asia/Beirut')
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    select * into v_product from public.products where slug = v_item->>'slug';
    if not found then
      raise exception 'Please choose the piece for every line.' using errcode = 'P0001';
    end if;
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    if v_qty < 1 or v_qty > 10 then
      raise exception 'Please enter a quantity between 1 and 10.' using errcode = 'P0001';
    end if;
    v_metal := coalesce(nullif(v_item->>'metal', ''), 'yellow');
    if v_metal not in ('yellow', 'rose', 'white') then
      raise exception 'Please choose yellow, rose or white gold.' using errcode = 'P0001';
    end if;
    v_size := coalesce(trim(v_item->>'size'), '');
    if v_product.sizes is null then
      v_size := '';
    elsif not (v_size = any(v_product.sizes)) then
      raise exception 'Please choose a size for the %.', v_product.name using errcode = 'P0001';
    end if;
    v_price := coalesce(nullif(v_item->>'unit_price', '')::numeric, v_product.price);
    if v_price is null or v_price < 0 then
      raise exception 'Please enter the price of the %.', v_product.name using errcode = 'P0001';
    end if;
    if coalesce((v_item->>'from_stock')::boolean, true) then
      update public.stock set quantity = quantity - v_qty, updated_at = now()
       where product_slug = v_product.slug and metal = v_metal and size = v_size and quantity >= v_qty;
      if not found then
        raise exception 'The % (% gold%) is not in stock. Untick "Taken from stock" if it is being made to order.',
          v_product.name, v_metal, case when v_size <> '' then ', size ' || v_size else '' end using errcode = 'P0001';
      end if;
    else
      v_made := true;
    end if;
    insert into public.order_items (order_id, product_slug, sku, name, unit_price, quantity, metal, size, made_to_order)
    values (v_order_id, v_product.slug, v_product.sku, v_product.name, v_price, v_qty, v_metal, v_size,
            not coalesce((v_item->>'from_stock')::boolean, true))
    on conflict (order_id, product_slug, metal, size, stone, made_to_order)
      do update set quantity = least(order_items.quantity + excluded.quantity, 10);
    v_subtotal := v_subtotal + v_price * v_qty;
    -- The discount, worked out piece by piece as the workbook does (full price x quantity x percentage).
    v_off := v_off + round(v_price * v_qty * v_pct / 100, 2);
  end loop;

  -- A gift voucher used in person: its balance pays as much of the (discounted) sale as it can.
  if coalesce(trim(p->>'voucher_code'), '') <> '' then
    v_voucher := public.usable_voucher(p->>'voucher_code', true);
    v_discount := least(v_voucher.balance, v_subtotal - v_off);
    update public.gift_vouchers set balance = balance - v_discount where code = v_voucher.code;
    insert into public.voucher_redemptions (voucher_code, order_id, amount) values (v_voucher.code, v_order_id, v_discount);
  elsif p->>'payment_method' = 'voucher' then
    raise exception 'Please enter the gift voucher code.' using errcode = 'P0001';
  end if;

  update public.orders
     set subtotal = v_subtotal, discount_percent = v_pct, discount_amount = v_off,
         voucher_code = v_voucher.code, voucher_amount = v_discount, total = v_subtotal - v_off - v_discount,
         status = case when v_made or v_courier then 'preparing' else 'delivered' end
   where id = v_order_id;
  if v_courier then
    perform private.send_with_courier(v_order_id, p,
      case when v_collects then (select total from public.orders where id = v_order_id) else 0 end, not v_made);
  end if;
  return public.order_summary(v_order_id);
end $$;

-- ---------------------------------------------------------------- custom orders recorded by the owner
-- A custom piece sold in person, on Instagram or WhatsApp: recorded with its deposit (CO number, like the Custom Orders
-- tab of the finance workbook), then marked delivered with the rest of the payment, which makes it a sale (S number) with
-- its receipt. workbook-sync copies each one to the Custom Orders tab, gives it a custom SKU on the Products tab (CNK-04,
-- CEA-02...), adds its Production Batches row once the supplier cost is known, and adds the Sales row on delivery.
alter table public.store_settings add column if not exists next_custom_order_number int not null default 1;
-- The workbook had CO001 to CO004 on 12 December 2026; workbook-sync keeps this in step with the tab after that.
update public.store_settings set next_custom_order_number = greatest(next_custom_order_number, 5) where id = 1;

create table if not exists public.custom_orders (
  id                    uuid primary key default gen_random_uuid(),
  reference             text not null unique,
  order_date            date not null,
  channel               text not null,
  customer_name         text not null,
  phone                 text not null default '',
  email                 text not null default '',
  address               text,
  piece_type            text not null check (piece_type in ('Necklace', 'Earrings', 'Ring', 'Bracelet', 'Anklet')),
  description           text not null,
  metal                 text not null default 'yellow' check (metal in ('yellow', 'rose', 'white')),
  agreed_price          numeric(10,2) not null check (agreed_price > 0),
  deposit               numeric(10,2) not null default 0 check (deposit >= 0),
  payment_method        text not null,
  estimated_cost        numeric(10,2) check (estimated_cost >= 0),
  notes                 text,
  status                text not null default 'In Production'
                        check (status in ('Deposit Paid', 'In Production', 'Ready', 'Delivered', 'Cancelled')),
  final_payment         numeric(10,2),
  final_payment_method  text,
  delivered_on          date,
  supplier              text,
  supplier_cost         numeric(10,2) check (supplier_cost >= 0),
  order_id              uuid references public.orders (id) on delete set null,
  sku                   text,
  workbook_ref          text,
  batch_added           boolean not null default false,
  workbook_dirty        boolean not null default true,
  updated_at            timestamptz not null default now(),
  created_at            timestamptz not null default now()
);
alter table public.custom_orders enable row level security;
revoke all on public.custom_orders from anon, authenticated;
-- How the customer gets the piece: handed over in person (or collected), or sent with the courier to this address.
alter table public.custom_orders add column if not exists handover text not null default 'In person'
  check (handover in ('In person', 'Courier'));
alter table public.custom_orders add column if not exists governorate text;
alter table public.custom_orders add column if not exists city text;

-- (Also added with the courier section below; needed here for the owner's list.)
alter table public.orders add column if not exists courier_tracking_url text;
alter table public.orders add column if not exists courier_error text;

create or replace function public.custom_order_json(c public.custom_orders) returns jsonb
language sql stable set search_path = public as $$
  select to_jsonb(c) - 'workbook_dirty' - 'batch_added'
         || jsonb_build_object('order_reference', o.reference, 'order_status', o.status,
                               'tracking_number', o.tracking_number, 'courier_tracking_url', o.courier_tracking_url,
                               'courier_error', o.courier_error, 'courier_collect', o.courier_collect,
                               'still_to_pay', case when c.status in ('Delivered', 'Cancelled') or o.id is not null then 0
                                                    else c.agreed_price - c.deposit end)
    from (select 1) one left join public.orders o on o.id = c.order_id;
$$;

create or replace function public.record_custom_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_date    date := coalesce(nullif(p->>'order_date', '')::date, (now() at time zone 'Asia/Beirut')::date);
  v_price   numeric(10,2) := nullif(p->>'agreed_price', '')::numeric;
  v_deposit numeric(10,2) := coalesce(nullif(p->>'deposit', '')::numeric, 0);
  v_cost    numeric(10,2) := nullif(p->>'estimated_cost', '')::numeric;
  v_ref     text;
  v_row     public.custom_orders;
begin
  if coalesce(trim(p->>'customer_name'), '') = '' then
    raise exception 'Please enter the customer''s name.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'channel', '') not in ('In person', 'Instagram', 'WhatsApp', 'Event', 'Other') then
    raise exception 'Please choose where the order was made.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'piece_type', '') not in ('Necklace', 'Earrings', 'Ring', 'Bracelet', 'Anklet') then
    raise exception 'Please choose the type of piece.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p->>'description'), '') = '' then
    raise exception 'Please describe the piece.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'metal', 'yellow') not in ('yellow', 'rose', 'white') then
    raise exception 'Please choose yellow, rose or white gold.' using errcode = 'P0001';
  end if;
  if v_price is null or v_price <= 0 then
    raise exception 'Please enter the agreed price.' using errcode = 'P0001';
  end if;
  if v_deposit < 0 or v_deposit > v_price then
    raise exception 'The deposit must be between $0 and the agreed price.' using errcode = 'P0001';
  end if;
  if v_cost is not null and v_cost < 0 then
    raise exception 'Please check the estimated supplier cost.' using errcode = 'P0001';
  end if;
  if coalesce(p->>'payment_method', '') not in ('cash', 'whish', 'card', 'bank') then
    raise exception 'Please choose how the deposit was paid.' using errcode = 'P0001';
  end if;
  if v_date > (now() at time zone 'Asia/Beirut')::date then
    raise exception 'The order date cannot be in the future.' using errcode = 'P0001';
  end if;
  if coalesce(nullif(p->>'handover', ''), 'In person') not in ('In person', 'Courier') then
    raise exception 'Please choose how the customer gets the piece.' using errcode = 'P0001';
  end if;
  if p->>'handover' = 'Courier' and p->>'channel' = 'In person' then
    raise exception 'An order made in person is handed over in person: choose Given in person or collected.' using errcode = 'P0001';
  end if;

  update public.store_settings set next_custom_order_number = next_custom_order_number + 1 where id = 1
  returning 'CO' || lpad((next_custom_order_number - 1)::text, 3, '0') into v_ref;
  insert into public.custom_orders (reference, order_date, channel, customer_name, phone, email, address, piece_type,
                                    description, metal, agreed_price, deposit, payment_method, estimated_cost, notes, status,
                                    handover, governorate, city)
  values (v_ref, v_date, p->>'channel', trim(p->>'customer_name'), trim(coalesce(p->>'phone', '')),
          lower(trim(coalesce(p->>'email', ''))), nullif(left(trim(coalesce(p->>'address', '')), 300), ''), p->>'piece_type',
          left(trim(p->>'description'), 300), coalesce(nullif(p->>'metal', ''), 'yellow'), v_price, v_deposit,
          p->>'payment_method', v_cost, nullif(left(trim(coalesce(p->>'notes', '')), 1000), ''),
          case when v_deposit > 0 then 'In Production' else 'Deposit Paid' end,
          coalesce(nullif(p->>'handover', ''), 'In person'), nullif(trim(coalesce(p->>'governorate', '')), ''),
          nullif(left(trim(coalesce(p->>'city', '')), 100), ''))
  returning * into v_row;
  return public.custom_order_json(v_row);
end $$;

-- In Production, Ready or Cancelled (a delivered or cancelled order stays as it is).
create or replace function public.set_custom_order_status(p_reference text, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.custom_orders;
begin
  if p_status not in ('Deposit Paid', 'In Production', 'Ready', 'Cancelled') then
    raise exception 'Please choose a status.' using errcode = 'P0001';
  end if;
  update public.custom_orders set status = p_status, workbook_dirty = true, updated_at = now()
   where reference = upper(p_reference) and status not in ('Delivered', 'Cancelled') and order_id is null
  returning * into v_row;
  if not found then
    raise exception 'Custom order % is already delivered, cancelled or with the courier, or does not exist.', upper(p_reference)
      using errcode = 'P0001';
  end if;
  return public.custom_order_json(v_row);
end $$;

-- Delivery: the rest is paid and the piece becomes a sale (S number) with its receipt.
create or replace function public.deliver_custom_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_row     public.custom_orders;
  v_date    date := coalesce(nullif(p->>'delivered_on', '')::date, (now() at time zone 'Asia/Beirut')::date);
  v_paid    numeric(10,2) := coalesce(nullif(p->>'final_payment', '')::numeric, 0);
  v_method  text := nullif(p->>'final_payment_method', '');
  v_cost    numeric(10,2) := nullif(p->>'supplier_cost', '')::numeric;
  v_ref     text;
  v_order   uuid;
  v_label   text;
  -- With the courier: booked with Wakilni now; the order becomes Delivered when Wakilni delivers it (custom_order_follow).
  v_courier  boolean := coalesce(p->>'handover', '') = 'courier';
  v_collects boolean := coalesce((p->>'courier_collects')::boolean, false);
begin
  select * into v_row from public.custom_orders where reference = upper(p->>'reference') for update;
  if not found then
    raise exception 'No custom order %.', upper(p->>'reference') using errcode = 'P0001';
  end if;
  if v_row.status in ('Delivered', 'Cancelled') then
    raise exception 'Custom order % is already %.', v_row.reference, lower(v_row.status) using errcode = 'P0001';
  end if;
  if v_row.order_id is not null then
    raise exception 'Custom order % is already with the courier.', v_row.reference using errcode = 'P0001';
  end if;
  if v_courier and v_row.channel = 'In person' then
    raise exception 'An order made in person is handed over in person.' using errcode = 'P0001';
  end if;
  if v_courier and v_collects then
    v_method := 'cash';
  end if;
  if v_date > (now() at time zone 'Asia/Beirut')::date or v_date < v_row.order_date then
    raise exception 'Please check the delivery date.' using errcode = 'P0001';
  end if;
  if v_paid <> v_row.agreed_price - v_row.deposit then
    raise exception 'The rest to pay is $%: the agreed price $% less the deposit $%.',
      v_row.agreed_price - v_row.deposit, v_row.agreed_price, v_row.deposit using errcode = 'P0001';
  end if;
  if v_paid > 0 and coalesce(v_method, '') not in ('cash', 'whish', 'card', 'bank') then
    raise exception 'Please choose how the rest was paid.' using errcode = 'P0001';
  end if;
  if v_cost is not null and v_cost < 0 then
    raise exception 'Please check the supplier cost.' using errcode = 'P0001';
  end if;

  v_label := 'Custom ' || lower(v_row.piece_type) || ': ' || v_row.description;
  update public.store_settings set next_order_number = next_order_number + 1 where id = 1
  returning 'S' || lpad((next_order_number - 1)::text, 3, '0') into v_ref;
  insert into public.orders (reference, customer_name, email, phone, street, fulfilment, notes, subtotal, total, age_confirmed,
                             payment_method, status, channel, created_at)
  values (v_ref, v_row.customer_name, v_row.email, v_row.phone, v_row.address, 'collection', v_row.notes,
          v_row.agreed_price, v_row.agreed_price, true, case when v_paid > 0 then v_method else v_row.payment_method end,
          case when v_courier then 'preparing' else 'delivered' end, v_row.channel, (v_date + time '12:00') at time zone 'Asia/Beirut')
  returning id into v_order;
  insert into public.order_items (order_id, product_slug, sku, name, unit_price, quantity, metal, size, made_to_order)
  values (v_order, 'custom-' || lower(v_row.reference), v_row.sku, left(v_label, 300), v_row.agreed_price, 1, v_row.metal, '', false);

  update public.custom_orders
     set status = case when v_courier then 'Ready' else 'Delivered' end, delivered_on = case when v_courier then null else v_date end,
         final_payment = v_paid, final_payment_method = case when v_paid > 0 then v_method end,
         supplier = nullif(left(trim(coalesce(p->>'supplier', '')), 80), ''), supplier_cost = v_cost, order_id = v_order,
         handover = case when v_courier then 'Courier' else 'In person' end,
         governorate = case when v_courier then p->>'governorate' else governorate end,
         city = case when v_courier then nullif(left(trim(coalesce(p->>'city', '')), 100), '') else city end,
         address = case when v_courier then nullif(left(trim(coalesce(p->>'street', '')), 300), '') else address end,
         workbook_dirty = true, updated_at = now()
   where id = v_row.id;
  if v_courier then
    perform private.send_with_courier(v_order, p || jsonb_build_object('phone', coalesce(nullif(trim(p->>'phone'), ''), v_row.phone)),
                                      case when v_collects then v_paid else 0 end, true);
  end if;
  return public.order_summary(v_order) || jsonb_build_object('custom_reference', v_row.reference, 'channel', v_row.channel,
                                                             'sale_date', v_date);
end $$;

-- The owner's list: open custom orders first, then those delivered or cancelled in the last 60 days.
create or replace function public.owner_custom_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.custom_order_json(c)
                            order by (c.status in ('Delivered', 'Cancelled')), c.order_date desc, c.reference desc), '[]'::jsonb)
    from public.custom_orders c
   where c.status not in ('Delivered', 'Cancelled') or c.updated_at > now() - interval '60 days';
$$;

-- For workbook-sync: the custom orders the workbook does not have yet, or that changed since.
create or replace function public.workbook_custom_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.reference), '[]'::jsonb)
    from public.custom_orders c where c.workbook_dirty or c.workbook_ref is null or c.sku is null;
$$;

-- What workbook-sync wrote: the custom SKU, the Custom Orders row (CO number) and whether the batch row was added.
-- The "changed" flag is cleared only when nothing changed since the sync read the order. The next CO number follows
-- the workbook, so orders added by hand on the Custom Orders tab are not numbered twice.
create or replace function public.custom_orders_synced(p jsonb, p_next_custom int) returns void
language plpgsql security definer set search_path = public as $$
declare v_x jsonb;
begin
  for v_x in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    update public.custom_orders
       set sku = coalesce(sku, nullif(v_x->>'sku', '')),
           workbook_ref = coalesce(workbook_ref, nullif(v_x->>'workbook_ref', '')),
           batch_added = batch_added or coalesce((v_x->>'batch_added')::boolean, false),
           workbook_dirty = case when updated_at = (v_x->>'updated_at')::timestamptz then false else workbook_dirty end
     where id = (v_x->>'id')::uuid;
    -- A delivered order recorded before its SKU was known gets it on its receipt line too.
    update public.order_items i set sku = c.sku
      from public.custom_orders c
     where c.id = (v_x->>'id')::uuid and i.order_id = c.order_id and i.sku is null;
  end loop;
  if p_next_custom is not null then
    update public.store_settings set next_custom_order_number = greatest(next_custom_order_number, p_next_custom) where id = 1;
  end if;
end $$;

-- ---------------------------------------------------------------- custom-piece requests
-- From the form on the Custom page. Sketches and photos are attached to the email the shop receives;
-- only their file names are kept here. Status is for the owner: new, quoted, approved, in production, done, declined.
create table if not exists public.custom_requests (
  id           uuid primary key default gen_random_uuid(),
  reference    text not null unique,
  name         text not null,
  email        text not null,
  phone        text not null,
  piece        text not null,
  gold         text not null,
  stones       text[] not null default '{}',
  cut          text,
  setting      text,
  size         text,
  description  text not null,
  occasion     date,
  budget       text,
  files        text[] not null default '{}',
  status       text not null default 'new'
               check (status in ('new', 'quoted', 'approved', 'in production', 'done', 'declined')),
  created_at   timestamptz not null default now()
);
alter table public.custom_requests enable row level security;
alter table public.custom_requests add column if not exists setting text;
alter table public.custom_requests add column if not exists preferred_contact text check (preferred_contact in ('Call', 'Text message', 'WhatsApp', 'Email'));
-- The simpler form: design details (gold) are optional, the phone is needed only for a call, text or WhatsApp
-- reply, and "I'd like some guidance" flags the request for the team.
alter table public.custom_requests alter column gold drop not null;
alter table public.custom_requests alter column phone drop not null;
alter table public.custom_requests add column if not exists guidance boolean not null default false;
-- A requested guidance call (Beirut time); the team confirms it. Not a booking.
alter table public.custom_requests add column if not exists call_date date;
alter table public.custom_requests add column if not exists call_time text;
alter table public.custom_requests add column if not exists call_note text;
alter table public.store_settings add column if not exists next_custom_number int not null default 1;

create or replace function public.save_custom_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ref text;
  v_field text;
begin
  foreach v_field in array array['name', 'email', 'piece', 'description'] loop
    if coalesce(trim(p->>v_field), '') = '' then
      raise exception 'Please fill in the % field.', v_field using errcode = 'P0001';
    end if;
  end loop;
  if (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  update public.store_settings set next_custom_number = next_custom_number + 1 where id = 1
  returning 'CR' || lpad((next_custom_number - 1)::text, 3, '0') into v_ref;
  insert into public.custom_requests (reference, name, email, phone, piece, gold, stones, cut, setting, size, description,
                                      occasion, budget, files, preferred_contact, guidance, call_date, call_time, call_note)
  values (v_ref, trim(p->>'name'), lower(trim(p->>'email')), nullif(trim(p->>'phone'), ''), p->>'piece', nullif(p->>'gold', ''),
          coalesce((select array_agg(x) from jsonb_array_elements_text(p->'stones') x), '{}'),
          nullif(p->>'cut', ''), nullif(p->>'setting', ''), nullif(trim(p->>'size'), ''), trim(p->>'description'),
          nullif(p->>'occasion', '')::date, nullif(p->>'budget', ''),
          coalesce((select array_agg(x) from jsonb_array_elements_text(p->'files') x), '{}'),
          case when p->>'preferred_contact' in ('Call', 'Text message', 'WhatsApp', 'Email') then p->>'preferred_contact' end,
          coalesce((p->>'guidance')::boolean, false),
          case when coalesce((p->>'call_requested')::boolean, false) then nullif(p->>'call_date', '')::date end,
          case when coalesce((p->>'call_requested')::boolean, false) then nullif(p->>'call_time', '') end,
          case when coalesce((p->>'call_requested')::boolean, false) then nullif(trim(p->>'call_note'), '') end);
  return jsonb_build_object('reference', v_ref);
end $$;

-- ---------------------------------------------------------------- return and repair requests
-- From the form on return-repair.html. Photos are attached to the email the shop receives; only their file names are
-- kept here. Status is for the owner: new, instructions sent, received, in repair, done, declined.
create table if not exists public.service_requests (
  id           uuid primary key default gen_random_uuid(),
  reference    text not null unique,
  kind         text not null check (kind in ('Return', 'Exchange', 'Repair')),
  order_ref    text not null,
  piece        text not null,
  problem      text not null,
  cause        text not null,
  name         text not null,
  email        text not null,
  phone        text not null,
  files        text[] not null default '{}',
  status       text not null default 'new'
               check (status in ('new', 'instructions sent', 'received', 'in repair', 'done', 'declined')),
  created_at   timestamptz not null default now()
);
alter table public.service_requests enable row level security;
alter table public.store_settings add column if not exists next_service_number int not null default 1;
alter table public.service_requests add column if not exists preferred_contact text check (preferred_contact in ('Call', 'Text message', 'WhatsApp', 'Email'));

create or replace function public.save_service_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ref text;
  v_field text;
begin
  foreach v_field in array array['kind', 'order_ref', 'piece', 'problem', 'cause', 'name', 'email', 'phone'] loop
    if coalesce(trim(p->>v_field), '') = '' then
      raise exception 'Please fill in the % field.', v_field using errcode = 'P0001';
    end if;
  end loop;
  if (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  update public.store_settings set next_service_number = next_service_number + 1 where id = 1
  returning 'RR' || lpad((next_service_number - 1)::text, 3, '0') into v_ref;
  insert into public.service_requests (reference, kind, order_ref, piece, problem, cause, name, email, phone, files, preferred_contact)
  values (v_ref, p->>'kind', upper(trim(p->>'order_ref')), trim(p->>'piece'), trim(p->>'problem'), trim(p->>'cause'),
          trim(p->>'name'), lower(trim(p->>'email')), trim(p->>'phone'),
          coalesce((select array_agg(x) from jsonb_array_elements_text(p->'files') x), '{}'),
          case when p->>'preferred_contact' in ('Call', 'Text message', 'WhatsApp', 'Email') then p->>'preferred_contact' end);
  return jsonb_build_object('reference', v_ref);
end $$;

-- ---------------------------------------------------------------- gift voucher orders
-- From the form on gift-voucher.html. Payment is arranged by WhatsApp; once paid, the owner issues the voucher with
-- issue_gift_voucher (the shop email contains the exact line to run). Status: new, paid, issued, cancelled.
create table if not exists public.voucher_requests (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique,
  amount           numeric(10,2) not null check (amount >= 100),
  recipient_name   text not null,
  recipient_email  text,
  recipient_phone  text,
  send_to          text not null check (send_to in ('recipient', 'purchaser')),
  send_on          date,
  name             text not null,
  email            text not null,
  phone            text not null,
  voucher_code     text references public.gift_vouchers (code),
  status           text not null default 'new' check (status in ('new', 'paid', 'issued', 'cancelled')),
  created_at       timestamptz not null default now(),
  check (recipient_email is not null or recipient_phone is not null)
);
alter table public.voucher_requests enable row level security;
alter table public.voucher_requests add column if not exists message text check (char_length(message) <= 400);
alter table public.store_settings add column if not exists next_voucher_request_number int not null default 1;
alter table public.voucher_requests add column if not exists preferred_contact text check (preferred_contact in ('Call', 'Text message', 'WhatsApp', 'Email'));

create or replace function public.save_voucher_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ref text;
  v_field text;
begin
  foreach v_field in array array['recipient_name', 'send_to', 'name', 'email', 'phone'] loop
    if coalesce(trim(p->>v_field), '') = '' then
      raise exception 'Please fill in the % field.', v_field using errcode = 'P0001';
    end if;
  end loop;
  if coalesce((p->>'amount')::numeric, 0) < 100 then
    raise exception 'Gift vouchers start at $100.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p->>'recipient_email'), '') = '' and coalesce(trim(p->>'recipient_phone'), '') = '' then
    raise exception 'Please add the recipient''s email or WhatsApp number.' using errcode = 'P0001';
  end if;
  if (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or (coalesce(trim(p->>'recipient_email'), '') <> '' and trim(p->>'recipient_email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  update public.store_settings set next_voucher_request_number = next_voucher_request_number + 1 where id = 1
  returning 'VR' || lpad((next_voucher_request_number - 1)::text, 3, '0') into v_ref;
  insert into public.voucher_requests (reference, amount, recipient_name, recipient_email, recipient_phone, send_to, send_on,
                                       name, email, phone, message, preferred_contact)
  values (v_ref, (p->>'amount')::numeric, trim(p->>'recipient_name'), nullif(lower(trim(p->>'recipient_email')), ''),
          nullif(trim(p->>'recipient_phone'), ''), p->>'send_to', nullif(p->>'send_on', '')::date,
          trim(p->>'name'), lower(trim(p->>'email')), trim(p->>'phone'), nullif(left(trim(p->>'message'), 400), ''),
          case when p->>'preferred_contact' in ('Call', 'Text message', 'WhatsApp', 'Email') then p->>'preferred_contact' end);
  return jsonb_build_object('reference', v_ref);
end $$;

-- Paying for a voucher order: on the account page, Gift Vouchers tab, press Mark as paid (or, in the Table Editor,
-- set its status to 'paid'). The voucher is then created
-- (issue_gift_voucher) and the voucher-send function emails it, straight away or on the chosen send date
-- (a daily job sends those). Status becomes 'issued' once the email has gone.
alter table public.voucher_requests add column if not exists emailed_at timestamptz;

create or replace function private.voucher_request_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.voucher_code is null then
    new.voucher_code := public.issue_gift_voucher(new.recipient_name, new.name, new.amount,
                                                  new.recipient_email, new.recipient_phone);
  end if;
  return new;
end;
$$;

drop trigger if exists voucher_request_paid on public.voucher_requests;
create trigger voucher_request_paid before update of status on public.voucher_requests
  for each row when (new.status = 'paid' and old.status = 'new')
  execute function private.voucher_request_paid();

-- Claims the right to email a paid voucher that is due (true once); release lets a failed send be retried.
create or replace function public.claim_voucher_email(p_id uuid, p_release boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
begin
  if p_release then
    update public.voucher_requests set emailed_at = null, status = 'paid' where id = p_id;
    return null;
  end if;
  update public.voucher_requests set emailed_at = now(), status = 'issued'
   where id = p_id and status = 'paid' and emailed_at is null and voucher_code is not null
     and (send_on is null or send_on <= (now() at time zone 'Asia/Beirut')::date);
  if not found then
    return null;
  end if;
  select to_jsonb(q) || jsonb_build_object('expires_at', v.expires_at) into r
    from public.voucher_requests q join public.gift_vouchers v on v.code = q.voucher_code where q.id = p_id;
  return r;
end;
$$;

-- Paid vouchers whose send date has come (for the daily job).
create or replace function public.vouchers_due() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.voucher_requests
   where status = 'paid' and emailed_at is null and voucher_code is not null
     and (send_on is null or send_on <= (now() at time zone 'Asia/Beirut')::date);
$$;

-- The owner's Gift Vouchers tab (account page, through the voucher-admin function): recent requests, and marking one
-- paid (which creates the voucher and sends it, as above) or cancelled. Only a request still waiting ('new') can change.
create or replace function public.owner_voucher_requests() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'reference', q.reference, 'created_at', q.created_at, 'amount', q.amount, 'status', q.status,
           'name', q.name, 'email', q.email, 'phone', q.phone, 'preferred_contact', q.preferred_contact,
           'recipient_name', q.recipient_name, 'recipient_email', q.recipient_email, 'recipient_phone', q.recipient_phone,
           'send_on', q.send_on, 'voucher_code', q.voucher_code, 'emailed_at', q.emailed_at) order by q.created_at desc), '[]'::jsonb)
    from (select * from public.voucher_requests order by created_at desc limit 100) q;
$$;

create or replace function public.set_voucher_request_status(p_reference text, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.voucher_requests;
begin
  if p_status not in ('paid', 'cancelled') then
    raise exception 'Please choose paid or cancelled.' using errcode = 'P0001';
  end if;
  update public.voucher_requests set status = p_status
   where reference = upper(trim(p_reference)) and status = 'new'
  returning * into r;
  if not found then
    raise exception 'Request % is not waiting for payment any more.', upper(trim(p_reference)) using errcode = 'P0001';
  end if;
  return jsonb_build_object('reference', r.reference, 'status', r.status, 'voucher_code', r.voucher_code);
end;
$$;

-- ---------------------------------------------------------------- newsletter
-- Sign-ups from the footer form, with the consent wording shown, when and where. Nobody is added by buying,
-- creating an account or using a voucher. To unsubscribe someone, set status to 'unsubscribed' (they stay
-- on the list so they are never emailed again). Every change is kept in newsletter_events.
create table if not exists public.newsletter_subscribers (
  email           text primary key check (email = lower(email)),
  status          text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  source          text,
  consent_wording text not null,
  consented_at    timestamptz not null default now(),
  unsubscribed_at timestamptz,
  created_at      timestamptz not null default now()
);
create table if not exists public.newsletter_events (
  id              bigserial primary key,
  email           text not null,
  action          text not null check (action in ('subscribed', 'unsubscribed')),
  source          text,
  consent_wording text,
  at              timestamptz not null default now()
);
alter table public.newsletter_subscribers enable row level security;
-- The secret in each subscriber's unsubscribe link (unsubscribe.html?t=...).
alter table public.newsletter_subscribers add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
create unique index if not exists newsletter_subscribers_token on public.newsletter_subscribers (unsubscribe_token);
alter table public.newsletter_events enable row level security;

create or replace function public.subscribe_newsletter(p_email text, p_source text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email   text := lower(trim(coalesce(p_email, '')));
  v_source  text := left(coalesce(p_source, ''), 80);
  v_wording constant text := 'By subscribing, you agree to receive marketing emails from Siaram Jewelry. '
                             'Unsubscribe at any time. Read our Privacy Policy. (website footer, November 2026)';
  v_status  text;
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  select status into v_status from public.newsletter_subscribers where email = v_email for update;
  if v_status = 'subscribed' then
    return 'already';
  end if;
  insert into public.newsletter_subscribers (email, source, consent_wording) values (v_email, v_source, v_wording)
  on conflict (email) do update
    set status = 'subscribed', source = excluded.source, consent_wording = excluded.consent_wording,
        consented_at = now(), unsubscribed_at = null;
  insert into public.newsletter_events (email, action, source, consent_wording)
  values (v_email, 'subscribed', v_source, v_wording);
  return 'subscribed';
end $$;

-- For the welcome email: the subscriber's unsubscribe token (service role only).
create or replace function public.newsletter_token(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select unsubscribe_token from public.newsletter_subscribers where email = lower(trim(p_email));
$$;

-- The unsubscribe link: removes the subscriber the token belongs to and returns their email (null if unknown).
create or replace function public.unsubscribe_newsletter(p_token uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_email text;
begin
  perform set_config('siaram.unsubscribe_source', 'unsubscribe link', true);
  update public.newsletter_subscribers set status = 'unsubscribed'
   where unsubscribe_token = p_token and status = 'subscribed'
  returning email into v_email;
  if v_email is null then
    select email into v_email from public.newsletter_subscribers where unsubscribe_token = p_token;
  end if;
  return v_email;
end $$;
revoke execute on function public.newsletter_token(text), public.unsubscribe_newsletter(uuid) from public, anon, authenticated;
grant execute on function public.newsletter_token(text), public.unsubscribe_newsletter(uuid) to service_role;
grant execute on function public.subscribe_newsletter(text, text) to service_role;

-- Setting status to 'unsubscribed' in the Table Editor records the date and the event.
create or replace function private.newsletter_unsubscribed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.unsubscribed_at := now();
  insert into public.newsletter_events (email, action, source)
  values (new.email, 'unsubscribed', coalesce(nullif(current_setting('siaram.unsubscribe_source', true), ''), 'table editor'));
  return new;
end;
$$;
drop trigger if exists newsletter_unsubscribed on public.newsletter_subscribers;
create trigger newsletter_unsubscribed before update of status on public.newsletter_subscribers
  for each row when (new.status = 'unsubscribed' and old.status = 'subscribed')
  execute function private.newsletter_unsubscribed();

-- ---------------------------------------------------------------- account activity
-- The website calls this when a signed-in customer visits; it resets the inactivity clock.
create or replace function public.touch_activity() returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set last_active_at = now(), inactivity_reminder_at = null, deletion_notice_at = null
   where id = auth.uid();
$$;

-- Accounts due an inactivity email or deletion. Used by the daily job.
--   reminder         no activity for 12 months
--   deletion_notice  no activity for 24 months (account deleted 30 days later)
--   delete           deletion notice sent over 30 days ago and still no activity
create or replace function public.inactivity_due() returns table (user_id uuid, email text, first_name text, action text)
language sql security definer set search_path = public as $$
  with activity as (
    select p.id, u.email, p.first_name, p.inactivity_reminder_at, p.deletion_notice_at,
           greatest(p.last_active_at, coalesce(u.last_sign_in_at, p.last_active_at)) as last_active
      from public.profiles p join auth.users u on u.id = p.id
  )
  select id, email, first_name,
         case
           when deletion_notice_at is not null and deletion_notice_at < now() - interval '30 days' then 'delete'
           when deletion_notice_at is null and last_active < now() - interval '24 months' then 'deletion_notice'
           when inactivity_reminder_at is null and deletion_notice_at is null
                and last_active < now() - interval '12 months' then 'reminder'
         end as action
    from activity
   where (deletion_notice_at is not null and deletion_notice_at < now() - interval '30 days')
      or (deletion_notice_at is null and last_active < now() - interval '24 months')
      or (inactivity_reminder_at is null and deletion_notice_at is null and last_active < now() - interval '12 months');
$$;

create or replace function public.mark_inactivity_email(p_user_id uuid, p_action text) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set inactivity_reminder_at = case when p_action = 'reminder' then now() else inactivity_reminder_at end,
         deletion_notice_at     = case when p_action = 'deletion_notice' then now() else deletion_notice_at end
   where id = p_user_id;
$$;

-- ---------------------------------------------------------------- access rules (row level security)
alter table public.products            enable row level security;
alter table public.delivery_areas      enable row level security;
alter table public.store_settings      enable row level security;
alter table public.profiles            enable row level security;
alter table public.addresses           enable row level security;
alter table public.wishlist            enable row level security;
alter table public.orders              enable row level security;
alter table public.order_items         enable row level security;
alter table public.gift_vouchers       enable row level security;
alter table public.voucher_redemptions enable row level security;

drop policy if exists "Catalogue is public" on public.products;
create policy "Catalogue is public" on public.products for select using (true);
drop policy if exists "Delivery areas are public" on public.delivery_areas;
create policy "Delivery areas are public" on public.delivery_areas for select using (true);
drop policy if exists "Store settings are public" on public.store_settings;
create policy "Store settings are public" on public.store_settings for select using (true);

drop policy if exists "Own profile" on public.profiles;
create policy "Own profile" on public.profiles for select using (id = auth.uid());
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Own addresses" on public.addresses;
create policy "Own addresses" on public.addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Own wishlist" on public.wishlist;
create policy "Own wishlist" on public.wishlist for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Own orders" on public.orders;
create policy "Own orders" on public.orders for select using (user_id = auth.uid());
drop policy if exists "Own order items" on public.order_items;
create policy "Own order items" on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- Customers may edit their name and phone, never their date of birth or activity dates.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (first_name, last_name, phone, date_of_birth, marketing_email, marketing_whatsapp, preferred_contact) on public.profiles to authenticated;

-- Browsers can only read orders; orders are created by the server.
revoke insert, update, delete on public.orders, public.order_items from anon, authenticated;
revoke all on public.gift_vouchers, public.voucher_redemptions from anon, authenticated;
revoke insert, update, delete on public.products, public.delivery_areas, public.store_settings from anon, authenticated;
revoke all on public.stock from anon, authenticated;
revoke all on public.newsletter_subscribers, public.newsletter_events from anon, authenticated;
revoke all on public.custom_requests from anon, authenticated;
revoke execute on function public.save_custom_request(jsonb) from public, anon, authenticated;
grant execute on function public.save_custom_request(jsonb) to service_role;
revoke all on public.service_requests from anon, authenticated;
revoke execute on function public.save_service_request(jsonb) from public, anon, authenticated;
grant execute on function public.save_service_request(jsonb) to service_role;
revoke all on public.voucher_requests from anon, authenticated;
revoke execute on function public.save_voucher_request(jsonb) from public, anon, authenticated;
grant execute on function public.save_voucher_request(jsonb) to service_role;
revoke execute on function public.owner_voucher_requests() from public, anon, authenticated;
revoke execute on function public.set_voucher_request_status(text, text) from public, anon, authenticated;
grant execute on function public.owner_voucher_requests(), public.set_voucher_request_status(text, text) to service_role;
revoke execute on function public.record_sale(jsonb) from public, anon, authenticated;
grant execute on function public.record_sale(jsonb) to service_role;
revoke execute on function public.custom_order_json(public.custom_orders), public.record_custom_order(jsonb),
  public.set_custom_order_status(text, text), public.deliver_custom_order(jsonb), public.owner_custom_orders(),
  public.workbook_custom_orders(), public.custom_orders_synced(jsonb, int) from public, anon, authenticated;
grant execute on function public.record_custom_order(jsonb), public.set_custom_order_status(text, text),
  public.deliver_custom_order(jsonb), public.owner_custom_orders(), public.workbook_custom_orders(),
  public.custom_orders_synced(jsonb, int) to service_role;
revoke execute on function public.claim_voucher_email(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.vouchers_due() from public, anon, authenticated;
grant execute on function public.claim_voucher_email(uuid, boolean), public.vouchers_due() to service_role;
grant execute on function public.subscribe_newsletter(text, text) to anon, authenticated;
grant execute on function public.available_stock() to anon, authenticated;

-- Sales for the finance workbook backup download (website orders and sales recorded by the owner), one entry
-- per order (cancelled orders left out).
-- Dates are Beirut dates; either bound may be null.
create or replace function public.sales_export(p_from date, p_to date) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.reference), '[]'::json) from (
    select o.reference, (o.created_at at time zone 'Asia/Beirut')::date as sale_date,
           o.customer_name, o.email, o.phone,
           concat_ws(', ', nullif(o.street, ''), 'Building ' || nullif(o.building, ''), 'Floor ' || nullif(o.floor, ''),
                     nullif(o.city, ''), nullif(o.governorate, ''), nullif(o.postal_code, ''), nullif(o.country, '')) as address,
           o.status, o.payment_method, o.channel, o.voucher_code, o.voucher_amount, o.discount_percent, o.courier_collect,
           c.id as custom_id, c.workbook_ref as custom_ref, c.sku as custom_sku,
           (select json_agg(json_build_object('sku', coalesce(i.sku, c.sku), 'unit_price', i.unit_price, 'quantity', i.quantity,
                                              'made_to_order', i.made_to_order)
                            order by i.product_slug, i.metal, i.size)
              from public.order_items i where i.order_id = o.id) as items
      from public.orders o
      left join public.custom_orders c on c.order_id = o.id
     where o.status <> 'cancelled'
       and (p_from is null or (o.created_at at time zone 'Asia/Beirut')::date >= p_from)
       and (p_to is null or (o.created_at at time zone 'Asia/Beirut')::date <= p_to)
  ) x;
$$;

-- The daily account job is started by the database's scheduler (see supabase/cron.sql). It sends this
-- random secret, which never leaves the database, and the job checks it here before doing anything.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.cron (
  id     int primary key default 1 check (id = 1),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
insert into private.cron (id) values (1) on conflict (id) do nothing;

create or replace function public.cron_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from private.cron where id = 1 and secret = p_secret);
$$;

-- "On its way" email. Setting an order's status to 'dispatched' (in the Table Editor) asks the order-status
-- function to email the customer, once. Optional: type the courier's tracking number in tracking_number first.
-- Where the database reaches the store's functions; set in supabase/cron.sql (empty in the local tests).
alter table private.cron add column if not exists functions_url text;

-- Claims the right to send the email (true once per order); release lets a failed send be retried.
create or replace function public.claim_dispatch_email(p_order_id uuid, p_release boolean default false) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_release then
    update public.orders set dispatched_email_at = null where id = p_order_id;
    return false;
  end if;
  -- 'On its way' for a delivery; 'ready to pick up' for a pick-up order set to ready.
  update public.orders set dispatched_email_at = now()
   where id = p_order_id and dispatched_email_at is null
     and (status = 'dispatched' or (status = 'ready' and fulfilment = 'collection'));
  return found;
end;
$$;

create or replace function private.order_dispatched() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_url    text;
  v_secret text;
begin
  select functions_url, secret into v_url, v_secret from private.cron where id = 1;
  if v_url is not null and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform net.http_post(
      url := v_url || '/order-status',
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('order_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists order_dispatched on public.orders;
create trigger order_dispatched after update of status on public.orders
  for each row when (new.status = 'dispatched' and old.status is distinct from 'dispatched'
                     and new.dispatched_email_at is null)
  execute function private.order_dispatched();
-- A pick-up order set to 'ready' emails the customer that it is ready to pick up (same function, same once-only claim).
drop trigger if exists order_ready_pickup on public.orders;
create trigger order_ready_pickup after update of status on public.orders
  for each row when (new.status = 'ready' and old.status is distinct from 'ready' and new.fulfilment = 'collection'
                     and new.dispatched_email_at is null)
  execute function private.order_dispatched();

-- Gift vouchers: once a voucher order is marked paid, ask voucher-send to email it (it waits for the send date).
create or replace function private.voucher_paid_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_url    text;
  v_secret text;
begin
  select functions_url, secret into v_url, v_secret from private.cron where id = 1;
  if v_url is not null and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform net.http_post(
      url := v_url || '/voucher-send',
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('request_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists voucher_paid_email on public.voucher_requests;
create trigger voucher_paid_email after update of status on public.voucher_requests
  for each row when (new.status = 'paid' and old.status = 'new')
  execute function private.voucher_paid_email();

-- Server-only functions.
revoke execute on function public.place_order(jsonb, uuid)            from public, anon, authenticated;
revoke execute on function public.check_voucher(text, text, text)    from public, anon, authenticated;
revoke execute on function public.voucher_for_recipient(text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.usable_voucher(text, boolean)       from public, anon, authenticated;
revoke execute on function public.issue_gift_voucher(text, text, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.inactivity_due()                    from public, anon, authenticated;
revoke execute on function public.mark_inactivity_email(uuid, text)   from public, anon, authenticated;
revoke execute on function public.sales_export(date, date)            from public, anon, authenticated;
revoke execute on function public.cron_secret_ok(text)                from public, anon, authenticated;
revoke execute on function public.claim_dispatch_email(uuid, boolean) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, uuid), public.check_voucher(text, text, text),
  public.inactivity_due(), public.mark_inactivity_email(uuid, text), public.sales_export(date, date), public.cron_secret_ok(text),
  public.claim_dispatch_email(uuid, boolean) to service_role;
revoke execute on function public.touch_activity() from public, anon;
grant execute on function public.touch_activity() to authenticated;

-- ---------------------------------------------------------------- courier (Wakilni)
-- Delivery fees from Wakilni's online-store rates ($5 anywhere in Lebanon, November 2026). Only fills empty fees,
-- so a fee you type in the Table Editor is kept.
update public.delivery_areas set delivery_fee = 5 where delivery_fee is null and accepts_orders;
-- Wakilni does not deliver items worth more than $200 to Baalbek, Hermel and nearby areas, and every piece costs more.
update public.delivery_areas set accepts_orders = false where governorate = 'Baalbek-Hermel';

-- Setting an order's status to 'ready' (packed and ready for pickup) books it with Wakilni as cash on delivery,
-- through the courier-book function. Every hour courier-sync reads Wakilni's status: when the driver has the
-- parcel the order becomes 'dispatched' (and the customer gets the "on its way" email), then 'delivered'.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('received','awaiting_payment','paid','preparing','ready','dispatched','delivered','cancelled'));
alter table public.orders add column if not exists courier_order_id bigint;     -- Wakilni's order id
alter table public.orders add column if not exists courier_tracking_url text;
alter table public.orders add column if not exists courier_booked_at timestamptz;
alter table public.orders add column if not exists courier_status text;          -- Wakilni's latest status
alter table public.orders add column if not exists courier_error text;           -- why the last booking failed

-- Where Wakilni picks parcels up (your address in the Wakilni portal); fill in once in Table Editor -> store_settings.
alter table public.store_settings add column if not exists courier_pickup_area text;
alter table public.store_settings add column if not exists courier_pickup_floor int;
alter table public.store_settings add column if not exists courier_pickup_latitude numeric;
alter table public.store_settings add column if not exists courier_pickup_longitude numeric;

-- Claims the right to book (true once per order, while it is 'ready' and not booked); release allows a retry.
create or replace function public.claim_courier_booking(p_order_id uuid, p_release boolean default false) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_release then
    update public.orders set courier_booked_at = null where id = p_order_id and courier_order_id is null;
    return false;
  end if;
  update public.orders set courier_booked_at = now(), courier_error = null
   where id = p_order_id and status = 'ready' and courier_order_id is null and courier_booked_at is null
     and fulfilment = 'delivery';
  return found;
end;
$$;

create or replace function public.courier_booking_details(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.order_summary(p_order_id) || jsonb_build_object(
           'pickup_area', s.courier_pickup_area, 'pickup_floor', s.courier_pickup_floor,
           'pickup_latitude', s.courier_pickup_latitude, 'pickup_longitude', s.courier_pickup_longitude)
    from public.store_settings s where s.id = 1;
$$;

create or replace function public.record_courier_booking(p_order_id uuid, p_courier_order_id bigint,
                                                         p_tracking text, p_url text, p_error text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_error is not null then
    update public.orders set courier_error = left(p_error, 1000), courier_booked_at = null where id = p_order_id;
  else
    -- Booked: the order becomes 'dispatched' at once, so the customer is emailed the tracking link straight away
    -- (order_dispatched trigger), without waiting for Wakilni's next status.
    update public.orders set courier_order_id = p_courier_order_id, tracking_number = coalesce(p_tracking, tracking_number),
           courier_tracking_url = p_url, courier_status = 'Pending', courier_error = null,
           status = case when status = 'ready' then 'dispatched' else status end
     where id = p_order_id;
  end if;
end;
$$;

-- Booked orders still on their way, for courier-sync.
create or replace function public.courier_orders_open() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'courier_order_id', o.courier_order_id,
                                               'status', o.status, 'courier_status', o.courier_status)), '[]'::jsonb)
    from public.orders o
   where o.courier_order_id is not null and o.status in ('ready', 'dispatched');
$$;

-- Applies Wakilni's status to an order. Returns what changed, so the function can tell you about problems.
create or replace function public.courier_status_update(p_order_id uuid, p_code int, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_old text;
  v_order text;
  v_new text;
begin
  select courier_status, status into v_old, v_order from public.orders where id = p_order_id for update;
  if not found or v_old is not distinct from p_status then
    return jsonb_build_object('changed', false);
  end if;
  v_new := v_order;
  if p_code = 3 and v_order = 'ready' then v_new := 'dispatched';                       -- Processing: the driver has it
  elsif p_code = 4 and p_status not ilike '%reject%' and v_order in ('ready', 'dispatched') then v_new := 'delivered';
  end if;
  update public.orders set courier_status = p_status, status = v_new where id = p_order_id;
  return jsonb_build_object('changed', true, 'order_status', v_new,
                            'problem', p_code in (5, 6, 7, 8, 9, 10) or p_status ilike '%reject%');
end;
$$;

create or replace function private.order_ready() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_url    text;
  v_secret text;
begin
  select functions_url, secret into v_url, v_secret from private.cron where id = 1;
  if v_url is not null and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform net.http_post(
      url := v_url || '/courier-book',
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('order_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists order_ready on public.orders;
create trigger order_ready after update of status on public.orders
  for each row when (new.status = 'ready' and old.status is distinct from 'ready' and new.courier_order_id is null)
  execute function private.order_ready();

revoke execute on function public.claim_courier_booking(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.courier_booking_details(uuid) from public, anon, authenticated;
revoke execute on function public.record_courier_booking(uuid, bigint, text, text, text) from public, anon, authenticated;
revoke execute on function public.courier_orders_open() from public, anon, authenticated;
revoke execute on function public.courier_status_update(uuid, int, text) from public, anon, authenticated;
grant execute on function public.claim_courier_booking(uuid, boolean), public.courier_booking_details(uuid),
  public.record_courier_booking(uuid, bigint, text, text, text), public.courier_orders_open(),
  public.courier_status_update(uuid, int, text) to service_role;

-- A sale or custom order you recorded and send with the courier (Account -> Record a Sale or Custom Orders): the
-- address is checked, the delivery fee is the area's (paid by the customer to the driver, as on the website), and the
-- order is set to 'ready', which books it with Wakilni (order_ready). p_collect is what the driver collects for the
-- jewellery: the price, or 0 when it was already paid. A piece still being made waits as 'preparing'.
create or replace function private.send_with_courier(p_order uuid, p jsonb, p_collect numeric, p_ready boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_area public.delivery_areas;
begin
  if coalesce(trim(p->>'phone'), '') = '' then
    raise exception 'Please enter the customer''s phone number for the courier.' using errcode = 'P0001';
  end if;
  select * into v_area from public.delivery_areas where governorate = p->>'governorate';
  if not found or not v_area.accepts_orders then
    raise exception 'Please choose a governorate the courier delivers to.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p->>'city'), '') = '' then
    raise exception 'Please enter the town or area for the courier.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p->>'street'), '') = '' then
    raise exception 'Please enter the street and building for the courier.' using errcode = 'P0001';
  end if;
  update public.orders
     set fulfilment = 'delivery', governorate = v_area.governorate, city = left(trim(p->>'city'), 100),
         street = left(trim(p->>'street'), 300), building = nullif(left(trim(coalesce(p->>'building', '')), 100), ''),
         floor = nullif(left(trim(coalesce(p->>'floor', '')), 20), ''), phone = left(trim(p->>'phone'), 40),
         delivery_fee = v_area.delivery_fee, courier_collect = p_collect,
         status = case when p_ready then 'ready' else 'preparing' end
   where id = p_order;
end $$;
revoke execute on function private.send_with_courier(uuid, jsonb, numeric, boolean) from public, anon, authenticated;

-- A custom order sent with the courier follows its sale: Delivered (with the day) once Wakilni delivers it, and back
-- to Ready, without a sale, if the sale is cancelled.
create or replace function private.custom_order_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'delivered' then
    update public.custom_orders set status = 'Delivered', delivered_on = (now() at time zone 'Asia/Beirut')::date,
           workbook_dirty = true, updated_at = now()
     where order_id = new.id and status <> 'Delivered';
  else
    update public.custom_orders set status = 'Ready', order_id = null, final_payment = null, final_payment_method = null,
           workbook_dirty = true, updated_at = now()
     where order_id = new.id and status <> 'Delivered';
  end if;
  return new;
end $$;
drop trigger if exists custom_order_follow on public.orders;
create trigger custom_order_follow after update of status on public.orders
  for each row when (new.status in ('delivered', 'cancelled') and old.status is distinct from new.status)
  execute function private.custom_order_follow();

-- Orders where every piece is in stock are booked with Wakilni automatically, right after the order emails go out
-- (place-order calls this). Orders with a made-to-order piece wait until you set them to 'ready' yourself.
create or replace function public.auto_ready_order(p_reference text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.orders o set status = 'ready'
   where o.reference = p_reference and o.status = 'received' and o.fulfilment = 'delivery' and o.channel = 'Website'
     and o.payment_method = 'cash'  -- paid online: booked once the owner sets it to ready after payment
     and exists (select 1 from public.order_items i where i.order_id = o.id)
     and not exists (select 1 from public.order_items i where i.order_id = o.id and i.made_to_order);
  return found;
end;
$$;

-- Cancelling a booked order cancels it with Wakilni too (courier-cancel function).
create or replace function public.courier_cancel_details(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('reference', reference, 'courier_order_id', courier_order_id, 'status', status)
    from public.orders where id = p_order_id;
$$;

create or replace function private.order_cancelled_courier() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_url    text;
  v_secret text;
begin
  select functions_url, secret into v_url, v_secret from private.cron where id = 1;
  if v_url is not null and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform net.http_post(
      url := v_url || '/courier-cancel',
      headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', v_secret),
      body := jsonb_build_object('order_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists order_cancelled_courier on public.orders;
create trigger order_cancelled_courier after update of status on public.orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.courier_order_id is not null)
  execute function private.order_cancelled_courier();

revoke execute on function public.auto_ready_order(text) from public, anon, authenticated;
revoke execute on function public.courier_cancel_details(uuid) from public, anon, authenticated;
grant execute on function public.auto_ready_order(text), public.courier_cancel_details(uuid) to service_role;

-- ---------------------------------------------------------------- finance workbook (Google Sheets)
-- The workbook-sync function (every 10 minutes, see supabase/cron.sql) copies website orders and recorded sales into
-- the Google Sheets workbook: new pieces to the Sales tab, new customers to the Customers tab, Cash Received once
-- delivered, and the rows of a cancelled order removed. It matches rows by invoice number, so rows already pasted
-- from the download are never added twice. To ignore older sales, set workbook_sync_from (a date) in store_settings.
alter table public.store_settings add column if not exists workbook_sync_from date;

create table if not exists private.workbook_sync (
  id          int primary key default 1 check (id = 1),
  started_at  timestamptz,   -- set while a copy is running, so two never run at once
  finished_at timestamptz,
  last_error  text           -- why the last copy failed (empty once it works again)
);
insert into private.workbook_sync (id) values (1) on conflict (id) do nothing;

-- Every order (cancelled ones too, so their rows can be removed) from workbook_sync_from on, in sales_export's shape.
create or replace function public.workbook_orders() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.reference), '[]'::json) from (
    select o.reference, (o.created_at at time zone 'Asia/Beirut')::date as sale_date,
           o.customer_name, o.email, o.phone,
           concat_ws(', ', nullif(o.street, ''), 'Building ' || nullif(o.building, ''), 'Floor ' || nullif(o.floor, ''),
                     nullif(o.city, ''), nullif(o.governorate, ''), nullif(o.postal_code, ''), nullif(o.country, '')) as address,
           o.status, o.payment_method, o.channel, o.voucher_code, o.voucher_amount, o.discount_percent, o.courier_collect,
           c.id as custom_id, c.workbook_ref as custom_ref, c.sku as custom_sku,
           (select json_agg(json_build_object('sku', coalesce(i.sku, c.sku), 'unit_price', i.unit_price, 'quantity', i.quantity,
                                              'made_to_order', i.made_to_order)
                            order by i.product_slug, i.metal, i.size)
              from public.order_items i where i.order_id = o.id) as items
      from public.orders o cross join public.store_settings s
      left join public.custom_orders c on c.order_id = o.id
     where s.id = 1
       and o.reference is not null
       and (s.workbook_sync_from is null or (o.created_at at time zone 'Asia/Beirut')::date >= s.workbook_sync_from)
  ) x;
$$;

-- true when this run may go ahead (no other run started in the last 5 minutes).
create or replace function public.claim_workbook_sync() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update private.workbook_sync set started_at = now()
   where id = 1 and (started_at is null or started_at < now() - interval '5 minutes');
  return found;
end;
$$;

-- Ends a run; returns the previous error, so each new problem is emailed once and not every 10 minutes.
create or replace function public.finish_workbook_sync(p_error text) returns text
language plpgsql security definer set search_path = public as $$
declare v_previous text;
begin
  select last_error into v_previous from private.workbook_sync where id = 1;
  update private.workbook_sync set started_at = null, finished_at = now(), last_error = nullif(p_error, '') where id = 1;
  return v_previous;
end;
$$;

revoke execute on function public.workbook_orders(), public.claim_workbook_sync(), public.finish_workbook_sync(text)
  from public, anon, authenticated;
grant execute on function public.workbook_orders(), public.claim_workbook_sync(), public.finish_workbook_sync(text) to service_role;

-- ---------------------------------------------------------------- receipts for recorded sales
-- An order's details for its receipt PDF (the owner's "Download receipt" button), with the sale date and channel.
create or replace function public.order_receipt(p_reference text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.order_summary(o.id)
         || jsonb_build_object('channel', o.channel,
                               'sale_date', to_char((o.created_at at time zone 'Asia/Beirut')::date, 'YYYY-MM-DD'))
    from public.orders o
   where o.reference = upper(trim(p_reference));
$$;
revoke execute on function public.order_receipt(text) from public, anon, authenticated;
grant execute on function public.order_receipt(text) to service_role;

-- ---------------------------------------------------------------- Zoho Inventory / Books
-- The zoho-sync function (every 10 minutes, supabase/cron.sql) copies the store into Zoho Inventory, whose
-- invoices and payments also appear in Zoho Books: the 36 pieces as items, each order and recorded sale as an
-- invoice numbered like the order (S017...), a payment once it is paid (recorded sales at once, website orders
-- when delivered), a voided invoice when an order is cancelled, and stock kept equal to the website's stock
-- table. The owner connects Zoho once with the "Connect Zoho" button on the account page (zoho-connect).
-- Only orders from zoho_sync_from on are sent (set to the day Zoho is connected; change it to send older ones).
alter table public.store_settings add column if not exists zoho_sync_from date;

create table if not exists private.zoho (
  id                int primary key default 1 check (id = 1),
  refresh_token     text,
  access_token      text,
  access_expires_at timestamptz,
  organization_id   text,
  organization_name text,
  connect_state     text,          -- random value checked when Zoho sends the owner back
  connect_state_at  timestamptz,
  connected_at      timestamptz,
  sync_started_at   timestamptz,
  last_sync_at      timestamptz,
  last_error        text
);
insert into private.zoho (id) values (1) on conflict (id) do nothing;

create table if not exists private.zoho_items (
  product_slug text primary key,
  item_id      text not null
);
create table if not exists private.zoho_contacts (
  contact_key text primary key,    -- the customer's email, or their name when there is no email
  contact_id  text not null
);
create table if not exists private.zoho_orders (
  order_id   uuid primary key references public.orders (id) on delete cascade,
  invoice_id text,
  payment_id text,
  voided     boolean not null default false,
  last_error text,
  updated_at timestamptz not null default now()
);

-- Starts "Connect Zoho": a fresh random state, valid 15 minutes.
create or replace function public.zoho_begin_connect() returns text
language plpgsql security definer set search_path = public as $$
declare v_state text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update private.zoho set connect_state = v_state, connect_state_at = now() where id = 1;
  return v_state;
end $$;

-- Saves the connection when Zoho sends the owner back with the right state; false otherwise.
create or replace function public.zoho_finish_connect(p_state text, p_refresh_token text, p_access_token text,
  p_expires_in int, p_organization_id text, p_organization_name text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update private.zoho
     set refresh_token = p_refresh_token, access_token = p_access_token,
         access_expires_at = now() + make_interval(secs => greatest(coalesce(p_expires_in, 3600) - 120, 60)),
         organization_id = p_organization_id, organization_name = p_organization_name,
         connect_state = null, connect_state_at = null, connected_at = now(), last_error = null
   where id = 1 and connect_state = p_state and connect_state_at > now() - interval '15 minutes';
  if not found then return false; end if;
  update public.store_settings set zoho_sync_from = coalesce(zoho_sync_from, (now() at time zone 'Asia/Beirut')::date) where id = 1;
  return true;
end $$;

create or replace function public.zoho_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('connected', z.refresh_token is not null, 'organization', z.organization_name,
                            'connected_at', z.connected_at, 'last_sync_at', z.last_sync_at, 'last_error', z.last_error,
                            'sync_from', s.zoho_sync_from)
    from private.zoho z cross join public.store_settings s where z.id = 1 and s.id = 1;
$$;

create or replace function public.zoho_credentials() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('refresh_token', refresh_token, 'organization_id', organization_id,
                            'access_token', case when access_expires_at > now() then access_token end)
    from private.zoho where id = 1;
$$;

create or replace function public.zoho_save_access(p_access_token text, p_expires_in int) returns void
language sql security definer set search_path = public as $$
  update private.zoho set access_token = p_access_token,
         access_expires_at = now() + make_interval(secs => greatest(coalesce(p_expires_in, 3600) - 120, 60)) where id = 1;
$$;

-- One sync at a time; a run that died is taken over after 5 minutes.
create or replace function public.claim_zoho_sync() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update private.zoho set sync_started_at = now()
   where id = 1 and refresh_token is not null and (sync_started_at is null or sync_started_at < now() - interval '5 minutes');
  return found;
end $$;

-- Ends a run; returns the previous error so each new problem is emailed once.
create or replace function public.finish_zoho_sync(p_error text) returns text
language plpgsql security definer set search_path = public as $$
declare v_previous text;
begin
  select last_error into v_previous from private.zoho where id = 1;
  update private.zoho set sync_started_at = null, last_sync_at = now(), last_error = nullif(p_error, '') where id = 1;
  return v_previous;
end $$;

-- Everything a sync needs: the pieces with their website stock, the known Zoho contacts, and the orders to send.
create or replace function public.zoho_work() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'products', (select coalesce(jsonb_agg(jsonb_build_object(
        'slug', p.slug, 'sku', p.sku, 'name', p.name, 'category', p.category, 'price', p.price,
        'stock', (select coalesce(sum(st.quantity), 0) from public.stock st where st.product_slug = p.slug),
        'item_id', zi.item_id) order by p.sku), '[]'::jsonb)
       from public.products p left join private.zoho_items zi on zi.product_slug = p.slug),
    'contacts', (select coalesce(jsonb_object_agg(contact_key, contact_id), '{}'::jsonb) from private.zoho_contacts),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'reference', o.reference, 'status', o.status, 'channel', coalesce(o.channel, 'Website'),
        'payment_method', o.payment_method, 'sale_date', to_char((o.created_at at time zone 'Asia/Beirut')::date, 'YYYY-MM-DD'),
        'customer_name', o.customer_name, 'email', o.email, 'phone', o.phone,
        'address', concat_ws(', ', nullif(o.street, ''), 'Building ' || nullif(o.building, ''), 'Floor ' || nullif(o.floor, ''),
                             nullif(o.city, ''), nullif(o.governorate, ''), nullif(o.postal_code, ''), nullif(o.country, '')),
        'subtotal', o.subtotal, 'voucher_code', o.voucher_code, 'voucher_amount', o.voucher_amount, 'total', o.total,
        'discount_percent', o.discount_percent, 'discount_amount', o.discount_amount,
        'invoice_id', zo.invoice_id, 'payment_id', zo.payment_id, 'voided', coalesce(zo.voided, false),
        'items', (select jsonb_agg(jsonb_build_object('slug', i.product_slug, 'sku', i.sku, 'name', i.name,
                    'unit_price', i.unit_price, 'quantity', i.quantity, 'metal', i.metal, 'size', i.size,
                    'stone', i.stone, 'made_to_order', i.made_to_order) order by i.name)
                    from public.order_items i where i.order_id = o.id)) order by o.reference), '[]'::jsonb)
       from public.orders o cross join public.store_settings s
       left join private.zoho_orders zo on zo.order_id = o.id
      where s.id = 1 and s.zoho_sync_from is not null and o.reference is not null
        and (o.created_at at time zone 'Asia/Beirut')::date >= s.zoho_sync_from
        -- only orders with something left to do
        and (zo.order_id is null
             or (o.status = 'cancelled' and zo.invoice_id is not null and not zo.voided)
             or (o.status <> 'cancelled' and zo.payment_id is null and o.total > 0
                 and (coalesce(o.channel, 'Website') <> 'Website' or o.status = 'delivered'))
             or (o.status <> 'cancelled' and zo.invoice_id is null)))
  );
$$;

create or replace function public.zoho_save_item(p_slug text, p_item_id text) returns void
language sql security definer set search_path = public as $$
  insert into private.zoho_items (product_slug, item_id) values (p_slug, p_item_id)
  on conflict (product_slug) do update set item_id = excluded.item_id;
$$;

create or replace function public.zoho_save_contact(p_key text, p_contact_id text) returns void
language sql security definer set search_path = public as $$
  insert into private.zoho_contacts (contact_key, contact_id) values (lower(trim(p_key)), p_contact_id)
  on conflict (contact_key) do update set contact_id = excluded.contact_id;
$$;

-- Records what was done in Zoho for an order (null leaves a value as it is).
create or replace function public.zoho_save_order(p_order_id uuid, p_invoice_id text, p_payment_id text,
  p_voided boolean, p_error text) returns void
language sql security definer set search_path = public as $$
  insert into private.zoho_orders (order_id, invoice_id, payment_id, voided, last_error)
  values (p_order_id, p_invoice_id, p_payment_id, coalesce(p_voided, false), nullif(p_error, ''))
  on conflict (order_id) do update set
    invoice_id = coalesce(excluded.invoice_id, zoho_orders.invoice_id),
    payment_id = case when p_voided then null else coalesce(excluded.payment_id, zoho_orders.payment_id) end,
    voided = coalesce(p_voided, zoho_orders.voided),
    last_error = nullif(p_error, ''), updated_at = now();
$$;

revoke execute on function public.zoho_begin_connect(), public.zoho_finish_connect(text, text, text, int, text, text),
  public.zoho_status(), public.zoho_credentials(), public.zoho_save_access(text, int), public.claim_zoho_sync(),
  public.finish_zoho_sync(text), public.zoho_work(), public.zoho_save_item(text, text), public.zoho_save_contact(text, text),
  public.zoho_save_order(uuid, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.zoho_begin_connect(), public.zoho_finish_connect(text, text, text, int, text, text),
  public.zoho_status(), public.zoho_credentials(), public.zoho_save_access(text, int), public.claim_zoho_sync(),
  public.finish_zoho_sync(text), public.zoho_work(), public.zoho_save_item(text, text), public.zoho_save_contact(text, text),
  public.zoho_save_order(uuid, text, text, boolean, text) to service_role;

-- Importing the workbook into Zoho (customers, suppliers, past sales, expenses, owner's money), asked for once with
-- the "Import my workbook" button. zoho-sync does it in portions (Zoho allows about 100 calls a minute) and records
-- each thing it created, so nothing is added twice even if the button is clicked again.
alter table private.zoho add column if not exists import_requested_at timestamptz;
alter table private.zoho add column if not exists import_finished_at timestamptz;
alter table private.zoho add column if not exists import_summary text;

create table if not exists private.zoho_imports (
  kind    text not null,   -- customer, vendor, invoice, expense, journal, account
  key     text not null,   -- the workbook's name, invoice number or expense ID
  zoho_id text not null,
  primary key (kind, key)
);

create or replace function public.zoho_request_import() returns void
language sql security definer set search_path = public as $$
  update private.zoho set import_requested_at = now(), import_finished_at = null, import_summary = null where id = 1;
$$;

create or replace function public.zoho_import_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested', z.import_requested_at is not null and z.import_finished_at is null,
    'done', (select coalesce(jsonb_object_agg(kind || ':' || key, zoho_id), '{}'::jsonb) from private.zoho_imports))
    from private.zoho z where z.id = 1;
$$;

create or replace function public.zoho_save_import(p_kind text, p_key text, p_zoho_id text) returns void
language sql security definer set search_path = public as $$
  insert into private.zoho_imports (kind, key, zoho_id) values (p_kind, p_key, p_zoho_id)
  on conflict (kind, key) do update set zoho_id = excluded.zoho_id;
$$;

create or replace function public.zoho_finish_import(p_summary text) returns void
language sql security definer set search_path = public as $$
  update private.zoho set import_finished_at = now(), import_summary = p_summary where id = 1;
$$;

create or replace function public.zoho_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('connected', z.refresh_token is not null, 'organization', z.organization_name,
                            'connected_at', z.connected_at, 'last_sync_at', z.last_sync_at, 'last_error', z.last_error,
                            'sync_from', s.zoho_sync_from,
                            'import_requested_at', z.import_requested_at, 'import_finished_at', z.import_finished_at,
                            'import_summary', z.import_summary)
    from private.zoho z cross join public.store_settings s where z.id = 1 and s.id = 1;
$$;

revoke execute on function public.zoho_request_import(), public.zoho_import_state(), public.zoho_save_import(text, text, text),
  public.zoho_finish_import(text) from public, anon, authenticated;
grant execute on function public.zoho_request_import(), public.zoho_import_state(), public.zoho_save_import(text, text, text),
  public.zoho_finish_import(text) to service_role;

-- A Zoho login can have several organisations (for example one in Zoho Invoice and one in Zoho Books). Connect Zoho
-- keeps the list; the owner picks the right one on the Zoho tab. Changing it starts the copy afresh in the new one.
alter table private.zoho add column if not exists organizations jsonb;

create or replace function public.zoho_set_organizations(p_list jsonb) returns void
language sql security definer set search_path = public as $$
  update private.zoho set organizations = p_list where id = 1;
$$;

create or replace function public.zoho_choose_organization(p_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select o->>'name' into v_name from private.zoho z, jsonb_array_elements(coalesce(z.organizations, '[]'::jsonb)) o
   where z.id = 1 and o->>'id' = p_id;
  if v_name is null then return false; end if;
  if (select organization_id from private.zoho where id = 1) is distinct from p_id then
    delete from private.zoho_items;
    delete from private.zoho_contacts;
    delete from private.zoho_orders;
    delete from private.zoho_imports;
    update private.zoho set import_requested_at = null, import_finished_at = null, import_summary = null where id = 1;
  end if;
  update private.zoho set organization_id = p_id, organization_name = v_name, last_error = null where id = 1;
  return true;
end $$;

create or replace function public.zoho_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('connected', z.refresh_token is not null, 'organization', z.organization_name,
                            'organization_id', z.organization_id, 'organizations', coalesce(z.organizations, '[]'::jsonb),
                            'connected_at', z.connected_at, 'last_sync_at', z.last_sync_at, 'last_error', z.last_error,
                            'sync_from', s.zoho_sync_from,
                            'import_requested_at', z.import_requested_at, 'import_finished_at', z.import_finished_at,
                            'import_summary', z.import_summary)
    from private.zoho z cross join public.store_settings s where z.id = 1 and s.id = 1;
$$;

revoke execute on function public.zoho_set_organizations(jsonb), public.zoho_choose_organization(text) from public, anon, authenticated;
grant execute on function public.zoho_set_organizations(jsonb), public.zoho_choose_organization(text) to service_role;

-- After the workbook import, new expenses and owner money typed in the workbook keep being copied to Zoho
-- (zoho-sync); 'finished' tells it the import is done, so it never copies a row twice.
create or replace function public.zoho_import_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested', z.import_requested_at is not null and z.import_finished_at is null,
    'finished', z.import_finished_at is not null,
    'done', (select coalesce(jsonb_object_agg(kind || ':' || key, zoho_id), '{}'::jsonb) from private.zoho_imports))
    from private.zoho z where z.id = 1;
$$;
