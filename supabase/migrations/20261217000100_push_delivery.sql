-- Stage 3D: real notifications. Adds the outbox, delivery log, reminder rules,
-- security alerts, owner broadcasts and the schedule that runs them.
-- Applying this sends nothing: delivery starts only after push is enabled and
-- the owner runs netra_private.push_enable_schedule(). Safe to run twice.
--
-- Notification text never contains amounts or record names, because it can
-- appear on a locked screen.

alter table netra_private.push_notification_preferences
  add column if not exists time_zone text not null default 'Africa/Nairobi',
  add column if not exists last_prepared_at timestamptz;

create table if not exists netra_private.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('account_security','financial_alerts','reminders','product_updates','announcements_offers')),
  title text not null check (length(title) between 1 and 80),
  body text not null check (length(body) between 1 and 240),
  page text not null check (page in ('dashboard','inventory','power-up','quests','settings')),
  -- One notification per user and key, however often the rules run.
  dedupe_key text not null check (length(dedupe_key) between 1 and 160),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (user_id, dedupe_key)
);
create index if not exists push_outbox_created_idx on netra_private.push_outbox (created_at);

create table if not exists netra_private.push_deliveries (
  id bigint generated always as identity primary key,
  outbox_id bigint not null references netra_private.push_outbox(id) on delete cascade,
  user_id uuid not null,
  client_instance_id uuid not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed','skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claim_token uuid,
  error_code text check (length(error_code) <= 64),
  updated_at timestamptz not null default now(),
  unique (outbox_id, client_instance_id),
  foreign key (user_id, client_instance_id)
    references netra_private.push_devices(user_id, client_instance_id) on delete cascade
);
create index if not exists push_deliveries_due_idx on netra_private.push_deliveries (next_attempt_at) where status in ('pending','sending');
create index if not exists push_deliveries_device_idx on netra_private.push_deliveries (user_id, client_instance_id);

create table if not exists netra_private.push_dispatch_config (
  singleton boolean primary key default true check (singleton),
  function_url text not null,
  updated_at timestamptz not null default now()
);

alter table netra_private.push_outbox enable row level security;
alter table netra_private.push_deliveries enable row level security;
alter table netra_private.push_dispatch_config enable row level security;
revoke all on netra_private.push_outbox, netra_private.push_deliveries, netra_private.push_dispatch_config
  from public, anon, authenticated, service_role;

-- ---- Small helpers --------------------------------------------------------
create or replace function netra_private.push_safe_date(p_value text)
returns date language plpgsql immutable set search_path = pg_catalog as $$
begin
  if p_value is null or p_value !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return to_date(p_value, 'YYYY-MM-DD');
exception when others then return null;
end;
$$;

-- The given day in p_month's month, or that month's last day when it is shorter.
create or replace function netra_private.push_day_in_month(p_month date, p_day integer)
returns date language sql immutable set search_path = pg_catalog as $$
  select date_trunc('month', p_month)::date
    + least(p_day, extract(day from date_trunc('month', p_month) + interval '1 month - 1 day')::integer) - 1;
$$;

create or replace function netra_private.push_wants(p_user_id uuid, p_category text)
returns boolean language sql stable set search_path = pg_catalog, netra_private as $$
  select p_category = 'account_security' or coalesce((
    select case p_category
      when 'financial_alerts' then financial_alerts
      when 'reminders' then reminders
      when 'product_updates' then product_updates
      when 'announcements_offers' then announcements_offers
    end
    from netra_private.push_notification_preferences where user_id = p_user_id), false);
$$;

create or replace function netra_private.push_time_zone(p_user_id uuid)
returns text language sql stable set search_path = pg_catalog, netra_private as $$
  select coalesce((select time_zone from netra_private.push_notification_preferences where user_id = p_user_id), 'Africa/Nairobi');
$$;

