-- Database rule tests for supabase/schema.sql.
-- Runs against a local Postgres with a minimal stand-in for Supabase's auth schema;
-- see tests/run-store-db-test.sh. Any failed check raises an error and stops the run.

\set ON_ERROR_STOP 1
\o /dev/null
set client_min_messages = warning;

create or replace function pg_temp.expect_error(p_sql text, p_pattern text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL: expected error matching "%" from: %', p_pattern, p_sql;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  if sqlerrm !~* p_pattern then
    raise exception 'FAIL: wrong error "%" (wanted "%") from: %', sqlerrm, p_pattern, p_sql;
  end if;
end $$;

create or replace function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAIL: %', p_label; end if;
  raise notice 'ok - %', p_label;
end $$;
set client_min_messages = notice;

-- ---------------------------------------------------------------- 18+ sign-up
select pg_temp.expect_error($$insert into auth.users (email, raw_user_meta_data) values ('kid@example.com',
  jsonb_build_object('first_name','Kid','last_name','A','phone','1','age_confirmed',true,
                     'date_of_birth', (current_date - interval '17 years')::date))$$,
  '18 or older');
select pg_temp.expect_error($$insert into auth.users (email, raw_user_meta_data) values ('noconfirm@example.com',
  '{"first_name":"No","last_name":"Confirm","phone":"1"}')$$,
  '18 or older');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'rana@example.com',
   '{"first_name":"Rana","last_name":"Haddad","phone":"+961 70 000 000","date_of_birth":"1995-04-02","age_confirmed":true,"marketing_email":true}'),
  ('00000000-0000-0000-0000-00000000000b', 'maya@example.com',
   '{"first_name":"Maya","last_name":"Khoury","phone":"+961 71 000 000","age_confirmed":true}');
select pg_temp.check((select first_name = 'Rana' from profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'adult sign-up creates a profile');
select pg_temp.check((select count(*) = 0 from profiles where first_name = 'Kid'), 'under-18 sign-up creates nothing');
select pg_temp.check((select date_of_birth is null and age_confirmed from profiles where first_name = 'Maya'),
  'birthday is optional when the customer confirms they are 18+');
select pg_temp.check((select marketing_email and not marketing_whatsapp and marketing_updated_at is not null
                        from profiles where first_name = 'Rana'),
  'marketing choices from sign-up are stored with a time stamp');

-- ---------------------------------------------------------------- orders
update products set price = 120 where slug = 'v-bird-necklace';
update products set price = 85  where slug = 'crescent-moon-ring';
update products set price = null where slug = 'horseshoe-ring';
update store_settings set whish_number = '+961 76 052 068', whish_name = 'Siaram Jewelry';

create or replace function pg_temp.order_json(p_gov text, p_items jsonb, p_extra jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object('customer_name','Rana Haddad','email','Rana@Example.com','phone','+961 70 000 000',
    'governorate',p_gov,'city','Jounieh','street','Main St','building','B2','floor','3',
    'age_confirmed',true,'terms_accepted',true,'items',p_items) || p_extra $$;

select pg_temp.expect_error($$select place_order(pg_temp.order_json('South','[{"slug":"v-bird-necklace","quantity":1}]'))$$,
  'do not currently deliver to South');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Paris','[{"slug":"v-bird-necklace","quantity":1}]'))$$,
  'only deliver within Lebanon');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"horseshoe-ring","quantity":1}]'))$$,
  'Fortune Ring.*not available');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1},{"slug":"nope","quantity":1}]'))$$,
  '"nope" is not available');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":11}]'))$$,
  'between 1 and 10');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[]'))$$, 'cart is empty');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1}]','{"age_confirmed":false}'))$$,
  '18 or older');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1}]','{"email":"not-an-email"}'))$$,
  'valid email');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1}]','{"city":" "}'))$$,
  'fill in your city');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1}]','{"terms_accepted":false}'))$$,
  'agree to the delivery and returns terms');
select pg_temp.check((select count(*) = 0 from orders), 'rejected orders leave nothing behind');

-- Prices come from the database, not from the browser.
select pg_temp.check((
  select (r->>'total')::numeric = 325 and (r->>'subtotal')::numeric = 325
         and r->>'email' = 'rana@example.com'
    from (select place_order(pg_temp.order_json('Bekaa',
      '[{"slug":"v-bird-necklace","quantity":2,"price":1},{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]'))) t(r)),
  'order total uses database prices (2 x 120 + 85 = 325); Bekaa accepted');
select pg_temp.check((select reference = 'S017' from orders),
  'order numbers carry on from the workbook (S017), and rejected orders do not use up a number');
select pg_temp.check((select array_agg(distinct sku order by sku) = array['NK-07', 'RG-01'] from order_items),
  'order items keep the SKU from the workbook');
-- 2 V-bird necklaces with 1 in stock: one line in stock, one made to order (the customer chose to wait for both).
select pg_temp.check((select array_agg(quantity::text || ':' || made_to_order::text order by made_to_order) = array['1:false', '1:true']
                        from order_items where product_slug = 'v-bird-necklace')
                     and (select quantity = 0 from stock where product_slug = 'v-bird-necklace' and metal = 'yellow' and size = ''),
  'a line only partly in stock is split: 1 in stock (taken off the stock) + 1 made to order');
select pg_temp.check((select count(*) = 0 from products where sku is null), 'every product has a SKU');
select pg_temp.check((select terms_accepted_at is not null from orders limit 1), 'the order records when the delivery and returns terms were accepted');
select pg_temp.check((select sku = 'EA-03' from products where slug = 'moon-star-pendant-earring'), 'earring SKUs follow the workbook renumbering');

-- Metal and size
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1}]'))$$,
  'choose a size for the Lune Ring');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 99"}]'))$$,
  'choose a size for the Lune Ring');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"v-bird-necklace","quantity":1,"metal":"silver"}]'))$$,
  'yellow, rose or white gold');
select pg_temp.check((
  select jsonb_array_length(r->'items') = 3 and (r->>'subtotal')::numeric = 290
    from (select place_order(pg_temp.order_json('Beirut',
      '[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"},
        {"slug":"crescent-moon-ring","quantity":1,"size":"EU 50","metal":"rose"},
        {"slug":"v-bird-necklace","quantity":1,"metal":"white","size":"ignored"}]'))) t(r)),
  'the same piece in two metals or sizes is two lines; prices do not change with the metal');
select pg_temp.check((select array_agg(metal || '/' || size order by metal, size) =
    array['rose/EU 50', 'white/', 'yellow/EU 54']
    from order_items i join orders o on o.id = i.order_id
   where o.reference = (select max(reference) from orders)),
  'each line records its metal and size, and necklaces have no size');
-- Undo that order so the numbering checks below are unaffected.
delete from orders where reference = (select max(reference) from orders);
update store_settings set next_order_number = next_order_number - 1 where id = 1;

update delivery_areas set delivery_fee = 5 where governorate = 'Beirut';
select pg_temp.check((select (r->>'total')::numeric = 85 and (r->>'delivery_fee')::numeric = 5
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]'),
                             '00000000-0000-0000-0000-00000000000a')) t(r)),
  'delivery fee is recorded but paid to the courier, not added to the jewellery total');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"fulfilment":"teleport"}'))$$, 'choose delivery or pick-up');
-- Pick-up by appointment: free and needs no address. Setting it to ready claims the "ready to pick up" email once and
-- never books the courier. (Rolled back, so the order numbers below stay as they were.)
-- The next weekday (and a Saturday) after today, Lebanon time, for the pick-up checks.
create or replace function pg_temp.pickup(p_isodow_ok boolean, p_from int default 1, p_time text default '11:00') returns jsonb
language sql as $$
  select jsonb_build_object('fulfilment', 'collection', 'city', '', 'street', '', 'pickup_time', p_time, 'pickup_date',
    (select d::date from generate_series((now() at time zone 'Asia/Beirut')::date + p_from,
                                         (now() at time zone 'Asia/Beirut')::date + p_from + 9, interval '1 day') d
      where (extract(isodow from d) <= 5) = p_isodow_ok limit 1)) $$;
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"fulfilment":"collection"}'))$$, 'choose a pick-up date');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      pg_temp.pickup(false)))$$, 'Monday to Friday');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      pg_temp.pickup(true) || jsonb_build_object('pickup_date', (now() at time zone 'Asia/Beirut')::date)))$$, 'from tomorrow');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      pg_temp.pickup(true, 1, '18:00')))$$, 'choose a pick-up time');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      pg_temp.pickup(true, 1, '13:00')))$$, 'choose a pick-up time');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54","metal":"rose"}]',
      pg_temp.pickup(true)))$$, 'made to order usually take 7 to 10 days');
begin;
select pg_temp.check((select r->>'fulfilment' = 'collection' and (r->>'delivery_fee')::numeric = 0 and r->>'payment_method' = 'cash'
                             and r->>'pickup_time' = '11:00' and (r->>'pickup_date')::date = (pg_temp.pickup(true, 29)->>'pickup_date')::date
    from (select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      pg_temp.pickup(true, 29)))) t(r)),
  'a pick-up order needs no address, its pick-up is free, and it keeps the chosen day and time');
