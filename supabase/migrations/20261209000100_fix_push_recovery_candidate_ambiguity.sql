-- Avoid resolving the device table alias against the PL/pgSQL row variable d.
create or replace function public.push_edge_recover(
  p_user_id uuid, p_new_client_instance_id uuid, p_previous_client_instance_id uuid,
  p_expected_generation bigint, p_fid text, p_fingerprints jsonb,
  p_operation_id uuid, p_expected_app_id text
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, netra_private, auth, extensions
as $$
declare uid uuid := p_user_id; account_id uuid; candidate_id uuid; d netra_private.push_devices%rowtype;
  cfg netra_private.push_firebase_config%rowtype; old_op netra_private.push_device_operations%rowtype;
  item jsonb; v text; h text; versions text[]; fp text; result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception using errcode = '42501'; end if;
  if uid is null or p_new_client_instance_id is null or p_previous_client_instance_id is null
    or p_new_client_instance_id = p_previous_client_instance_id or p_expected_generation is null
    or p_expected_generation < 1 or p_operation_id is null or p_expected_app_id is null
    or p_fid is null or not netra_private.is_valid_fid(p_fid)
    or jsonb_typeof(p_fingerprints) is distinct from 'array' then raise exception using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('netra-push-user:' || uid::text, 0));
  select u.id into account_id from auth.users u where u.id = uid for key share;
  if account_id is null then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  fp := encode(extensions.digest('recover|' || p_new_client_instance_id::text || '|' || p_previous_client_instance_id::text || '|' || p_expected_generation::text || '|' || p_expected_app_id || '|' || p_fingerprints::text, 'sha256'), 'hex');
  select * into old_op from netra_private.push_device_operations where user_id = uid and operation_id = p_operation_id;
  if found then
    if old_op.operation_type <> 'recover' or old_op.client_instance_id <> p_new_client_instance_id or old_op.request_fingerprint <> fp then return jsonb_build_object('ok', false, 'code', 'IDEMPOTENCY_CONFLICT'); end if;
    return old_op.result;
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('netra-push-keyring', 0));
  select accepted_versions into versions from netra_private.push_fingerprint_keyring where singleton;
  if not found or jsonb_typeof(p_fingerprints) is distinct from 'array' or jsonb_array_length(p_fingerprints) <> cardinality(versions) then return jsonb_build_object('ok', false, 'code', 'PUSH_NOT_CONFIGURED'); end if;
  for item in select value from jsonb_array_elements(p_fingerprints) loop
    v := item->>'version'; h := item->>'fingerprint';
    if v is null or h is null or v <> all(versions) or h !~ '^[0-9a-f]{64}$'
       or (select count(*) from jsonb_array_elements(p_fingerprints) x where x->>'version' = v) <> 1 then
      return jsonb_build_object('ok', false, 'code', 'INVALID_FINGERPRINTS');
    end if;
  end loop;
  -- The supplied FID lock is acquired before looking up any candidate device.
  -- Fingerprint rows can only be created or changed while holding this same
  -- ownership lock, so a matching row identifies the candidate safely.
  perform pg_advisory_xact_lock(hashtextextended('netra-push-fid:' || p_fid, 0));
  select device_row.client_instance_id into candidate_id
    from netra_private.push_device_fingerprints f
    join netra_private.push_devices device_row using (user_id, client_instance_id)
    join jsonb_array_elements(p_fingerprints) x on f.key_version = x->>'version' and f.fingerprint = x->>'fingerprint'
   where device_row.user_id = uid and device_row.fid = p_fid
   group by device_row.client_instance_id
   having count(distinct f.key_version) = cardinality(versions)
   order by device_row.client_instance_id limit 1;
  if candidate_id is null or candidate_id <> p_previous_client_instance_id then return jsonb_build_object('ok', false, 'code', 'RECOVERY_UNAVAILABLE'); end if;
  select * into d from netra_private.push_devices where user_id = uid and client_instance_id = candidate_id for update;
  if not found or d.fid is distinct from p_fid or d.registration_generation <> p_expected_generation
    or not d.app_consent or d.status = 'revoked' then return jsonb_build_object('ok', false, 'code', 'RECOVERY_STATE_CHANGED'); end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('netra-push-config', 0));
  select * into cfg from netra_private.push_firebase_config where singleton;
  if not found or not cfg.enabled or cfg.firebase_app_id is distinct from p_expected_app_id then return jsonb_build_object('ok', false, 'code', 'PUSH_NOT_CONFIGURED'); end if;
  if exists (select 1 from netra_private.push_devices where user_id = uid and client_instance_id = p_new_client_instance_id) then return jsonb_build_object('ok', false, 'code', 'DEVICE_ALREADY_EXISTS'); end if;
  update netra_private.push_devices set client_instance_id = p_new_client_instance_id,
    registration_generation = registration_generation + 1, updated_at = now(), last_seen_at = now()
   where user_id = uid and client_instance_id = candidate_id returning * into d;
  result := jsonb_build_object('ok', true, 'state', d.status, 'generation', d.registration_generation, 'recovered', true);
  perform netra_private.push_store_operation(uid, p_operation_id, p_new_client_instance_id, 'recover', fp, result);
  return result;
end;
$$;

alter function public.push_edge_recover(uuid, uuid, uuid, bigint, text, jsonb, uuid, text) owner to postgres;
revoke all on function public.push_edge_recover(uuid, uuid, uuid, bigint, text, jsonb, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.push_edge_recover(uuid, uuid, uuid, bigint, text, jsonb, uuid, text)
  to service_role;
