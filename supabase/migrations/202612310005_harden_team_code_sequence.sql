-- InspiHER{Tech} V5.0 — Concurrency-Safe, Non-Reusing Team Code Sequence Hardening
-- Migration 0005: strictly idempotent and safe to run after 0001–0004.
-- Ensures deleted/retired INSPT-XXXX / INPT-XXXX codes are NEVER reused so past
-- QR passes, emails, and certificate records can never collide with new registrations.

-- 0. Ensure sequence exists with expected definition (safe no-op if already created in 0002)
create sequence if not exists public.team_code_seq
  as bigint
  increment by 1
  minvalue 1
  start with 1
  cache 1;

-- 1. Permanent tombstone registry of retired/deleted team codes
create table if not exists public.retired_team_codes (
  team_code text primary key,
  retired_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_retired_team_codes_norm'
      and conrelid = 'public.retired_team_codes'::regclass
  ) then
    alter table public.retired_team_codes
      add constraint chk_retired_team_codes_norm
      check (team_code = upper(btrim(team_code)));
  end if;
end $$;

alter table public.retired_team_codes enable row level security;
revoke all on table public.retired_team_codes from anon, authenticated, public;
grant all on table public.retired_team_codes to service_role;

-- 2. Trigger to permanently retire normalized team_code whenever a row is deleted from public.teams
--    (AFTER DELETE trigger does not interfere with ON DELETE CASCADE on public.team_members)
create or replace function public.record_retired_team_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if old.team_code is not null and btrim(old.team_code) <> '' then
    v_code := regexp_replace(upper(btrim(old.team_code)), '^INPT-', 'INSPT-');
    insert into public.retired_team_codes (team_code)
    values (v_code)
    on conflict (team_code) do nothing;
  end if;
  return old;
end;
$$;

drop trigger if exists trg_record_retired_team_code on public.teams;

create trigger trg_record_retired_team_code
after delete on public.teams
for each row
execute function public.record_retired_team_code();

-- 3. Expression index for fast normalized audit-log lookups in next_inspiher_team_code()
create index if not exists idx_checkin_audit_logs_team_code_norm
  on public.checkin_audit_logs (upper(btrim(team_code)));

-- 4. Advance team_code_seq monotonically past all active, retired, and audited codes
--    (normalizes case, whitespace, and INPT- alias prefix; never steps backwards)
do $$
declare
  v_max_existing bigint := 0;
  v_seq_last bigint := 0;
  v_is_called boolean := false;
  v_target bigint := 0;
begin
  select coalesce(max(code_num), 0)
  into v_max_existing
  from (
    select substring(upper(btrim(team_code)) from '^(?:INSPT|INPT)-([0-9]+)$')::bigint as code_num
    from public.teams
    where upper(btrim(team_code)) ~ '^(INSPT|INPT)-[0-9]+$'
    union all
    select substring(upper(btrim(team_code)) from '^(?:INSPT|INPT)-([0-9]+)$')::bigint as code_num
    from public.retired_team_codes
    where upper(btrim(team_code)) ~ '^(INSPT|INPT)-[0-9]+$'
    union all
    select substring(upper(btrim(team_code)) from '^(?:INSPT|INPT)-([0-9]+)$')::bigint as code_num
    from public.checkin_audit_logs
    where upper(btrim(team_code)) ~ '^(INSPT|INPT)-[0-9]+$'
  ) all_codes;

  select last_value, is_called
  into v_seq_last, v_is_called
  from public.team_code_seq;

  if v_is_called then
    v_target := greatest(v_max_existing, v_seq_last);
  else
    v_target := v_max_existing;
  end if;

  if v_target > 0 then
    perform setval('public.team_code_seq', v_target, true);
  end if;
end $$;

-- 5. Harden sequence allocator to skip active, retired, and previously audited codes
--    (checks both INSPT- and INPT- normalized variants)
create or replace function public.next_inspiher_team_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  seq_val bigint;
  candidate text;
  alias_candidate text;
begin
  loop
    seq_val := nextval('public.team_code_seq');
    candidate := 'INSPT-' || lpad(seq_val::text, 4, '0');
    alias_candidate := 'INPT-' || lpad(seq_val::text, 4, '0');
    exit when not exists (
      select 1 from public.teams
      where upper(btrim(team_code)) in (candidate, alias_candidate)
    )
    and not exists (
      select 1 from public.retired_team_codes
      where upper(btrim(team_code)) in (candidate, alias_candidate)
    )
    and not exists (
      select 1 from public.checkin_audit_logs
      where upper(btrim(team_code)) in (candidate, alias_candidate)
    );
  end loop;
  return candidate;
end;
$$;