select pg_temp.check(not (select claim_dispatch_email(id) from orders where reference = (select max(reference) from orders)),
  'the ready-to-pick-up email waits until the order is ready');
update orders set status = 'ready' where reference = (select max(reference) from orders);
select pg_temp.check((select claim_dispatch_email(id) from orders where reference = (select max(reference) from orders))
                     and not (select claim_dispatch_email(id) from orders where reference = (select max(reference) from orders))
                     and not (select claim_courier_booking(id) from orders where reference = (select max(reference) from orders)),
  'a pick-up order set to ready claims its email once and is never booked with the courier');
select pg_temp.check(not auto_ready_order((select max(reference) from orders)), 'pick-up orders are not booked automatically');
rollback;
-- Delivery outside Lebanon: a country instead of a governorate, shipping quoted (no fee recorded), always paid by Whish,
-- and never booked with Wakilni. (Rolled back.)
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"fulfilment":"international"}'))$$, 'fill in your country');
select pg_temp.expect_error($$select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"fulfilment":"international","country":"Lebanon"}'))$$, 'choose delivery by courier');
begin;
select pg_temp.check((select r->>'fulfilment' = 'international' and r->>'delivery_fee' is null and r->>'payment_method' = 'whish'
                             and r->>'country' = 'France' and r->>'postal_code' = '75008' and r->>'governorate' is null
    from (select place_order(pg_temp.order_json(null,'[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"fulfilment":"international","country":"France","postal_code":"75008","payment_method":"cash"}'))) t(r)),
  'an order abroad keeps its country and postcode, has no delivery fee yet and is paid by Whish, even if cash was sent');
select pg_temp.check(not (select auto_ready_order(reference) from orders where reference = (select max(reference) from orders)),
  'an order abroad is never booked with Wakilni automatically');
rollback;
select pg_temp.check((select r->>'payment_method' = 'cash' and r->>'status' = 'received'
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]'))) t(r)),
  'website orders are cash and start as received, waiting for us to confirm them');
-- (rolled back afterwards, so the order numbers below stay as they were)
begin;
select pg_temp.check((select r->>'payment_method' = 'whish' and r->>'status' = 'received'
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      '{"payment_method":"whish"}'))) t(r)),
  'a customer can choose to pay online by Whish payment link');
rollback;
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
  '{"payment_method":"card"}'))$$, 'choose cash or a Whish payment link');

-- 10% off a first order with a welcome code (rolled back).
begin;
select pg_temp.check(phone_key('+961 3 123 456') = '3123456' and phone_key('03 123456') = '3123456'
                     and phone_key('00961 70 000 000') = '70000000' and phone_key('12') is null,
  'phone numbers match whatever way they are typed');
select pg_temp.check(issue_welcome_code('rana@example.com') is null, 'someone who already ordered gets no welcome code');
create temp table wc as select issue_welcome_code('New@Example.com') as code;
select pg_temp.check((select code ~ '^WELCOME10-[A-Z2-9]{6}$' from wc)
                     and issue_welcome_code('new@example.com') = (select code from wc),
  'a new subscriber gets one code, the same one if they sign up again');
select pg_temp.check((select (check_welcome_code(lower(code), 'new@example.com', '+961 71 111 111'))->>'percent' = '10' from wc),
  'the checkout accepts the code for a new customer (in any letter case)');
select pg_temp.expect_error($$select check_welcome_code('WELCOME10-NOPE00', 'new@example.com', '')$$, 'could not find this code');
select pg_temp.expect_error($$select check_welcome_code((select code from wc), 'other@example.com', '+961 70 000 000')$$,
  'ordered from us before');
select set_past_customers('[{"phone":"03 222 333","email":""},{"phone":"","email":"Shop@Example.com"}]'::jsonb);
select pg_temp.expect_error($$select check_welcome_code((select code from wc), 'x@example.com', '+961 3 222 333')$$,
  'ordered from us before');
select pg_temp.expect_error($$select check_welcome_code((select code from wc), 'shop@example.com', '')$$, 'ordered from us before');
select pg_temp.check(set_past_customers('[]'::jsonb) = 2, 'an empty Customers list never clears the past customers');
select pg_temp.check(name_key('  Maya   AOUN. ') = 'maya aoun' and name_key('Léa Saab') = 'lea saab' and name_key('--') is null,
  'names match without capitals, accents, punctuation or extra spaces');
select set_past_customers('[{"name":"Nour  Khoury","phone":"","email":""}]'::jsonb);
select pg_temp.expect_error($$select check_welcome_code((select code from wc), 'nk@example.com', '+961 71 777 888', 'nour khoury')$$,
  'ordered from us before');
select pg_temp.expect_error($$select check_welcome_code((select code from wc), 'rh@example.com', '+961 71 777 889', 'Rana HADDAD')$$,
  'ordered from us before');
select pg_temp.check((select check_welcome_code((select code from wc), 'nk@example.com', '+961 71 777 888', 'Nour')) is not null,
  'a past customer is recognised by their full name alone (on the Customers tab or a past order), not by a first name');
select pg_temp.check((select (r->>'discount_percent')::numeric = 10 and (r->>'discount_amount')::numeric = 8.5
                             and (r->>'total')::numeric = 76.5 and (r->>'subtotal')::numeric = 85
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      jsonb_build_object('customer_name','Maya New','email','new@example.com','phone','+961 71 111 111','welcome_code',(select code from wc))))) t(r)),
  'a first order with the code is 10% off the jewellery: $85 becomes $76.50');
select pg_temp.check((select used_at is not null and order_id is not null from welcome_codes where code = (select code from wc)),
  'the code is marked used with its order');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      jsonb_build_object('customer_name','Third Person','email','third@example.com','phone','+961 76 555 555','welcome_code',(select code from wc))))$$,
  'already been used');
select pg_temp.check(issue_welcome_code('new@example.com') is null, 'a used code is not sent again');
update store_settings set launch_date = (now() at time zone 'Asia/Beirut')::date - 40 where id = 1;
insert into welcome_codes (code, email, issued_at) values ('WELCOME10-OLDOLD', 'old@example.com', now() - interval '45 days');
select pg_temp.expect_error($$select check_welcome_code('WELCOME10-OLDOLD', 'old@example.com', '+961 71 999 999')$$, 'was valid until');
update store_settings set launch_date = (now() at time zone 'Asia/Beirut')::date - 10 where id = 1;
select pg_temp.check((select check_welcome_code('WELCOME10-OLDOLD', 'old@example.com', '+961 71 999 999')) is not null,
  'a code given before launch counts its 30 days from the launch day');
rollback;

-- A repeated submission returns the first order instead of creating a second one.
create temp table dup as select count(*) as n from orders;
select pg_temp.check((
  select (a->>'reference') = (b->>'reference') and (b->>'duplicate')::boolean and not coalesce((a->>'duplicate')::boolean, false)
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]','{"submission_id":"sub-1"}'))) x(a),
         lateral (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]','{"submission_id":"sub-1"}'))) y(b)),
  'the same submission twice gives the same order, marked as a duplicate');
select pg_temp.check((select count(*) = (select n from dup) + 1 from orders), 'and only one order is stored');

-- ---------------------------------------------------------------- gift vouchers
insert into gift_vouchers (code, recipient_name, purchaser_name, amount, balance, expires_at) values
  ('SIARAM-OLD1-0000', 'Rana', 'Maya', 100, 100, now() - interval '1 day'),
  ('SIARAM-GOOD-0000', 'Rana', 'Maya', 100, 100, now() + interval '3 months'),
  ('SIARAM-VOID-0000', 'Rana', 'Maya', 100, 100, now() + interval '3 months');
update gift_vouchers set status = 'void' where code = 'SIARAM-VOID-0000';

select pg_temp.expect_error($$select check_voucher('SIARAM-OLD1-0000')$$, 'expired on');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]','{"voucher_code":"SIARAM-OLD1-0000"}'))$$,
  'expired on');
select pg_temp.expect_error($$select check_voucher('SIARAM-VOID-0000')$$, 'not valid');
select pg_temp.expect_error($$select check_voucher('NOPE')$$, 'not valid');
select pg_temp.check((select (check_voucher(' siaram-good-0000 ')->>'balance')::numeric = 100),
  'voucher lookup ignores case and spaces');

select pg_temp.check((select (r->>'total')::numeric = 0 and (r->>'voucher_amount')::numeric = 85
                             and (r->>'delivery_fee')::numeric = 5
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
                                                '{"voucher_code":"siaram-good-0000"}'))) t(r)),
  'voucher covers the jewellery (85 of 100 used) but not the courier fee');
select pg_temp.check((select balance = 15 from gift_vouchers where code = 'SIARAM-GOOD-0000'),
  'voucher keeps the 15 left as balance');
