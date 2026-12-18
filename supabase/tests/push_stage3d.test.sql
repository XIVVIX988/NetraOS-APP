-- Run only on a disposable local database after every push migration.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, netra_private, auth, pg_catalog;
select plan(51);

insert into auth.users(id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data) values
  ('d0000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'stage3d-a@example.invalid', 'old-hash', '{}', '{}'),
  ('d0000000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', 'stage3d-b@example.invalid', 'old-hash', '{}', '{}');
insert into netra_private.push_devices(user_id, client_instance_id, status, app_consent, consent_version, consented_at, fid, registration_generation, last_registered_at) values
  ('d0000000-0000-4000-8000-00000000000a', 'd1000000-0000-4000-8000-000000000001', 'active', true, 'push-consent-v1', now(), 'fid-a-one-stage3d', 1, now()),
  ('d0000000-0000-4000-8000-00000000000a', 'd1000000-0000-4000-8000-000000000002', 'paused', true, 'push-consent-v1', now(), 'fid-a-two-stage3d', 1, now()),
  ('d0000000-0000-4000-8000-00000000000b', 'd1000000-0000-4000-8000-000000000003', 'active', true, 'push-consent-v1', now(), 'fid-b-one-stage3d', 1, now());
create function pg_temp.a() returns uuid language sql immutable as $$ select 'd0000000-0000-4000-8000-00000000000a'::uuid $$;
-- 10:00 in Nairobi on 10 March 2027.
create function pg_temp.morning() returns timestamptz language sql immutable as $$ select '2027-03-10 07:00+00'::timestamptz $$;
create function pg_temp.keys() returns text language sql as $$ select coalesce(string_agg(split_part(dedupe_key, ':', 1), ',' order by dedupe_key), '') from netra_private.push_outbox where user_id = pg_temp.a() $$;

-- Permissions
select ok(not has_function_privilege('authenticated', 'public.push_claim_deliveries(integer)', 'EXECUTE'), 'signed-in users cannot claim deliveries');
select ok(not has_function_privilege('authenticated', 'public.push_complete_delivery(bigint,uuid,text,text,text)', 'EXECUTE'), 'signed-in users cannot complete deliveries');
select ok(not has_function_privilege('authenticated', 'public.push_mark_unregistered(uuid,uuid,text)', 'EXECUTE'), 'signed-in users cannot release devices');
select ok(not has_function_privilege('authenticated', 'public.push_prepare_notifications()', 'EXECUTE'), 'signed-in users cannot run the rules');
select ok(not has_function_privilege('anon', 'public.push_set_time_zone(text)', 'EXECUTE'), 'anonymous callers cannot set a time zone');
select ok(has_function_privilege('service_role', 'public.push_claim_deliveries(integer)', 'EXECUTE'), 'the dispatcher can claim deliveries');
select ok(not has_function_privilege('service_role', 'netra_private.push_broadcast(text,text,text,text,text)', 'EXECUTE'), 'only the owner can broadcast');
select ok(not has_table_privilege('service_role', 'netra_private.push_outbox', 'SELECT'), 'the outbox is private');
select is((select count(*)::integer from pg_class where oid in ('netra_private.push_outbox'::regclass, 'netra_private.push_deliveries'::regclass, 'netra_private.push_dispatch_config'::regclass) and relrowsecurity), 3, 'new tables have RLS enabled');

-- Reminders
insert into public.incomes(id, user_id, amount, details) values
  ('salary', pg_temp.a(), 50000, '{"id":"salary","status":"expected","expectedDate":"2027-01-10","frequency":"monthly","recurring":true}');
insert into public.goals(id, user_id, current_amount, target_amount, deadline) values
  ('week', pg_temp.a(), 10, 100, '2027-03-17'), ('tomorrow', pg_temp.a(), 10, 100, '2027-03-11'), ('done', pg_temp.a(), 100, 100, '2027-03-11');
insert into public.entries(id, user_id, type, amount, details) values
  ('loan', pg_temp.a(), 'liability', 900, '{"id":"loan","loan":{"payoffDate":"2027-03-11"}}'),
  ('paid', pg_temp.a(), 'liability', 0, '{"id":"paid","loan":{"payoffDate":"2027-03-17"}}');
insert into public.spending(id, user_id, amount, details) values
  ('big', pg_temp.a(), 60000, '{"id":"big","date":"2027-03-05","recurring":false}');

select is(push_prepare_user(pg_temp.a(), pg_temp.morning()), 0, 'nothing is queued while every category is off');
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-00000000000a', true);
select public.push_set_notification_preference('reminders', true);
select is(push_prepare_user(pg_temp.a(), '2027-03-10 04:00+00'), 0, 'nothing is queued at 7am local time');
select is(push_prepare_user(pg_temp.a(), '2027-03-10 17:30+00'), 0, 'nothing is queued at 8:30pm local time');
select is(push_prepare_user(pg_temp.a(), pg_temp.morning()), 4, 'income, quest and loan reminders are queued');
select is(pg_temp.keys(), 'goal-due-1,goal-due-7,income-due,loan-due-1', 'finished quests and paid loans are left out; spending alerts stay off');
select is(push_prepare_user(pg_temp.a(), pg_temp.morning() + interval '2 hours'), 0, 'running again the same day queues nothing');
select public.push_set_notification_preference('financial_alerts', true);
select is(push_prepare_user(pg_temp.a(), pg_temp.morning()), 1, 'overspending queues one alert');
select is(push_prepare_user(pg_temp.a(), pg_temp.morning() + interval '1 day'), 0, 'the overspending alert is sent once per payday cycle');
select is((select count(*)::integer from netra_private.push_outbox where user_id = pg_temp.a() and (title || body) ~ '\d{3}|KSh|salary'), 0, 'text holds no amounts or record names');
select is((select count(*)::integer from netra_private.push_deliveries where client_instance_id = 'd1000000-0000-4000-8000-000000000002'), 0, 'paused devices get nothing');
select is((push_cycle_totals(pg_temp.a(), '2027-03-10')).income, 50000::numeric, 'cycle income is correct');
select is((push_cycle_totals(pg_temp.a(), '2027-03-10')).spending, 60000::numeric, 'cycle spending is correct');

-- Time zone
select ok(not public.push_set_time_zone('Mars/Olympus'), 'unknown time zones are refused');
select ok(public.push_set_time_zone('America/New_York'), 'a real time zone is saved');
select is(push_prepare_user(pg_temp.a(), '2027-03-11 07:00+00'), 0, 'daytime follows the user''s own time zone');
select ok((public.push_get_notification_preferences()->>'reminders')::boolean, 'saving a time zone keeps preferences');
select public.push_set_time_zone('Africa/Nairobi');

-- Sending
create temp table claim1 as select * from push_claim(2, pg_temp.morning());
select is((select count(*)::integer from claim1), 2, 'a claim honours its limit');
select is((select count(distinct fid)::integer from claim1), 1, 'a claim returns the active device');
create temp table claim2 as select * from push_claim(50, pg_temp.morning());
select is((select count(*)::integer from claim2 join claim1 using (delivery_id)), 0, 'claimed work is not handed out twice');
select is((select count(*)::integer from claim2), 3, 'the rest can be claimed');
select is((select count(*)::integer from push_claim(50, pg_temp.morning() + interval '6 minutes')), 5, 'abandoned work is claimed again after its lease');
select ok(not public.push_complete_delivery((select min(delivery_id) from claim1), (select claim_token from claim1 order by delivery_id limit 1), 'sent'), 'a late answer from the first claim is ignored');
update netra_private.push_deliveries set status = 'pending', attempts = 0, next_attempt_at = pg_temp.morning();
select is((select count(*)::integer from push_claim(50, '2027-03-10 18:00+00')), 0, 'reminders are not sent at 9pm');
create temp table claim3 as select * from push_claim(50, pg_temp.morning());
select ok((select bool_and(public.push_complete_delivery(delivery_id, claim_token, 'sent')) from (select * from claim3 order by delivery_id limit 1) x), 'a sent message is recorded');
select ok((select bool_and(public.push_complete_delivery(delivery_id, claim_token, 'retry', 'UNAVAILABLE')) from (select * from claim3 order by delivery_id offset 1 limit 1) x), 'a retry is recorded');
select is((select string_agg(status, ',' order by id) from netra_private.push_deliveries where id in (select delivery_id from claim3 order by delivery_id limit 2)), 'sent,pending', 'sent and retry states are stored');
update netra_private.push_deliveries set status = 'pending', attempts = 5, next_attempt_at = pg_temp.morning() where status = 'pending';
select push_claim(50, pg_temp.morning());
select is((select count(*)::integer from netra_private.push_deliveries where error_code = 'GAVE_UP'), 1, 'sending stops after five attempts');
update netra_private.push_deliveries set status = 'pending', attempts = 0, next_attempt_at = pg_temp.morning() where status = 'sending';
select public.push_set_notification_preference('reminders', false);
select is((select string_agg(tag, ',') from push_claim(50, pg_temp.morning())), 'overspend:2027-03-01', 'turning a category off stops messages already queued');

-- Security alerts and dead devices
update auth.users set encrypted_password = 'new-hash', email = 'stage3d-new@example.invalid' where id = pg_temp.a();
select is((select count(*)::integer from netra_private.push_outbox where user_id = pg_temp.a() and category = 'account_security'), 2, 'password and email changes raise alerts');
update auth.users set updated_at = now() where id = pg_temp.a();
select is((select count(*)::integer from netra_private.push_outbox where user_id = pg_temp.a() and category = 'account_security'), 2, 'other account updates do not');
create temp table night as select * from push_claim(50, greatest(now(), date_trunc('day', now()) + interval '23 hours') + interval '1 second');
select is((select count(*)::integer from night where title like 'Your %'), 2, 'security alerts are sent at night');
select ok(public.push_complete_delivery((select min(delivery_id) from night), (select claim_token from night order by delivery_id limit 1), 'unregistered', 'UNREGISTERED', 'fid-a-one-stage3d'), 'an unregistered answer is recorded');
select is((select status || ':' || coalesce(fid, 'none') || ':' || app_consent || ':' || registration_generation from netra_private.push_devices where client_instance_id = 'd1000000-0000-4000-8000-000000000001'), 'pending:none:true:1', 'a dead device is released but keeps its consent');
select ok(not public.push_mark_unregistered('d0000000-0000-4000-8000-00000000000b', 'd1000000-0000-4000-8000-000000000003', 'some-older-fid'), 'an old answer cannot release a device that has re-registered');
select is(push_prepare_user(pg_temp.a(), pg_temp.morning() + interval '40 days'), 0, 'nothing is queued without an active device');

insert into netra_private.push_devices(user_id, client_instance_id, status, app_consent, consent_version, consented_at, registration_generation) values
  ('d0000000-0000-4000-8000-00000000000b', 'd1000000-0000-4000-8000-000000000004', 'pending', true, 'push-consent-v1', now(), 1);
update netra_private.push_devices set status = 'active', fid = 'fid-b-two-stage3d', last_registered_at = now() where client_instance_id = 'd1000000-0000-4000-8000-000000000004';
select is((select string_agg(o.title || ' > ' || x.client_instance_id, ';') from netra_private.push_outbox o join netra_private.push_deliveries x on x.outbox_id = o.id where o.user_id = 'd0000000-0000-4000-8000-00000000000b'),
  'New device added > d1000000-0000-4000-8000-000000000003', 'adding a device tells the other device, not the new one');

-- Broadcasts
select is(push_broadcast('product_updates', 'New in NetraOS', 'Try the new planner.', 'dashboard', 'march'), 0, 'broadcasts reach only people who opted in');
insert into netra_private.push_notification_preferences(user_id, product_updates) values ('d0000000-0000-4000-8000-00000000000b', true);
select is(push_broadcast('product_updates', 'New in NetraOS', 'Try the new planner.', 'dashboard', 'march'), 1, 'an opted-in user is included');
select is(push_broadcast('product_updates', 'New in NetraOS', 'Try the new planner.', 'dashboard', 'march'), 0, 'the same broadcast is never sent twice');
select throws_ok($$ select netra_private.push_broadcast('reminders', 'x', 'x', 'dashboard', 'x') $$, 'Use product_updates or announcements_offers.', 'broadcasts cannot pose as other categories');

-- Factory reset
select public.wipe_my_data();
select is((select count(*)::integer from netra_private.push_devices where user_id = pg_temp.a()) + (select count(*)::integer from netra_private.push_outbox where user_id = pg_temp.a())
  + (select count(*)::integer from netra_private.push_notification_preferences where user_id = pg_temp.a()), 0, 'a factory reset clears this user''s push data');
select is((select count(*)::integer from netra_private.push_devices where user_id = 'd0000000-0000-4000-8000-00000000000b'), 2, 'and nobody else''s');

select * from finish();
rollback;