-- Queue one notification for each of the user's active devices.
create or replace function netra_private.push_enqueue(
  p_user_id uuid, p_category text, p_title text, p_body text, p_page text,
  p_dedupe_key text, p_expires_at timestamptz, p_except_device uuid default null
) returns boolean language plpgsql
set search_path = pg_catalog, netra_private as $$
declare new_id bigint;
begin
  if not netra_private.push_wants(p_user_id, p_category) or not exists (
    select 1 from netra_private.push_devices
    where user_id = p_user_id and status = 'active' and app_consent and client_instance_id is distinct from p_except_device
  ) then return false; end if;
  insert into netra_private.push_outbox(user_id, category, title, body, page, dedupe_key, expires_at)
    values (p_user_id, p_category, p_title, p_body, p_page, p_dedupe_key, p_expires_at)
    on conflict (user_id, dedupe_key) do nothing returning id into new_id;
  if new_id is null then return false; end if;
  insert into netra_private.push_deliveries(outbox_id, user_id, client_instance_id)
    select new_id, user_id, client_instance_id from netra_private.push_devices
    where user_id = p_user_id and status = 'active' and app_consent and client_instance_id is distinct from p_except_device;
  return true;
end;
$$;

-- ---- Rules: the same calculations as js/scrip.js --------------------------
create or replace function netra_private.push_payday(p_user_id uuid)
returns integer language sql stable set search_path = pg_catalog, public as $$
  select coalesce((select case when settings->>'paydayAnchorDay' ~ '^\d{1,2}$' and (settings->>'paydayAnchorDay')::integer between 1 and 31
    then (settings->>'paydayAnchorDay')::integer end from public.user_settings where user_id = p_user_id), 1);
$$;

-- The day an expected income is due in p_month, or null when it is not expected
-- then or is already recorded (incomeExpectedInMonth, forecastPaymentDate).
create or replace function netra_private.push_income_due(p_details jsonb, p_month_column text, p_month date, p_payday integer)
returns date language plpgsql immutable set search_path = pg_catalog, netra_private as $$
declare
  anchor date := netra_private.push_safe_date(p_details->>'expectedDate');
  month_text text := to_char(p_month, 'YYYY-MM');
  start_text text := coalesce(nullif(p_details->>'startMonth', ''), nullif(p_details->>'month', ''), p_month_column);
  cadence integer;
  delta integer;
begin
  if p_details->>'status' = 'received' then return null; end if;
  anchor := coalesce(anchor, netra_private.push_safe_date(start_text || '-01'));
  if anchor is null then return null; end if;
  if jsonb_typeof(p_details->'receivedMonths') = 'array' and p_details->'receivedMonths' ? month_text then return null; end if;
  delta := (extract(year from p_month)::integer - extract(year from anchor)::integer) * 12
    + extract(month from p_month)::integer - extract(month from anchor)::integer;
  if p_details->'recurring' = 'false'::jsonb then
    if delta <> 0 then return null; end if;
  else
    cadence := case p_details->>'frequency'
      when 'quarterly' then 3 when 'semiannual' then 6 when 'yearly' then 12
      when 'custom' then case when p_details->>'intervalMonths' ~ '^\d{1,4}$'
        then least(60, greatest(1, (p_details->>'intervalMonths')::integer)) else 1 end
      else 1 end;
    if delta < 0 or delta % cadence <> 0 then return null; end if;
    -- A regular salary arrives on payday, whatever date was first entered.
    if p_details->>'category' = 'Salary' then
      return netra_private.push_day_in_month(p_month, p_payday);
    end if;
  end if;
  return netra_private.push_day_in_month(p_month, extract(day from anchor)::integer);
end;
$$;

-- Planned income and recorded spending for the payday cycle containing p_today
-- (getPowerUpReportTotals with "This month").
create or replace function netra_private.push_cycle_totals(p_user_id uuid, p_today date)
returns table (cycle_start date, income numeric, spending numeric)
language plpgsql stable set search_path = pg_catalog, netra_private, public as $$
declare
  payday integer := netra_private.push_payday(p_user_id);
  cycle_end date;
  cycle_month date;