select pg_temp.check((select (r->>'total')::numeric = 70 and (r->>'voucher_amount')::numeric = 15
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
                                                '{"voucher_code":"SIARAM-GOOD-0000"}'))) t(r)),
  'remaining balance is used on the next order');
select pg_temp.expect_error($$select check_voucher('SIARAM-GOOD-0000')$$, 'fully used');

select pg_temp.check((select array_agg(reference order by reference) = array['S017','S018','S019','S020','S021','S022']
                        from orders),
  'each order takes the next SO number');

select issue_gift_voucher('Lea', 'Nour', 150, ' Lea@Example.com ', '+961 71 234 567') as new_code \gset
select pg_temp.check((select code ~ '^GV0001-[A-HJ-NP-Z2-9]{6}$' and balance = 150
                             and recipient_email = 'lea@example.com' and recipient_phone = '+961 71 234 567'
                             and expires_at::date = (now() + interval '6 months')::date
                        from gift_vouchers where code = :'new_code'),
  'issue_gift_voucher creates a 6-month voucher for a named recipient, starting at GV0001-XXXXXX');
select pg_temp.expect_error($$select issue_gift_voucher('Lea', 'Nour', 50, 'lea@example.com')$$, 'start at \$100');
select pg_temp.expect_error($$select issue_gift_voucher('Lea', 'Nour', 150)$$, 'email or phone number');
select pg_temp.check((select (check_voucher(lower(replace(:'new_code', '-', ' ')), 'LEA@example.com')->>'balance')::numeric = 150),
  'voucher lookup works without the dash, for the recipient''s email');
select pg_temp.check((select (check_voucher(:'new_code', 'someone@else.com', '71234567')->>'balance')::numeric = 150),
  'the recipient''s phone number also works, written differently');
select pg_temp.expect_error(format('select check_voucher(%L, %L, %L)', :'new_code', 'someone@else.com', '70 000 000'),
  'only be used by its recipient');
select pg_temp.expect_error(format('select check_voucher(%L)', :'new_code'), 'only be used by its recipient');
select pg_temp.expect_error(format($$select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
  jsonb_build_object('voucher_code', %L)))$$, :'new_code'), 'only be used by its recipient');
select pg_temp.check((select (r->>'voucher_amount')::numeric = 85
    from (select place_order(pg_temp.order_json('Beirut','[{"slug":"crescent-moon-ring","quantity":1,"size":"EU 54"}]',
      jsonb_build_object('voucher_code', :'new_code', 'email', 'lea@example.com', 'customer_name', 'Lea')))) t(r)),
  'the recipient can pay with the voucher');
select pg_temp.check((select issue_gift_voucher('Lea', 'Nour', 100, null, '70000000') like 'GV0002-%'), 'the next voucher is GV0002');
select pg_temp.expect_error($$select check_voucher('GV0001')$$, 'not valid');

-- ---------------------------------------------------------------- addresses
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into addresses (recipient_name, phone, governorate, city, street, is_default)
  values ('Rana', '1', 'Beirut', 'Achrafieh', 'St 1', true);
insert into addresses (recipient_name, phone, governorate, city, street, is_default)
  values ('Rana', '1', 'Mount Lebanon', 'Jounieh', 'St 2', true);
select pg_temp.check((select count(*) = 1 and min(city) = 'Jounieh' from addresses where is_default),
  'only one preferred address at a time');
insert into wishlist (product_slug) values ('v-bird-necklace'), ('horseshoe-ring');
select pg_temp.check((select count(*) = 2 from wishlist), 'customer can add to their wishlist');
select pg_temp.check((select count(*) = 1 from orders), 'customer sees only their own orders');
update profiles set phone = '+961 70 111 111';
select pg_temp.expect_error($$update profiles set date_of_birth = '2015-01-01'$$, '18 or older');
update profiles set date_of_birth = '1994-06-01';
select pg_temp.expect_error($$update profiles set age_confirmed = false$$, 'permission denied');
select pg_temp.expect_error($$select place_order('{}'::jsonb)$$, 'permission denied');
select pg_temp.expect_error($$select * from gift_vouchers$$, 'permission denied');
select pg_temp.expect_error($$update products set price = 1$$, 'permission denied');
select pg_temp.expect_error($$insert into orders (reference, customer_name, email, phone, governorate, city, street, subtotal, total, age_confirmed)
  values ('X','a','b','c','Beirut','d','e',0,0,true)$$, 'permission denied');

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check((select count(*) = 0 from addresses) and (select count(*) = 0 from wishlist)
                     and (select count(*) = 0 from orders) and (select count(*) = 1 from profiles),
  'another customer cannot see Rana''s addresses, wishlist or orders');
select pg_temp.expect_error($$insert into wishlist (user_id, product_slug) values ('00000000-0000-0000-0000-00000000000a', 'v-bird-necklace')$$,
  'row-level security');
reset role;

set role anon;
reset request.jwt.claim.sub;
select pg_temp.check((select count(*) = 36 from products), 'visitors can read the catalogue');
select pg_temp.check((select count(*) = 0 from profiles), 'visitors cannot read profiles');
select pg_temp.expect_error($$select touch_activity()$$, 'permission denied');
reset role;

-- ---------------------------------------------------------------- inactivity
update auth.users set last_sign_in_at = null;
update profiles set last_active_at = now() - interval '13 months' where first_name = 'Rana';
update profiles set last_active_at = now() - interval '25 months' where first_name = 'Maya';
select pg_temp.check((select array_agg(action order by first_name) = '{deletion_notice,reminder}' from inactivity_due()),
  '12 months inactive -> reminder; 24 months -> deletion notice');
select mark_inactivity_email(user_id, action) from inactivity_due();
select pg_temp.check((select count(*) = 0 from inactivity_due()), 'each email is sent only once');

update profiles set deletion_notice_at = now() - interval '31 days' where first_name = 'Maya';
select pg_temp.check((select action = 'delete' and first_name = 'Maya' from inactivity_due()),
  'account is due for deletion 30 days after the notice');

update auth.users set last_sign_in_at = now() where email = 'maya@example.com';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select touch_activity();
reset role;
select pg_temp.check((select count(*) = 0 from inactivity_due()), 'activity cancels the deletion');

update profiles set last_active_at = now() - interval '13 months' where first_name = 'Maya';
update auth.users set last_sign_in_at = now() - interval '13 months' where email = 'maya@example.com';
select pg_temp.check((select action = 'reminder' from inactivity_due() where first_name = 'Maya'),
  'reminders start again after the customer comes back and goes quiet');

-- Backup download for the finance workbook.
select pg_temp.check((select json_array_length(sales_export(null, null)) = (select count(*) from orders where status <> 'cancelled')),
  'the workbook download lists every order that is not cancelled');
select pg_temp.check((select json_array_length(sales_export((now() at time zone 'Asia/Beirut')::date + 1, null)) = 0
                         and json_array_length((sales_export(null, null))->0->'items') >= 1),
  'the workbook download respects the date range and includes the pieces');
select pg_temp.check(not has_function_privilege('anon', 'public.sales_export(date, date)', 'execute')
                     and not has_function_privilege('authenticated', 'public.sales_export(date, date)', 'execute'),
  'only the server can read the workbook download');

-- "On its way" email: the trigger is quiet locally (no functions_url, no pg_net); the claim works once.
update orders set status = 'dispatched', tracking_number = 'WAK-1' where reference = 'S017';
select pg_temp.check((select status = 'dispatched' and dispatched_email_at is null from orders where reference = 'S017'),
  'marking an order dispatched works even where the email cannot be sent');
select pg_temp.check((select claim_dispatch_email(id) from orders where reference = 'S017')
                     and not (select claim_dispatch_email(id) from orders where reference = 'S017')
                     and not (select claim_dispatch_email(id) from orders where reference = 'S018'),
  'the "on its way" email is claimed once, and only for dispatched orders');
select pg_temp.check((select order_summary(id)->>'tracking_number' = 'WAK-1' from orders where reference = 'S017'),
  'the order summary includes the tracking number');
update private.cron set functions_url = 'https://example.invalid/functions/v1' where id = 1;
update orders set status = 'dispatched' where reference = 'S018';
update private.cron set functions_url = null where id = 1;
select pg_temp.check((select status = 'dispatched' from orders where reference = 'S018'),
  'the trigger does not get in the way when the network add-on is missing');
select pg_temp.check(not has_function_privilege('anon', 'public.claim_dispatch_email(uuid, boolean)', 'execute'),
  'only the server can claim the email');

-- Deleting an account keeps the order record without the link to the account.
delete from auth.users where email = 'rana@example.com';
select pg_temp.check((select count(*) = 0 from profiles where first_name = 'Rana')
                     and (select count(*) = 0 from addresses) and (select count(*) = 0 from wishlist)
                     and (select count(*) = 7 from orders) and (select count(*) = 0 from orders where user_id is not null),
  'deleting an account removes profile, addresses and wishlist but keeps orders');

