-- Stage 3C.1 MVP: rate-limited self-test delivery to the caller's active device.
-- Raw Firebase installation IDs are returned only to the trusted Edge function.

create table if not exists netra_private.push_test_send_limits (
  user_id uuid not null,
  client_instance_id uuid not null,
  last_attempt_at timestamptz not null,
  primary key (user_id, client_instance_id),
  foreign key (user_id, client_instance_id)
    references netra_private.push_devices(user_id, client_instance_id) on delete cascade
);

alter table netra_private.push_test_send_limits enable row level security;
revoke all on table netra_private.push_test_send_limits from public, anon, authenticated, service_role;

create or replace function netra_private.claim_push_test_send(p_user_id uuid, p_client_instance_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, netra_private
as $$
declare
  device_row netra_private.push_devices%rowtype;
  last_attempt timestamptz;
begin
  if p_user_id is null or p_client_instance_id is null then
    return jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_client_instance_id::text, 0));

  select * into device_row
    from netra_private.push_devices
    where user_id = p_user_id and client_instance_id = p_client_instance_id
    for update;
  if not found or device_row.status <> 'active' or not device_row.app_consent or device_row.fid is null then
    return jsonb_build_object('ok', false, 'code', 'DEVICE_NOT_READY');
  end if;

  select limit_row.last_attempt_at into last_attempt
    from netra_private.push_test_send_limits as limit_row
    where limit_row.user_id = p_user_id and limit_row.client_instance_id = p_client_instance_id;
  if last_attempt is not null and last_attempt > now() - interval '1 minute' then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  insert into netra_private.push_test_send_limits(user_id, client_instance_id, last_attempt_at)
    values (p_user_id, p_client_instance_id, now())
    on conflict (user_id, client_instance_id) do update set last_attempt_at = excluded.last_attempt_at;

  return jsonb_build_object('ok', true, 'fid', device_row.fid);
end;
$$;

alter function netra_private.claim_push_test_send(uuid, uuid) owner to postgres;
revoke all on function netra_private.claim_push_test_send(uuid, uuid) from public, anon, authenticated, service_role;
-- PostgREST exposes public RPCs; the wrapper keeps the backing table/function private.
create or replace function public.push_claim_test_send(p_user_id uuid, p_client_instance_id uuid)
returns jsonb
language sql
security definer
set search_path = pg_catalog, netra_private
as $$
  select netra_private.claim_push_test_send(p_user_id, p_client_instance_id);
$$;

alter function public.push_claim_test_send(uuid, uuid) owner to postgres;
revoke all on function public.push_claim_test_send(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.push_claim_test_send(uuid, uuid) to service_role;