begin
  cycle_start := netra_private.push_day_in_month(p_today, payday);
  if p_today < cycle_start then
    cycle_start := netra_private.push_day_in_month((date_trunc('month', p_today) - interval '1 month')::date, payday);
  end if;
  cycle_month := date_trunc('month', cycle_start)::date;
  cycle_end := netra_private.push_day_in_month((cycle_month + interval '1 month')::date, payday);

  select coalesce(sum(i.amount), 0) into income from public.incomes i
    where i.user_id = p_user_id and i.deleted_at is null and case
      when i.details->>'status' = 'received'
        then left(coalesce(nullif(i.details->>'date', ''), i.details->>'expectedDate'), 7) = to_char(cycle_month, 'YYYY-MM')
      else netra_private.push_income_due(i.details, i.month, cycle_month, payday) is not null end;

  with items as (
    select s.amount, s.details->'recurring' = 'true'::jsonb as recurring,
      netra_private.push_safe_date(s.details->>'date') as exact_date,
      netra_private.push_safe_date(coalesce(nullif(s.details->>'month', ''), s.month) || '-01') as month_start
    from public.spending s where s.user_id = p_user_id and s.deleted_at is null
  )
  select coalesce(sum(items.amount * case
    when items.recurring is true then (
      -- A recurring expense repeats on its day; count the repeats inside the cycle.
      select count(*) from (values (cycle_month), ((cycle_month + interval '1 month')::date)) as months(month_start)
      cross join lateral (select netra_private.push_day_in_month(months.month_start,
        extract(day from coalesce(items.exact_date, items.month_start))::integer) as due) as occurrence
      where occurrence.due >= coalesce(items.exact_date, items.month_start)
        and occurrence.due >= cycle_start and occurrence.due < cycle_end)
    when items.exact_date is not null then (items.exact_date >= cycle_start and items.exact_date < cycle_end)::integer
    -- Older records carry only a month, or nothing at all.
    else (coalesce(items.month_start, cycle_month) = cycle_month)::integer end), 0)
  into spending from items;
  return next;
end;
$$;

-- Work out what one user should hear about today. Returns how many were queued.
create or replace function netra_private.push_prepare_user(p_user_id uuid, p_now timestamptz default now())
returns integer language plpgsql
set search_path = pg_catalog, netra_private, public as $$
declare
  zone text := netra_private.push_time_zone(p_user_id);
  local_time timestamp := p_now at time zone zone;
  today date := local_time::date;
  day_end timestamptz := (today + 1)::timestamp at time zone zone;
  queued integer := 0;
  n integer;
  days integer;
  totals record;
begin
  -- Daytime only, in the user's own time zone.
  if extract(hour from local_time) not between 8 and 19 then return 0; end if;

  if netra_private.push_wants(p_user_id, 'reminders') then
    select count(*) into n from public.incomes
      where user_id = p_user_id and deleted_at is null and netra_private.push_income_due(details, month, today, netra_private.push_payday(p_user_id)) = today;
    if n > 0 and netra_private.push_enqueue(p_user_id, 'reminders',
      case when n = 1 then 'Income expected today' else 'Income payments expected today' end,
      case when n = 1 then 'Record it in NetraOS when it arrives.' else format('%s payments are due. Record each one when it arrives.', n) end,
      'power-up', 'income-due:' || today, day_end) then queued := queued + 1; end if;

    foreach days in array array[7, 1] loop
      select count(*) into n from public.goals
        where user_id = p_user_id and deleted_at is null and deadline = today + days
          and not (target_amount > 0 and round(current_amount / target_amount * 100) >= 100);
      if n > 0 and netra_private.push_enqueue(p_user_id, 'reminders',
        case when days = 1 then 'Quest deadline tomorrow' else 'Quest deadline in a week' end,
        case when n = 1 then 'One of your quests is nearly due. See how close you are.' else format('%s of your quests are nearly due. See how close you are.', n) end,
        'quests', format('goal-due-%s:%s', days, today), day_end) then queued := queued + 1; end if;

      select count(*) into n from public.entries
        where user_id = p_user_id and deleted_at is null and type = 'liability' and amount > 0
          and netra_private.push_safe_date(details->'loan'->>'payoffDate') = today + days;
      if n > 0 and netra_private.push_enqueue(p_user_id, 'reminders',
        case when days = 1 then 'Loan payoff date tomorrow' else 'Loan payoff date in a week' end,
        case when n = 1 then 'A loan has a balance left and its payoff date is close.' else format('%s loans have a balance left and their payoff dates are close.', n) end,
        'inventory', format('loan-due-%s:%s', days, today), day_end) then queued := queued + 1; end if;
    end loop;
  end if;

  if netra_private.push_wants(p_user_id, 'financial_alerts') then
    select * into totals from netra_private.push_cycle_totals(p_user_id, today);
    if totals.income > 0 and totals.spending > totals.income and netra_private.push_enqueue(p_user_id, 'financial_alerts',
      'Spending is above your income', 'Your recorded spending has passed your planned income for this cycle. Open NetraOS to review it.',
      'power-up', 'overspend:' || totals.cycle_start, p_now + interval '24 hours') then queued := queued + 1; end if;
  end if;
  return queued;
