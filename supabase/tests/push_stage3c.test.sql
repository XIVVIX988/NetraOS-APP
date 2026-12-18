begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, netra_private, auth, pg_catalog;

select plan(8);

select ok(to_regclass('netra_private.push_test_send_limits') is not null, 'self-test rate limit storage exists in the private schema');
select ok((select relrowsecurity from pg_class where oid = 'netra_private.push_test_send_limits'::regclass), 'self-test rate limit storage has RLS enabled');
select ok(has_function_privilege('service_role', 'public.push_claim_test_send(uuid,uuid)', 'EXECUTE'), 'service_role can invoke the private self-test claim RPC');
select ok(not has_function_privilege('authenticated', 'public.push_claim_test_send(uuid,uuid)', 'EXECUTE'), 'authenticated cannot directly claim a raw FID');
select ok(not has_function_privilege('anon', 'public.push_claim_test_send(uuid,uuid)', 'EXECUTE'), 'anonymous cannot directly claim a raw FID');

insert into auth.users(id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'authenticated', 'authenticated', 'stage3c-active@example.invalid', '', '{}'::jsonb, '{}'::jsonb),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'authenticated', 'authenticated', 'stage3c-paused@example.invalid', '', '{}'::jsonb, '{}'::jsonb);

insert into netra_private.push_devices(user_id, client_instance_id, status, app_consent, consent_version, consented_at, fid)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'eeeeeeee-0000-4000-8000-000000000001', 'active', true, 'push-consent-v1', now(), 'test-stage3c-active-fid'),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'ffffeeee-0000-4000-8000-000000000001', 'paused', true, 'push-consent-v1', now(), 'test-stage3c-paused-fid');

select is(
  public.push_claim_test_send('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'eeeeeeee-0000-4000-8000-000000000001')->>'fid',
  'test-stage3c-active-fid',
  'active consented device yields its FID to the server RPC'
);
select is(
  public.push_claim_test_send('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'eeeeeeee-0000-4000-8000-000000000001')->>'code',
  'RATE_LIMITED',
  'repeated test send is rate limited for one minute'
);
select is(
  public.push_claim_test_send('ffffffff-ffff-4fff-8fff-ffffffffffff', 'ffffeeee-0000-4000-8000-000000000001')->>'code',
  'DEVICE_NOT_READY',
  'paused devices cannot be used for push self-tests'
);

select * from finish();
rollback;