-- Stock: an in-stock piece is taken off; once gone, the next one is made to order; cancelling puts it back.
update stock set quantity = 1 where product_slug = 'sun-necklace' and metal = 'yellow' and size = '';
select place_order(pg_temp.order_json('Beirut','[{"slug":"sun-necklace","quantity":1}]')) ->> 'reference' as stock_ref1 \gset
select place_order(pg_temp.order_json('Beirut','[{"slug":"sun-necklace","quantity":1}]')) ->> 'reference' as stock_ref2 \gset
select pg_temp.check((select bool_and(not made_to_order) from order_items i join orders o on o.id = i.order_id where o.reference = :'stock_ref1')
                     and (select bool_and(made_to_order) from order_items i join orders o on o.id = i.order_id where o.reference = :'stock_ref2')
                     and (select quantity = 0 from stock where product_slug = 'sun-necklace' and metal = 'yellow' and size = ''),
  'an order takes the piece in stock; the next order of it is made to order');
select pg_temp.check((select (order_summary(id)->'items'->0->>'made_to_order')::boolean from orders where reference = :'stock_ref2'),
  'the order summary says which pieces are made to order');
-- A different stone or pearl is always made to order, never taken from stock, and is its own line.
update stock set quantity = 5 where product_slug = 'qamar-ring' and metal = 'yellow' and size = 'EU 55';
select place_order(pg_temp.order_json('Beirut','[{"slug":"qamar-ring","quantity":1,"size":"EU 55","stone":"Black zircon"},
  {"slug":"qamar-ring","quantity":1,"size":"EU 55"}]')) ->> 'reference' as stone_ref \gset
select pg_temp.check((select array_agg(stone || '/' || made_to_order order by stone) = array['/false', 'black zircon/true']
                        from order_items i join orders o on o.id = i.order_id where o.reference = :'stone_ref')
                     and (select quantity = 4 from stock where product_slug = 'qamar-ring' and metal = 'yellow' and size = 'EU 55')
                     and (select order_summary(id)->'items' @> '[{"stone":"black zircon","made_to_order":true}]'::jsonb
                            from orders where reference = :'stone_ref'),
  'a different stone is made to order and does not take stock; the same piece as shown still ships from stock');
select place_order(pg_temp.order_json('Beirut','[{"slug":"sun-necklace","quantity":1,"stone":"Emerald, pink freshwater pearls"}]')) ->> 'reference' as stone_ref2 \gset
select pg_temp.check((select stone = 'emerald, pink freshwater pearls' and made_to_order from order_items i join orders o on o.id = i.order_id
                       where o.reference = :'stone_ref2'),
  'a gemstone and a pearl colour can be chosen together');
update orders set status = 'cancelled' where reference = :'stone_ref2';
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"qamar-ring","quantity":1,"size":"EU 55","stone":"ruby, ruby, ruby"}]'))$$,
  'Please choose the stone or pearl');
select pg_temp.expect_error($$select place_order(pg_temp.order_json('Beirut','[{"slug":"qamar-ring","quantity":1,"size":"EU 55","stone":"diamond"}]'))$$,
  'Please choose the stone or pearl');  -- only the stones and pearls offered can be chosen
update orders set status = 'cancelled' where reference = :'stone_ref';
update stock set quantity = 1 where product_slug = 'qamar-ring' and metal = 'yellow' and size = 'EU 55';
select pg_temp.check(not exists (select 1 from available_stock() where product_slug = 'sun-necklace'),
  'a sold-out piece is not shown as in stock');
update orders set status = 'cancelled' where reference = :'stock_ref2';
select pg_temp.check((select quantity = 0 from stock where product_slug = 'sun-necklace' and size = ''),
  'cancelling a made-to-order line does not add stock');
update orders set status = 'cancelled' where reference = :'stock_ref1';
select pg_temp.check((select quantity = 1 from stock where product_slug = 'sun-necklace' and size = '')
                     and exists (select 1 from available_stock() where product_slug = 'sun-necklace' and metal = 'yellow'),
  'cancelling an order puts its in-stock piece back');
select pg_temp.check((select count(*) = 0 from available_stock() where metal <> 'yellow')
                     and exists (select 1 from available_stock() where product_slug = 'qamar-ring' and size = 'EU 55'),
  'the starting stock is yellow gold, with rings in the sizes made');
select pg_temp.check((select quantity = 1 from available_stock() where product_slug = 'qamar-ring' and size = 'EU 55'),
  'the website is told how many are in stock, so it can say made to order before an order asks for more');
select pg_temp.check(has_function_privilege('anon', 'public.available_stock()', 'execute')
                     and not has_table_privilege('anon', 'public.stock', 'select'),
  'visitors can see what is in stock, but not the stock table itself');

-- Newsletter: sign-up with consent, no duplicates, unsubscribed people can sign up again themselves.
select subscribe_newsletter(' Nour@Example.com ', 'index.html') as nl_first \gset
select subscribe_newsletter('nour@example.com', 'shop.html') as nl_second \gset
select pg_temp.check(:'nl_first' = 'subscribed' and :'nl_second' = 'already'
                     and (select count(*) = 1 from newsletter_subscribers where email = 'nour@example.com')
                     and (select consent_wording like 'By subscribing, you agree%' and source = 'index.html'
                            from newsletter_subscribers where email = 'nour@example.com'),
  'a footer sign-up is saved once, with the consent wording and where it came from');
select pg_temp.expect_error($$select subscribe_newsletter('not-an-email')$$, 'valid email address');
update newsletter_subscribers set status = 'unsubscribed' where email = 'nour@example.com';
select pg_temp.check((select unsubscribed_at is not null from newsletter_subscribers where email = 'nour@example.com')
                     and (select count(*) = 2 from newsletter_events where email = 'nour@example.com'),
  'unsubscribing is dated and recorded');
select subscribe_newsletter('nour@example.com', 'about.html') as nl_again \gset
select pg_temp.check(:'nl_again' = 'subscribed'
                     and (select status = 'subscribed' and unsubscribed_at is null from newsletter_subscribers where email = 'nour@example.com'),
  'someone who unsubscribed can sign up again themselves');
select pg_temp.check(has_function_privilege('anon', 'public.subscribe_newsletter(text, text)', 'execute')
                     and not has_table_privilege('anon', 'public.newsletter_subscribers', 'select'),
  'visitors can sign up but cannot read the list');
select pg_temp.check(not exists (select 1 from newsletter_subscribers where email in (select email from orders)),
  'placing an order does not subscribe anyone');

-- Custom-piece requests get CR numbers and keep their choices.
select save_custom_request('{"name":"Rana","email":"Rana@Example.com","phone":"70","piece":"Ring",
    "gold":"Rose gold","stones":["Emerald","Diamond"],"description":"An emerald ring","occasion":"2026-12-24"}'::jsonb)->>'reference' as cr_ref \gset
select pg_temp.check(:'cr_ref' = 'CR001'
                     and (select stones = array['Emerald','Diamond'] and email = 'rana@example.com' and occasion = '2026-12-24'
                            from custom_requests where reference = 'CR001'),
  'a custom request is saved with its choices and a CR number');
select save_custom_request('{"name":"Nour","email":"nour@example.com","phone":"","piece":"Not sure yet","gold":"",
    "description":"A gift","preferred_contact":"Email","guidance":true}'::jsonb)->>'reference' as cr_simple \gset
select pg_temp.check((select guidance and gold is null and phone is null from custom_requests where reference = :'cr_simple'),
  'the simple custom request needs no gold or phone (email reply) and keeps the guidance flag');
select save_custom_request('{"name":"Nour","email":"nour@example.com","piece":"Ring","description":"A ring","preferred_contact":"Email",
    "guidance":true,"call_requested":true,"call_date":"2030-01-07","call_time":"10:30","call_note":"Mornings"}'::jsonb)->>'reference' as cr_call \gset
select pg_temp.check((select call_date = '2030-01-07' and call_time = '10:30' and call_note = 'Mornings' from custom_requests where reference = :'cr_call'),
  'a requested guidance call keeps its day and time');
select pg_temp.expect_error($$select save_custom_request('{"name":"Rana","email":"x","phone":"70","piece":"Ring","gold":"Rose gold","description":"x"}')$$,
  'valid email address');
select pg_temp.check(not has_function_privilege('anon', 'public.save_custom_request(jsonb)', 'execute')
                     and not has_table_privilege('anon', 'public.custom_requests', 'select'),
  'only the server can save or read custom requests');

-- Return and repair requests get RR numbers.
select save_service_request('{"kind":"Repair","order_ref":" s017 ","piece":"Horse Shoe Ring","problem":"A stone fell out",
    "cause":"Noticed it after washing my hands","name":"Rana","email":"Rana@Example.com","phone":"70",
    "files":["ring.jpg"]}'::jsonb)->>'reference' as rr_ref \gset