end;
$$;

create or replace function netra_private.push_prepare(p_limit integer, p_now timestamptz default now())
returns integer language plpgsql
set search_path = pg_catalog, netra_private as $$
declare target uuid; queued integer := 0;
begin
  delete from netra_private.push_outbox where created_at < p_now - interval '90 days';
  for target in
    select p.user_id from netra_private.push_notification_preferences p
    where (p.financial_alerts or p.reminders)
      and (p.last_prepared_at is null or p.last_prepared_at < p_now - interval '14 minutes')
      and exists (select 1 from netra_private.push_devices d where d.user_id = p.user_id and d.status = 'active' and d.app_consent)
    order by p.last_prepared_at nulls first limit p_limit for update of p skip locked
  loop
    -- One account with unreadable data must not stop everyone else's reminders.
    begin
      queued := queued + netra_private.push_prepare_user(target, p_now);
    exception when others then
      raise warning 'push_prepare skipped one account: %', sqlstate;
    end;
    update netra_private.push_notification_preferences set last_prepared_at = p_now where user_id = target;
  end loop;
  return queued;
end;
$$;

-- ---- Delivery -------------------------------------------------------------
create or replace function netra_private.push_claim(p_limit integer, p_now timestamptz default now())
returns table (delivery_id bigint, claim_token uuid, user_id uuid, client_instance_id uuid, fid text,
  title text, body text, page text, tag text, ttl_seconds integer)
language plpgsql set search_path = pg_catalog, netra_private as $$
#variable_conflict use_column
begin
  -- Preferences, consent and device state are checked again at the last moment.
  update netra_private.push_deliveries x set status = 'skipped', updated_at = p_now, error_code = case
      when o.expires_at <= p_now then 'EXPIRED' when x.attempts >= 5 then 'GAVE_UP'
      when not netra_private.push_wants(x.user_id, o.category) then 'TURNED_OFF' else 'DEVICE_INACTIVE' end
    from netra_private.push_outbox o, netra_private.push_devices d
    where o.id = x.outbox_id and d.user_id = x.user_id and d.client_instance_id = x.client_instance_id
      and x.status in ('pending','sending') and x.next_attempt_at <= p_now
      and (o.expires_at <= p_now or x.attempts >= 5 or not netra_private.push_wants(x.user_id, o.category)
        or d.status <> 'active' or not d.app_consent or d.fid is null);

  return query
  with due as (
    select x.id from netra_private.push_deliveries x join netra_private.push_outbox o on o.id = x.outbox_id
    where x.status in ('pending','sending') and x.next_attempt_at <= p_now and x.attempts < 5 and o.expires_at > p_now
      -- Security alerts go out at any hour; everything else waits for daytime.
      and (o.category = 'account_security'
        or extract(hour from p_now at time zone netra_private.push_time_zone(x.user_id)) between 8 and 19)
    order by (o.category = 'account_security') desc, x.next_attempt_at
    limit least(greatest(p_limit, 1), 100) for update of x skip locked
  ), claimed as (
    -- next_attempt_at doubles as the lease: an unfinished send is retried after it.
    update netra_private.push_deliveries x set status = 'sending', attempts = x.attempts + 1,
      claim_token = gen_random_uuid(), next_attempt_at = p_now + interval '5 minutes', updated_at = p_now
    from due where x.id = due.id returning x.*
  )
  select c.id, c.claim_token, c.user_id, c.client_instance_id, d.fid, o.title, o.body, o.page, o.dedupe_key,
    greatest(60, extract(epoch from o.expires_at - p_now)::integer)
  from claimed c join netra_private.push_outbox o on o.id = c.outbox_id
    join netra_private.push_devices d on d.user_id = c.user_id and d.client_instance_id = c.client_instance_id
  where d.fid is not null;