-- 6. Enforce strict sequence-only allocation inside create_team_registration_tx
--    (keeps exact 9-arg signature for backward compatibility; ignores p_preferred_team_code)
create or replace function public.create_team_registration_tx(
  p_team_name text,
  p_team_name_normalized text,
  p_team_size smallint,
  p_university_selection text,
  p_university_name text,
  p_university_name_normalized text,
  p_leader_email text,
  p_members jsonb,
  p_preferred_team_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_code text;
  v_team_id uuid;
  v_created_at timestamptz;
  v_team_name_clean text := btrim(p_team_name);
  v_team_name_norm text := lower(btrim(p_team_name_normalized));
  v_uni_name_clean text := btrim(p_university_name);
  v_uni_name_norm text := lower(btrim(p_university_name_normalized));
  v_member jsonb;
  v_order smallint;
  v_role text;
  v_member_code text;
  v_member_qr text;
  v_team_qr text;
  v_members_out jsonb := '[]'::jsonb;
begin
  if p_team_size not in (2, 3) then
    raise exception 'INVALID_TEAM_SIZE';
  end if;

  if jsonb_array_length(p_members) <> p_team_size then
    raise exception 'MEMBER_COUNT_MISMATCH';
  end if;

  -- Strictly allocate monotonically from sequence (never reuse preferred or deleted codes)
  v_team_code := public.next_inspiher_team_code();

  v_team_qr := jsonb_build_object(
    'event', 'InspiHER{Tech} V5.0',
    'teamCode', v_team_code,
    'teamName', v_team_name_clean,
    'university', v_uni_name_clean,
    'teamSize', p_team_size
  )::text;

  insert into public.teams (
    team_code,
    team_name,
    team_name_normalized,
    team_size,
    university_selection,
    university_name,
    university_name_normalized,
    leader_email,
    qr_payload,
    email_status,
    consent_accepted_at
  )
  values (
    v_team_code,
    v_team_name_clean,
    v_team_name_norm,
    p_team_size,
    btrim(p_university_selection),
    v_uni_name_clean,
    v_uni_name_norm,
    lower(btrim(p_leader_email)),
    v_team_qr,
    'pending',
    now()
  )
  returning id, created_at into v_team_id, v_created_at;

  for v_member in select * from jsonb_array_elements(p_members)
  loop
    v_order := (v_member->>'member_order')::smallint;
    v_role := v_member->>'role';
    v_member_code := v_team_code || '#' || v_order::text;
    v_member_qr := jsonb_build_object(
      'event', 'InspiHER{Tech} V5.0',
      'ticketCode', v_member_code,
      'teamCode', v_team_code,
      'memberOrder', v_order,
      'role', v_role,
      'preferredName', btrim(v_member->>'preferred_name'),
      'teamName', v_team_name_clean,
      'university', v_uni_name_clean
    )::text;

    insert into public.team_members (
      team_id,
      role,
      member_order,
      member_code,
      preferred_name,
      personal_email,
      whatsapp_number,
      campus_id,
      campus_id_normalized,
      university_name,
      university_name_normalized,
      qr_payload,
      email_status
    )
    values (
      v_team_id,
      v_role,
      v_order,
      v_member_code,
      btrim(v_member->>'preferred_name'),
      lower(btrim(v_member->>'personal_email')),
      btrim(v_member->>'whatsapp_number'),
      btrim(v_member->>'campus_id'),
      upper(btrim(v_member->>'campus_id')),
      v_uni_name_clean,
      v_uni_name_norm,
      v_member_qr,
      'pending'
    );

    v_members_out := v_members_out || jsonb_build_array(
      jsonb_build_object(
        'role', v_role,
        'member_order', v_order,
        'member_code', v_member_code,
        'qr_payload', v_member_qr
      )
    );
  end loop;

  return jsonb_build_object(
    'team_id', v_team_id,
    'team_code', v_team_code,
    'created_at', v_created_at,
    'qr_payload', v_team_qr,
    'members', v_members_out
  );
end;
$$;

-- 7. Strict least-privilege grants
revoke all on sequence public.team_code_seq from anon, authenticated, public;
grant usage, select on sequence public.team_code_seq to service_role;

revoke all on function public.record_retired_team_code() from anon, authenticated, public;
revoke all on function public.next_inspiher_team_code() from anon, authenticated, public;
revoke all on function public.create_team_registration_tx(text, text, smallint, text, text, text, text, jsonb, text) from anon, authenticated, public;
grant execute on function public.next_inspiher_team_code() to service_role;
grant execute on function public.create_team_registration_tx(text, text, smallint, text, text, text, text, jsonb, text) to service_role;