select pg_temp.check(:'rr_ref' = 'RR001'
                     and (select order_ref = 'S017' and kind = 'Repair' and files = array['ring.jpg'] and email = 'rana@example.com'
                            from service_requests where reference = 'RR001'),
  'a return or repair request is saved with an RR number');
select pg_temp.expect_error($$select save_service_request('{"kind":"Repair","order_ref":"S017","piece":"Ring","problem":"x","name":"Rana","email":"rana@example.com","phone":"70"}')$$,
  'cause field');
select pg_temp.expect_error($$select save_service_request('{"kind":"Melt it","order_ref":"S017","piece":"Ring","problem":"x","cause":"y","name":"Rana","email":"rana@example.com","phone":"70"}')$$,
  'service_requests_kind_check');
select pg_temp.check(not has_function_privilege('anon', 'public.save_service_request(jsonb)', 'execute')
                     and not has_table_privilege('anon', 'public.service_requests', 'select'),
  'only the server can save or read return and repair requests');

-- Gift voucher orders get VR numbers.
select save_voucher_request('{"amount":150,"recipient_name":"Maya","recipient_phone":"+961 71 000 000","send_to":"recipient",
    "name":"Rana","email":"Rana@Example.com","phone":"70"}'::jsonb)->>'reference' as vr_ref \gset
select pg_temp.check(:'vr_ref' = 'VR001'
                     and (select amount = 150 and recipient_email is null and email = 'rana@example.com' and status = 'new'
                            from voucher_requests where reference = 'VR001'),
  'a gift voucher order is saved with a VR number');
select pg_temp.expect_error($$select save_voucher_request('{"amount":50,"recipient_name":"Maya","recipient_phone":"1","send_to":"recipient","name":"Rana","email":"r@example.com","phone":"70"}')$$,
  'start at');
select pg_temp.expect_error($$select save_voucher_request('{"amount":150,"recipient_name":"Maya","send_to":"recipient","name":"Rana","email":"r@example.com","phone":"70"}')$$,
  'recipient''s email or WhatsApp');
select pg_temp.check(not has_function_privilege('anon', 'public.save_voucher_request(jsonb)', 'execute')
                     and not has_table_privilege('anon', 'public.voucher_requests', 'select'),
  'only the server can save or read gift voucher orders');

-- Marking a voucher order paid creates the voucher; it is emailed once, and not before its send date.
update voucher_requests set status = 'paid' where reference = 'VR001';
select pg_temp.check((select q.voucher_code like 'GV%' and v.amount = 150 and v.recipient_name = 'Maya' and v.purchaser_name = 'Rana'
                             and v.recipient_phone = '+961 71 000 000'
                        from voucher_requests q join gift_vouchers v on v.code = q.voucher_code where q.reference = 'VR001'),
  'marking a voucher order paid creates the voucher');
select id as vr_id from voucher_requests where reference = 'VR001' \gset
select pg_temp.check(array(select vouchers_due()) = array[:'vr_id'::uuid], 'the paid voucher is due to be sent');
select claim_voucher_email(:'vr_id')->>'voucher_code' as claimed_code \gset
select claim_voucher_email(:'vr_id') is null as second_claim_empty \gset
select pg_temp.check(:'claimed_code' like 'GV%' and :'second_claim_empty'::boolean
                     and (select status from voucher_requests where id = :'vr_id') = 'issued',
  'a paid voucher is claimed for emailing once, then marked issued');
select save_voucher_request('{"amount":200,"recipient_name":"Lea","recipient_email":"lea@example.com","send_to":"recipient",
    "send_on":"2099-01-01","name":"Rana","email":"rana@example.com","phone":"70"}'::jsonb)->>'reference' as vr2 \gset
update voucher_requests set status = 'paid' where reference = :'vr2';
select id as vr2_id from voucher_requests where reference = :'vr2' \gset
select pg_temp.check(claim_voucher_email(:'vr2_id') is null and not exists (select 1 from vouchers_due() d where d = :'vr2_id'::uuid),
  'a voucher with a later send date waits until that day');
select pg_temp.check(not has_function_privilege('anon', 'public.claim_voucher_email(uuid, boolean)', 'execute'),
  'only the server can send vouchers');

-- Sales recorded by the owner: next S number, sales channel, agreed price, stock taken off.
insert into stock (product_slug, metal, size, quantity) values ('horseshoe-necklace', 'rose', '', 1)
  on conflict (product_slug, metal, size) do update set quantity = 1;
select record_sale('{"channel":"Instagram","customer_name":"Nour","payment_method":"card","sale_date":"2026-10-30","address":"Hamra, Beirut",
    "items":[{"slug":"horseshoe-necklace","metal":"rose","quantity":1,"unit_price":450,"from_stock":true}]}'::jsonb)->>'reference' as rs_ref \gset
select pg_temp.check((select channel = 'Instagram' and payment_method = 'card' and status = 'delivered' and total = 450
                             and (created_at at time zone 'Asia/Beirut')::date = '2026-10-30'
                        from orders where reference = :'rs_ref')
                     and (select quantity = 0 from stock where product_slug = 'horseshoe-necklace' and metal = 'rose' and size = ''),
  'a recorded sale gets an order number, its channel and agreed price, and comes off stock');