end;
$$;

-- Firebase says this installation no longer exists. The user's consent stands,
-- so the device goes back to "pending" and registers again when it next opens
-- NetraOS. Lock order matches the other device functions.
create or replace function netra_private.push_release_dead_device(p_user_id uuid, p_client_instance_id uuid, p_fid text)
returns boolean language plpgsql
set search_path = pg_catalog, netra_private as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('netra-push-user:' || p_user_id::text, 0));
  perform pg_advisory_xact_lock_shared(hashtextextended('netra-push-keyring', 0));
  perform pg_advisory_xact_lock(hashtextextended('netra-push-fid:' || p_fid, 0));
  update netra_private.push_devices set status = 'pending', fid = null, updated_at = now()
    where user_id = p_user_id and client_instance_id = p_client_instance_id and status = 'active' and fid = p_fid;
  if not found then return false; end if;
  delete from netra_private.push_device_fingerprints where user_id = p_user_id and client_instance_id = p_client_instance_id;
  return true;
end;
$$;

create or replace function public.push_prepare_notifications()
returns integer language sql security definer set search_path = pg_catalog, netra_private as $$
  select netra_private.push_prepare(500);
$$;

create or replace function public.push_claim_deliveries(p_limit integer)
returns table (delivery_id bigint, claim_token uuid, user_id uuid, client_instance_id uuid, fid text,
  title text, body text, page text, tag text, ttl_seconds integer)
language sql security definer set search_path = pg_catalog, netra_private as $$
  select * from netra_private.push_claim(p_limit);
$$;

create or replace function public.push_complete_delivery(p_delivery_id bigint, p_claim_token uuid, p_outcome text, p_error_code text default null, p_fid text default null)
returns boolean language plpgsql security definer set search_path = pg_catalog, netra_private as $$
declare row_data netra_private.push_deliveries%rowtype;
begin
  if p_outcome is null or p_outcome not in ('sent','retry','failed','unregistered') then raise exception using errcode = '22023'; end if;
  update netra_private.push_deliveries set
      status = case when p_outcome = 'sent' then 'sent' when p_outcome = 'retry' and attempts < 5 then 'pending' else 'failed' end,
      next_attempt_at = case when p_outcome = 'retry'
        then now() + (array[interval '1 minute', interval '5 minutes', interval '20 minutes', interval '1 hour', interval '1 hour'])[least(attempts, 5)]
        else next_attempt_at end,
      error_code = case when p_outcome = 'sent' then null else left(p_error_code, 64) end, claim_token = null, updated_at = now()
    where id = p_delivery_id and claim_token = p_claim_token and status = 'sending' returning * into row_data;
  -- A late answer for a claim that has since been taken over changes nothing.
  if not found then return false; end if;
  if p_outcome = 'unregistered' and p_fid is not null then
    perform netra_private.push_release_dead_device(row_data.user_id, row_data.client_instance_id, p_fid);
  end if;
  return true;
end;
$$;

create or replace function public.push_mark_unregistered(p_user_id uuid, p_client_instance_id uuid, p_fid text)
returns boolean language sql security definer set search_path = pg_catalog, netra_private as $$
  select netra_private.push_release_dead_device(p_user_id, p_client_instance_id, p_fid);
$$;

-- Reminders follow the clock of the browser the user last opened.
create or replace function public.push_set_time_zone(p_time_zone text)
returns boolean language plpgsql security definer set search_path = pg_catalog, netra_private, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_time_zone is null or length(p_time_zone) > 64 or not exists (select 1 from pg_timezone_names where name = p_time_zone) then return false; end if;
  insert into netra_private.push_notification_preferences(user_id, time_zone) values (uid, p_time_zone)
    on conflict (user_id) do update set time_zone = excluded.time_zone
    where push_notification_preferences.time_zone <> excluded.time_zone;
  return true;
end;
$$;

-- ---- Account and security alerts ------------------------------------------
create or replace function netra_private.push_on_auth_user_change()
returns trigger language plpgsql security definer set search_path = pg_catalog, netra_private as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    perform netra_private.push_enqueue(new.id, 'account_security', 'Your password was changed',
      'If this wasn’t you, reset your password now.', 'settings', 'password:' || clock_timestamp(), now() + interval '24 hours');
  end if;
  if new.email is distinct from old.email then
    perform netra_private.push_enqueue(new.id, 'account_security', 'Your sign-in email was changed',
      'If this wasn’t you, contact NetraOS support now.', 'settings', 'email:' || clock_timestamp(), now() + interval '24 hours');
  end if;
  return null;
exception when others then
  -- An alert must never block a password or email change.
  raise warning 'push security alert skipped: %', sqlstate;
  return null;
end;
$$;
drop trigger if exists netraos_push_security_alert on auth.users;
create trigger netraos_push_security_alert after update of encrypted_password, email on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email)
  execute function netra_private.push_on_auth_user_change();

create or replace function netra_private.push_on_device_added()
returns trigger language plpgsql security definer set search_path = pg_catalog, netra_private as $$
begin
  perform netra_private.push_enqueue(new.user_id, 'account_security', 'New device added',
    'Another browser can now get your NetraOS notifications. If it isn’t yours, remove it in Settings.',
    'settings', 'device:' || new.client_instance_id, now() + interval '24 hours', new.client_instance_id);
  return null;
exception when others then
  raise warning 'push device alert skipped: %', sqlstate;
  return null;
end;
$$;
drop trigger if exists push_device_added_alert on netra_private.push_devices;
create trigger push_device_added_alert after update of status on netra_private.push_devices
  for each row when (new.status = 'active' and old.status = 'pending' and old.last_registered_at is null)
  execute function netra_private.push_on_device_added();

-- ---- Owner tools (SQL Editor only) ----------------------------------------
-- Product updates and offers, to people who turned that category on:
--   select netra_private.push_broadcast('product_updates', 'Title', 'Text', 'dashboard', 'unique-name');
-- Running it again with the same name never sends twice.
create or replace function netra_private.push_broadcast(p_category text, p_title text, p_body text, p_page text, p_name text)
returns integer language plpgsql set search_path = pg_catalog, netra_private as $$
declare target uuid; queued integer := 0;
begin
  if p_category is null or p_category not in ('product_updates','announcements_offers') then
    raise exception 'Use product_updates or announcements_offers.';
  end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'Give this message a unique name.'; end if;
  for target in select user_id from netra_private.push_notification_preferences loop
    if netra_private.push_enqueue(target, p_category, p_title, p_body, p_page, 'broadcast:' || p_name, now() + interval '3 days') then queued := queued + 1; end if;
  end loop;
  return queued;
end;
$$;