select pg_temp.expect_error($$select record_sale('{"channel":"In person","customer_name":"Lea","payment_method":"cash",
    "items":[{"slug":"horseshoe-necklace","metal":"rose","quantity":1,"from_stock":true}]}')$$, 'not in stock');
select record_sale('{"channel":"In person","customer_name":"Lea","payment_method":"whish",
    "items":[{"slug":"horseshoe-necklace","metal":"rose","quantity":1,"from_stock":false}]}'::jsonb)->>'status' as rs_status \gset
select pg_temp.check(:'rs_status' = 'preparing', 'a piece sold to be made is marked as being prepared, at the listed price');
select pg_temp.expect_error($$select record_sale('{"channel":"Website","customer_name":"Lea","payment_method":"cash","items":[{"slug":"horseshoe-necklace"}]}')$$,
  'where the sale was made');
select pg_temp.expect_error($$select record_sale('{"channel":"In person","customer_name":"Lea","payment_method":"cash","sale_date":"2999-01-01","items":[{"slug":"horseshoe-necklace"}]}')$$,
  'future');
select pg_temp.check((select (sales_export(null, null)::jsonb @> jsonb_build_array(jsonb_build_object('reference', :'rs_ref', 'channel', 'Instagram')))),
  'recorded sales appear in the workbook download with their channel');
-- A discount on a recorded sale: 10% off $520 is recorded as $468, and the workbook gets the percentage.
select record_sale('{"channel":"WhatsApp","customer_name":"Rita","payment_method":"cash","discount_percent":10,
    "items":[{"slug":"horseshoe-necklace","metal":"rose","quantity":1,"unit_price":520,"from_stock":false}]}'::jsonb)->>'reference' as rs_disc \gset
select pg_temp.check((select subtotal = 520 and discount_percent = 10 and discount_amount = 52 and total = 468
                        from orders where reference = :'rs_disc'),
  'a 10% discount on $520 records $468');
select pg_temp.check((select (workbook_orders()::jsonb @> jsonb_build_array(jsonb_build_object('reference', :'rs_disc', 'discount_percent', 10)))
                             and (sales_export(null, null)::jsonb @> jsonb_build_array(jsonb_build_object('reference', :'rs_disc', 'discount_percent', 10)))),
  'the workbook sync and download get the discount');
select pg_temp.expect_error($$select record_sale('{"channel":"In person","customer_name":"Lea","payment_method":"cash","discount_percent":150,
    "items":[{"slug":"horseshoe-necklace","metal":"rose","quantity":1,"from_stock":false}]}')$$, 'between 0% and 100%');
select pg_temp.check(not has_function_privilege('anon', 'public.record_sale(jsonb)', 'execute')
                     and not has_function_privilege('authenticated', 'public.record_sale(jsonb)', 'execute'),
  'only the server can record sales');
-- A sale sent with the courier: booked as a delivery ('ready' books Wakilni), the area's fee, and what the driver collects.
insert into stock (product_slug, metal, size, quantity) values ('horseshoe-necklace', 'white', '', 2)
  on conflict (product_slug, metal, size) do update set quantity = 2;
select pg_temp.expect_error($$select record_sale('{"channel":"In person","customer_name":"Lea","payment_method":"cash","handover":"courier",
    "items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1}]}')$$, 'made in person is handed over');
select pg_temp.expect_error($$select record_sale('{"channel":"Instagram","customer_name":"Lea","payment_method":"whish","handover":"courier",
    "courier_collects":true,"items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1}]}')$$, 'paid in cash');
select pg_temp.expect_error($$select record_sale('{"channel":"Instagram","customer_name":"Lea","phone":"+961 3 000 000","payment_method":"cash",
    "handover":"courier","governorate":"Beirut","street":"Hamra St","items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1}]}')$$,
  'town or area');
select pg_temp.expect_error($$select record_sale('{"channel":"Instagram","customer_name":"Lea","phone":"+961 3 000 000","payment_method":"cash",
    "handover":"courier","governorate":"South","city":"Tyre","street":"Main St","items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1}]}')$$,
  'governorate the courier delivers to');
select record_sale('{"channel":"Instagram","customer_name":"Nour","phone":"+961 3 444 555","payment_method":"cash","handover":"courier",
    "courier_collects":true,"governorate":"Beirut","city":"Achrafieh","street":"Sursock St, Building 4","floor":"2",
    "items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1,"unit_price":500}]}'::jsonb) as rs_courier \gset
select pg_temp.check((:'rs_courier'::jsonb)->>'status' = 'ready' and (:'rs_courier'::jsonb)->>'fulfilment' = 'delivery'
                     and ((:'rs_courier'::jsonb)->>'courier_collect')::numeric = 500
                     and ((:'rs_courier'::jsonb)->>'delivery_fee')::numeric = (select delivery_fee from delivery_areas where governorate = 'Beirut')
                     and (select city = 'Achrafieh' and floor = '2' and governorate = 'Beirut' from orders where reference = (:'rs_courier'::jsonb)->>'reference')
                     and claim_courier_booking((select id from orders where reference = (:'rs_courier'::jsonb)->>'reference')),
  'a sale sent with the courier is ready to book, with the area''s fee and the total for the driver to collect');
select record_sale('{"channel":"WhatsApp","customer_name":"Nour","phone":"+961 3 444 555","payment_method":"whish","handover":"courier",
    "governorate":"Beirut","city":"Achrafieh","street":"Sursock St",
    "items":[{"slug":"horseshoe-necklace","metal":"white","quantity":1,"unit_price":500}]}'::jsonb)->>'courier_collect' as rs_paid \gset
select pg_temp.check(:'rs_paid'::numeric = 0, 'a sale already paid is sent with nothing to collect but the delivery fee');

-- Custom orders: recorded with the deposit (CO number), then delivered with the rest, which makes them a sale.
select record_custom_order('{"channel":"In person","customer_name":"Hiba Saad","phone":"+961 3 111 222","email":"Hiba@Example.com",
    "piece_type":"Necklace","description":"Initial H pendant","agreed_price":800,"deposit":400,"payment_method":"cash",
    "estimated_cost":350,"order_date":"2026-12-01"}'::jsonb) as co \gset
select pg_temp.check((:'co'::jsonb)->>'reference' = 'CO005' and ((:'co'::jsonb)->>'still_to_pay')::numeric = 400
                     and (:'co'::jsonb)->>'status' = 'In Production' and (:'co'::jsonb)->>'email' = 'hiba@example.com',
  'a custom order gets the next CO number after the workbook''s CO004, with what is still to pay');
select pg_temp.expect_error($$select record_custom_order('{"channel":"In person","customer_name":"Lea","piece_type":"Ring",
    "description":"x","agreed_price":300,"deposit":500,"payment_method":"cash"}')$$, 'must be between');
select pg_temp.expect_error($$select record_custom_order('{"channel":"In person","customer_name":"Lea","piece_type":"Crown",
    "description":"x","agreed_price":300,"payment_method":"cash"}')$$, 'type of piece');
select pg_temp.check((set_custom_order_status('co005', 'Ready'))->>'status' = 'Ready', 'the owner can mark a custom order ready');
select pg_temp.expect_error($$select deliver_custom_order('{"reference":"CO005","final_payment":300,"final_payment_method":"cash"}')$$,
  'The rest to pay is .400');
select (select next_order_number from store_settings where id = 1) as next_s \gset
select deliver_custom_order('{"reference":"CO005","final_payment":400,"final_payment_method":"whish","supplier":"Raffos",
    "supplier_cost":360}'::jsonb) as delivered \gset
select pg_temp.check((:'delivered'::jsonb)->>'reference' = 'S' || lpad(:'next_s', 3, '0')
                     and ((:'delivered'::jsonb)->>'total')::numeric = 800
                     and (:'delivered'::jsonb)->'items'->0->>'name' = 'Custom necklace: Initial H pendant'
                     and (select status = 'Delivered' and final_payment = 400 and supplier_cost = 360 and order_id is not null
                            from custom_orders where reference = 'CO005')
                     and (select status = 'delivered' and channel = 'In person' and payment_method = 'whish'
                            from orders where id = (select order_id from custom_orders where reference = 'CO005')),
  'delivery makes the custom order a sale with the next S number, paid in full');
select pg_temp.expect_error($$select deliver_custom_order('{"reference":"CO005","final_payment":0}')$$, 'already delivered');
select pg_temp.expect_error($$select set_custom_order_status('CO005', 'Cancelled')$$, 'already delivered, cancelled');
select pg_temp.check((select x->>'custom_ref' is null and x->'items'->0->>'sku' is null
                        from json_array_elements(workbook_orders()) x
                       where x->>'reference' = (:'delivered'::jsonb)->>'reference'),
  'before the workbook gives it a SKU, the sale waits for one');
select custom_orders_synced(jsonb_build_array(jsonb_build_object('id', id, 'sku', 'CNK-04', 'workbook_ref', 'CO005',
         'batch_added', true, 'updated_at', updated_at)), 7)
  from custom_orders where reference = 'CO005';
select pg_temp.check((select sku = 'CNK-04' and workbook_ref = 'CO005' and batch_added and not workbook_dirty
                        from custom_orders where reference = 'CO005')
                     and (select x->>'custom_ref' = 'CO005' and x->'items'->0->>'sku' = 'CNK-04'
                            from json_array_elements(workbook_orders()) x
                           where x->>'reference' = (:'delivered'::jsonb)->>'reference')
                     and (select next_custom_order_number = 7 from store_settings where id = 1)
                     and not exists (select 1 from jsonb_array_elements(workbook_custom_orders()) x where x->>'reference' = 'CO005'),
  'the workbook''s SKU and CO number are kept, the sale row gets them, and numbering follows the workbook');
select record_custom_order('{"channel":"WhatsApp","customer_name":"Lea","piece_type":"Ring","description":"Emerald ring",
    "agreed_price":600,"deposit":0,"payment_method":"cash"}'::jsonb)->>'reference' as co2 \gset
select pg_temp.check(:'co2' = 'CO007' and (set_custom_order_status(:'co2', 'Cancelled'))->>'status' = 'Cancelled'
                     and jsonb_array_length(owner_custom_orders()) >= 2,
  'a custom order can be cancelled, and the owner''s list shows recent ones');
-- A custom order sent with the courier: it stays Ready with its sale until Wakilni delivers it, then becomes Delivered.
select record_custom_order('{"channel":"Instagram","customer_name":"Maya","phone":"+961 70 123 456","piece_type":"Bracelet",
    "description":"Name bracelet","agreed_price":600,"deposit":300,"payment_method":"whish","handover":"Courier",
    "governorate":"Mount Lebanon","city":"Jounieh","address":"Main road"}'::jsonb)->>'reference' as co3 \gset
select pg_temp.check((select handover = 'Courier' and city = 'Jounieh' and address = 'Main road' from custom_orders where reference = :'co3'),
  'a custom order remembers that it is to be sent with the courier, and where');
select pg_temp.expect_error(format($$select deliver_custom_order('{"reference":"%s","final_payment":300,"handover":"courier",
    "courier_collects":true,"governorate":"Mount Lebanon","street":"Main road"}')$$, :'co3'), 'town or area');
select deliver_custom_order(jsonb_build_object('reference', :'co3', 'final_payment', 300, 'handover', 'courier', 'courier_collects', true,
    'governorate', 'Mount Lebanon', 'city', 'Jounieh', 'street', 'Main road, Building 2', 'supplier_cost', 250)) as co3_sent \gset
select pg_temp.check((:'co3_sent'::jsonb)->>'status' = 'ready' and ((:'co3_sent'::jsonb)->>'courier_collect')::numeric = 300
                     and (select status = 'Ready' and delivered_on is null and order_id is not null and final_payment_method = 'cash'
                                 and address = 'Main road, Building 2' from custom_orders where reference = :'co3')
                     and (select payment_method = 'cash' and phone = '+961 70 123 456' from orders where reference = (:'co3_sent'::jsonb)->>'reference')
                     and (select (x->>'still_to_pay')::numeric = 0 and x->>'order_status' = 'ready'
                            from jsonb_array_elements(owner_custom_orders()) x where x->>'reference' = :'co3'),
  'sending a custom order with the courier makes its sale, ready to book, with the rest for the driver to collect');
select pg_temp.expect_error(format($$select set_custom_order_status('%s', 'In Production')$$, :'co3'), 'with the courier');
select pg_temp.expect_error(format($$select deliver_custom_order('{"reference":"%s","final_payment":300,"final_payment_method":"cash"}')$$, :'co3'),
  'already with the courier');
update orders set status = 'cancelled' where reference = (:'co3_sent'::jsonb)->>'reference';
select pg_temp.check((select status = 'Ready' and order_id is null and final_payment is null from custom_orders where reference = :'co3'),
  'if its sale is cancelled, the custom order is back to Ready without a sale');
select deliver_custom_order(jsonb_build_object('reference', :'co3', 'final_payment', 300, 'final_payment_method', 'whish', 'handover', 'courier',
    'governorate', 'Mount Lebanon', 'city', 'Jounieh', 'street', 'Main road')) as co3_again \gset
update orders set status = 'delivered' where reference = (:'co3_again'::jsonb)->>'reference';
select pg_temp.check(((:'co3_again'::jsonb)->>'courier_collect')::numeric = 0
                     and (select status = 'Delivered' and delivered_on = (now() at time zone 'Asia/Beirut')::date and workbook_dirty
                            from custom_orders where reference = :'co3'),
  'once Wakilni delivers it, the custom order is Delivered that day');
select pg_temp.check(not has_function_privilege('anon', 'public.record_custom_order(jsonb)', 'execute')
                     and not has_function_privilege('authenticated', 'public.deliver_custom_order(jsonb)', 'execute')
                     and not has_table_privilege('authenticated', 'public.custom_orders', 'select'),
  'only the server can record or read custom orders');

-- The stock table shows each piece's name and code, and the length of pieces without a size.
select pg_temp.check((select piece = 'Fortune Necklace (NK-01)' and length = '40 cm chain + 6 cm drop chain'
                        from stock where product_slug = 'horseshoe-necklace' and metal = 'yellow' and size = '')
                     and (select piece like 'Midnight Horseshoe Bracelet%' from stock where product_slug = 'horseshoe-bracelet' and size = '15–17 cm')
                     and exists (select 1 from stock where product_slug = 'v-pendant-necklace')
                     and exists (select 1 from stock where product_slug = 'crescent-moon-ring' and size = 'EU 54'),
  'every piece is listed in the stock table with its name, code and length');

\o

-- newsletter unsubscribe links
reset role;
select subscribe_newsletter('unsub@example.com', 'test');
select newsletter_token('unsub@example.com') as unsub_token \gset
select unsubscribe_newsletter(:'unsub_token'::uuid) as unsub_email \gset
select pg_temp.check(:'unsub_email' = 'unsub@example.com'
                     and (select status = 'unsubscribed' from newsletter_subscribers where email = 'unsub@example.com')
                     and exists (select 1 from newsletter_events where email = 'unsub@example.com' and action = 'unsubscribed' and source = 'unsubscribe link'),
  'the unsubscribe link removes the subscriber and records it');
select pg_temp.check(unsubscribe_newsletter(gen_random_uuid()) is null, 'an unknown unsubscribe token does nothing');
select pg_temp.check(not has_function_privilege('anon', 'public.unsubscribe_newsletter(uuid)', 'execute')
                     and not has_function_privilege('anon', 'public.newsletter_token(text)', 'execute'),
  'visitors cannot read or use unsubscribe tokens directly');

-- courier (Wakilni): delivery fees, booking once an order is ready, and status updates
select pg_temp.check((select delivery_fee = 5 from delivery_areas where governorate = 'Beirut')
                     and not (select accepts_orders from delivery_areas where governorate = 'Baalbek-Hermel'),
  'Wakilni''s $5 fee is set, and Baalbek-Hermel (no high-value deliveries) is closed');
update orders set status = 'preparing', courier_order_id = null, courier_booked_at = null, courier_status = null
 where reference = 'S017';
select pg_temp.check(not (select claim_courier_booking(id) from orders where reference = 'S017'),
  'an order is not booked with the courier before it is ready');
update orders set status = 'ready' where reference = 'S017';
select pg_temp.check((select claim_courier_booking(id) from orders where reference = 'S017')
                     and not (select claim_courier_booking(id) from orders where reference = 'S017'),
  'a ready order is claimed for booking once');
select record_courier_booking(id, null, null, null, 'Area not found') from orders where reference = 'S017';
select pg_temp.check((select courier_error = 'Area not found' and courier_booked_at is null from orders where reference = 'S017')
                     and (select claim_courier_booking(id) from orders where reference = 'S017'),
  'a failed booking is recorded and can be tried again');
select record_courier_booking(id, 98765, 'WK1', 'https://track.wakilni.com/WK1') from orders where reference = 'S017';
select pg_temp.check((select courier_order_id = 98765 and tracking_number = 'WK1' and courier_error is null
                        from orders where reference = 'S017')
                     and (select courier_orders_open() @> jsonb_build_array(jsonb_build_object('reference', 'S017')))
                     and (select (courier_booking_details(id)->>'reference') = 'S017' from orders where reference = 'S017'),
  'a booking saves Wakilni''s order id and tracking number, and the order is followed until delivery');
select pg_temp.check((select status = 'dispatched' and courier_tracking_url = 'https://track.wakilni.com/WK1' from orders where reference = 'S017'),
  'a booked order is dispatched at once, so the customer gets the tracking link straight away');
select pg_temp.check((select (order_summary(id)->>'courier_tracking_url') = 'https://track.wakilni.com/WK1' from orders where reference = 'S017'),
  'the "on its way" email can read the tracking link');
select pg_temp.check((select (courier_status_update(id, 2, 'Confirmed')->>'order_status') = 'dispatched' from orders where reference = 'S017'),
  'a confirmed courier order stays dispatched');
select pg_temp.check((select (courier_status_update(id, 3, 'Processing')->>'order_status') = 'dispatched' from orders where reference = 'S017'),
  'once the driver has the parcel the order is dispatched');
select pg_temp.check((select status = 'dispatched' from orders where reference = 'S017'), 'the dispatched status is saved');
select pg_temp.check((select not (courier_status_update(id, 3, 'Processing')->>'changed')::boolean from orders where reference = 'S017'),
  'the same courier status twice changes nothing');
select pg_temp.check((select (courier_status_update(id, 4, 'Success, Rejected')->>'problem')::boolean from orders where reference = 'S017'),
  'a refused delivery is reported');
select pg_temp.check((select status = 'dispatched' from orders where reference = 'S017'),
  'a refused delivery is not marked delivered');
select pg_temp.check((select (courier_status_update(id, 4, 'Success')->>'order_status') = 'delivered' from orders where reference = 'S017'),
  'a successful delivery marks the order delivered');
select pg_temp.check(not has_function_privilege('anon', 'public.claim_courier_booking(uuid, boolean)', 'execute')
                     and not has_function_privilege('authenticated', 'public.courier_status_update(uuid, int, text)', 'execute')
                     and not has_function_privilege('anon', 'public.courier_booking_details(uuid)', 'execute'),
  'only the server can book or update deliveries');

-- automatic courier booking for in-stock orders
update orders set status = 'received' where reference = 'S018';
update order_items set made_to_order = true where order_id = (select id from orders where reference = 'S018');
select pg_temp.check(not auto_ready_order('S018'), 'an order with a made-to-order piece is not booked automatically');
update order_items set made_to_order = false where order_id = (select id from orders where reference = 'S018');
update orders set payment_method = 'whish' where reference = 'S018';
select pg_temp.check(not auto_ready_order('S018'), 'an order to be paid online waits for the payment, not booked automatically');
update orders set payment_method = 'cash' where reference = 'S018';
select pg_temp.check(auto_ready_order('S018') and not auto_ready_order('S018'), 'an all-in-stock order is set ready once');
select pg_temp.check((select status = 'ready' from orders where reference = 'S018'), 'the order is ready for the courier');
update orders set courier_order_id = 5, status = 'cancelled' where reference = 'S018';
select pg_temp.check((select status = 'cancelled' from orders where reference = 'S018'), 'a booked order can be cancelled (Wakilni is told by courier-cancel)');
select pg_temp.check(not has_function_privilege('anon', 'public.auto_ready_order(text)', 'execute')
                     and not has_function_privilege('anon', 'public.courier_cancel_details(uuid)', 'execute'),
  'only the server can send orders to the courier');
-- The owner's Gift Vouchers tab: mark a waiting request paid (the voucher is created) or cancelled, once only.
select save_voucher_request('{"amount":120,"recipient_name":"Lea","recipient_email":"lea@example.com","send_to":"recipient",
    "name":"Nour","email":"nour@example.com","phone":"70"}'::jsonb)->>'reference' as vr_admin \gset
select pg_temp.check((select jsonb_path_exists(owner_voucher_requests(), '$[*] ? (@.reference == $r && @.status == "new")',
                        jsonb_build_object('r', :'vr_admin'))),
  'the Gift Vouchers tab lists a new request');
select set_voucher_request_status(:'vr_admin', 'paid')->>'voucher_code' as vr_code \gset
select pg_temp.check(:'vr_code' <> '' and (select status = 'paid' and voucher_code = :'vr_code' from voucher_requests where reference = :'vr_admin'),
  'Mark as paid creates the voucher');
select pg_temp.expect_error(format('select set_voucher_request_status(%L, %L)', :'vr_admin', 'cancelled'), 'not waiting for payment');
select pg_temp.check(not has_function_privilege('anon', 'public.set_voucher_request_status(text, text)', 'execute')
                     and not has_function_privilege('authenticated', 'public.owner_voucher_requests()', 'execute'),
  'only the server can list or mark voucher requests');

-- The Google Sheets workbook copy: every numbered order including cancelled ones, one run at a time, errors kept once.
select pg_temp.check((select json_array_length(workbook_orders()) = (select count(*) from orders))
                     and workbook_orders()::jsonb @> '[{"status":"cancelled"}]'::jsonb,
  'the workbook copy sees every order, cancelled ones too (to remove their rows)');
update store_settings set workbook_sync_from = (now() at time zone 'Asia/Beirut')::date + 1;
select pg_temp.check(json_array_length(workbook_orders()) = 0, 'workbook_sync_from skips older sales');
update store_settings set workbook_sync_from = null;
select pg_temp.check(claim_workbook_sync() and not claim_workbook_sync(), 'only one workbook copy runs at a time');
select pg_temp.check(finish_workbook_sync('Sheet not shared') is null and finish_workbook_sync('Sheet not shared') = 'Sheet not shared'
                     and finish_workbook_sync('') = 'Sheet not shared' and claim_workbook_sync(),
  'the last workbook problem is remembered so it is emailed once');
select pg_temp.check(not has_function_privilege('anon', 'public.workbook_orders()', 'execute')
                     and not has_function_privilege('authenticated', 'public.claim_workbook_sync()', 'execute'),
  'only the server can read orders for the workbook');

select pg_temp.check((select order_receipt(lower(:'rs_ref')) @> jsonb_build_object('reference', :'rs_ref', 'channel', 'Instagram'))
                     and order_receipt('S999') is null,
  'a recorded sale''s receipt details can be looked up by its number');
select pg_temp.check((select street = 'Hamra, Beirut' from orders where reference = :'rs_ref'), 'a recorded sale keeps the address typed for it');
select pg_temp.check(not has_function_privilege('anon', 'public.order_receipt(text)', 'execute'), 'only the server can read receipts');

-- Zoho: connecting needs the state from Connect Zoho; the work list holds only orders with something left to do.
select zoho_begin_connect() as zstate \gset
select pg_temp.check(not zoho_finish_connect('forged', 'r', 'a', 3600, 'org', 'Siaram') and not claim_zoho_sync(),
  'Zoho is not connected with a wrong state');
select zoho_finish_connect(:'zstate', 'r', 'a', 3600, 'org', 'Siaram') as zok \gset
select pg_temp.check(:'zok'::boolean and (zoho_status()->>'connected')::boolean and zoho_credentials()->>'access_token' = 'a'
                     and (zoho_status()->>'sync_from')::date = (now() at time zone 'Asia/Beirut')::date,
  'Connect Zoho saves the connection and starts copying from that day');
select pg_temp.check(not zoho_finish_connect(:'zstate', 'r', 'a', 3600, 'org', 'Siaram'), 'the same Zoho answer cannot be used twice');
update store_settings set zoho_sync_from = '2000-01-01';
select pg_temp.check(jsonb_array_length(zoho_work()->'products') = (select count(*) from products)
                     and jsonb_array_length(zoho_work()->'orders') = (select count(*) from orders where reference is not null),
  'the first Zoho copy sees every piece and every order');
select pg_temp.check((select jsonb_path_query_first(zoho_work(), '$.products[*] ? (@.slug == "horseshoe-necklace").stock')::int
                        = (select sum(quantity) from stock where product_slug = 'horseshoe-necklace')),
  'Zoho is given the website stock of each piece');
select id as zo_id, reference as zo_ref from orders where status <> 'cancelled' and coalesce(channel, 'Website') = 'Website'
   and status <> 'delivered' and total > 0 limit 1 \gset
select zoho_save_order(:'zo_id', 'inv-1', null, null, '');
select pg_temp.check(not jsonb_path_exists(zoho_work(), '$.orders[*] ? (@.reference == $r)', jsonb_build_object('r', :'zo_ref')),
  'an invoiced website order waits until it is delivered');
update orders set status = 'delivered' where id = :'zo_id';
select pg_temp.check(jsonb_path_exists(zoho_work(), '$.orders[*] ? (@.reference == $r && @.invoice_id == "inv-1")', jsonb_build_object('r', :'zo_ref')),
  'once delivered it comes back to record the payment');
select zoho_save_order(:'zo_id', null, 'pay-1', null, '');
update orders set status = 'cancelled' where id = :'zo_id';
select pg_temp.check(jsonb_path_exists(zoho_work(), '$.orders[*] ? (@.reference == $r && @.payment_id == "pay-1")', jsonb_build_object('r', :'zo_ref')),
  'a cancelled order comes back to void its invoice');
select zoho_save_order(:'zo_id', null, null, true, '');
select pg_temp.check(not jsonb_path_exists(zoho_work(), '$.orders[*] ? (@.reference == $r)', jsonb_build_object('r', :'zo_ref'))
                     and (select voided and payment_id is null and invoice_id = 'inv-1' from private.zoho_orders where order_id = :'zo_id'),
  'once voided it is done');
select pg_temp.check(claim_zoho_sync(), 'a Zoho copy can start once connected');
select pg_temp.check(not claim_zoho_sync() and finish_zoho_sync('x') is null, 'one Zoho copy at a time');
select pg_temp.check(finish_zoho_sync('') = 'x',
  'one Zoho copy at a time, and the last problem is remembered');
select pg_temp.check(not has_function_privilege('anon', 'public.zoho_credentials()', 'execute')
                     and not has_function_privilege('authenticated', 'public.zoho_work()', 'execute')
                     and not has_function_privilege('authenticated', 'public.zoho_begin_connect()', 'execute'),
  'only the server can read the Zoho connection');

select zoho_request_import();
select zoho_save_import('customer', 'valerie labeye', 'c1');
select zoho_save_import('customer', 'valerie labeye', 'c1');
select pg_temp.check((zoho_import_state()->>'requested')::boolean and zoho_import_state()->'done'->>'customer:valerie labeye' = 'c1',
  'the workbook import is requested and remembers what it created');
select zoho_finish_import('1 customer');
select pg_temp.check(not (zoho_import_state()->>'requested')::boolean and zoho_status()->>'import_summary' = '1 customer',
  'a finished import shows its summary on the Zoho tab');
select pg_temp.check(not has_function_privilege('authenticated', 'public.zoho_request_import()', 'execute'),
  'only the server can start the workbook import');

select zoho_set_organizations('[{"id":"o1","name":"Siaram (Invoice)"},{"id":"o2","name":"Siaram (Books)"}]'::jsonb);
select pg_temp.check(not zoho_choose_organization('o9'), 'an organisation that is not on the Zoho account is refused');
select pg_temp.check(zoho_choose_organization('o2'), 'the owner can choose another Zoho organisation');
select pg_temp.check(zoho_status()->>'organization_id' = 'o2' and zoho_status()->>'organization' = 'Siaram (Books)'
                     and (select count(*) from private.zoho_imports) = 0 and (select count(*) from private.zoho_orders) = 0,
  'choosing another organisation starts the Zoho copy afresh');

-- The 27 November 2026 prices: new stores start with them; an existing store gets them once, and re-running the
-- update later never resets a price changed since.
select pg_temp.check((select price = 350 from products where slug = 'horseshoe-bracelet')
                     and (select price = 430 from products where slug = 'qamar-ring')
                     and (select price = 450 from products where slug = 'v-pendant-necklace')
                     and (select price = 575 from products where slug = 'horse-eye-ring')
                     and (select price = 475 from products where slug = 'horseshoe-necklace')
                     and (select price = 570 from products where slug = 'sun-ring')
                     and (select price = 85 from products where slug = 'crescent-moon-ring'),
  'the new prices are in place, and the Lune Ring (not in the price change) keeps its own price');
update products set price = 450 where slug = 'horseshoe-bracelet';
update products set price = 490 where slug = 'horseshoe-necklace';
delete from private.applied_updates where name in ('prices-2026-11-27', 'fortune-necklace-445', 'prices-2026-11-30', 'midnight-bracelet-350');
\ir ../supabase/schema.sql
select pg_temp.check((select price = 350 from products where slug = 'horseshoe-bracelet')
                     and (select price = 475 from products where slug = 'horseshoe-necklace'),
  'an existing store gets the new prices, with the Fortune Necklace at $475 and the Midnight Horseshoe Bracelet at $350');
update products set price = 333 where slug = 'horseshoe-bracelet';
\ir ../supabase/schema.sql
select pg_temp.check((select price = 333 from products where slug = 'horseshoe-bracelet'), 'running the update again keeps a price changed since');
update products set price = 350 where slug = 'horseshoe-bracelet';

\echo 'ALL STORE DATABASE TESTS PASSED'