-- Runs every five minutes: asks the push-dispatch Edge Function to do its work.
create or replace function netra_private.push_trigger_dispatch()
returns void language plpgsql set search_path = pg_catalog, netra_private as $$
declare target text; secret text;
begin
  select function_url into target from netra_private.push_dispatch_config where singleton;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'netraos_push_dispatch_secret';
  if target is null or secret is null then return; end if;
  perform net.http_post(url := target, body := '{}'::jsonb, timeout_milliseconds := 60000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret));
end;
$$;

create or replace function netra_private.push_enable_schedule(p_project_url text)
returns text language plpgsql set search_path = pg_catalog, netra_private as $$
begin
  if p_project_url is null or p_project_url !~ '^https://[a-z0-9]+\.supabase\.co/?$' then
    raise exception 'Use your project URL, for example https://yourproject.supabase.co';
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'netraos_push_dispatch_secret' and length(decrypted_secret) >= 32) then
    raise exception 'First save the PUSH_DISPATCH_JOB_SECRET value in Vault as netraos_push_dispatch_secret (32 or more characters).';
  end if;
  execute 'create extension if not exists pg_cron';
  execute 'create extension if not exists pg_net with schema extensions';
  insert into netra_private.push_dispatch_config(singleton, function_url)
    values (true, rtrim(p_project_url, '/') || '/functions/v1/push-dispatch')
    on conflict (singleton) do update set function_url = excluded.function_url, updated_at = now();
  perform cron.schedule('netraos-push-dispatch', '*/5 * * * *', 'select netra_private.push_trigger_dispatch()');
  return 'Notifications are scheduled every 5 minutes.';
end;
$$;

create or replace function netra_private.push_disable_schedule()
returns text language plpgsql set search_path = pg_catalog, netra_private as $$
begin
  perform cron.unschedule('netraos-push-dispatch');
  return 'Scheduled notifications are stopped.';
end;
$$;

-- ---- Factory reset also clears push data ----------------------------------
create or replace function netra_private.push_forget_user(p_user_id uuid)
returns void language plpgsql set search_path = pg_catalog, netra_private as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('netra-push-user:' || p_user_id::text, 0));
  delete from netra_private.push_outbox where user_id = p_user_id;
  delete from netra_private.push_devices where user_id = p_user_id;
  delete from netra_private.push_device_operations where user_id = p_user_id;
  delete from netra_private.push_notification_preferences where user_id = p_user_id;
end;
$$;

-- Keep this identical to the copy in supabase/schema.sql.
create or replace function public.wipe_my_data()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  table_name text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  foreach table_name in array array[
    'user_profiles','user_settings','entries','incomes','budget_lines','spending',
    'goals','achievements','currency_rates','tax_profile','audit_log','consents','user_pins'
  ] loop
    execute format('delete from public.%I where user_id = $1', table_name) using auth.uid();
  end loop;
  -- Present only once the push notification migrations are installed.
  if to_regprocedure('netra_private.push_forget_user(uuid)') is not null then
    execute 'select netra_private.push_forget_user($1)' using auth.uid();
  end if;
end;
$$;

-- ---- Permissions ----------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'netra_private' and p.proname in ('push_safe_date','push_day_in_month','push_wants','push_time_zone','push_enqueue',
        'push_payday','push_income_due','push_cycle_totals','push_prepare_user','push_prepare','push_claim','push_release_dead_device','push_on_auth_user_change',
        'push_on_device_added','push_broadcast','push_trigger_dispatch','push_enable_schedule','push_disable_schedule','push_forget_user'))
      or (n.nspname = 'public' and p.proname in ('push_prepare_notifications','push_claim_deliveries','push_complete_delivery','push_mark_unregistered','push_set_time_zone'))
  loop
    execute format('alter function %s owner to postgres', f);
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function public.push_prepare_notifications(), public.push_claim_deliveries(integer),
  public.push_complete_delivery(bigint, uuid, text, text, text), public.push_mark_unregistered(uuid, uuid, text) to service_role;
grant execute on function public.push_set_time_zone(text) to authenticated;
revoke all on function public.wipe_my_data() from public, anon;
grant execute on function public.wipe_my_data() to authenticated;

notify pgrst, 'reload schema';
