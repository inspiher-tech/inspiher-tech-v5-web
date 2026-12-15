-- InspiHER{Tech} V5.0 — Atomic Registration Transaction, Sequential INSPT Codes,
-- Member QR Tickets (#1..#3) & Final-Day Attendance Tracking
-- Migration 0002: idempotent upgrade safe to re-run cleanly in Supabase SQL Editor.

create sequence if not exists public.team_code_seq
  as bigint
  increment by 1
  minvalue 1
  start with 1
  cache 1;

-- Drop dependent view cleanly first so column order/additions never trigger 42P16
drop view if exists public.team_registrations_export;

-- Update email_status constraint and normalize stored team leader email
alter table public.teams
  drop constraint if exists teams_email_status_check;

alter table public.teams
  add constraint teams_email_status_check
  check (email_status in ('pending', 'sent', 'partial', 'failed'));

update public.teams
set
  leader_email = lower(btrim(leader_email)),
  team_name_normalized = lower(btrim(team_name)),
  university_name_normalized = lower(btrim(university_name))
where
  leader_email <> lower(btrim(leader_email))
  or team_name_normalized <> lower(btrim(team_name))
  or university_name_normalized <> lower(btrim(university_name));

alter table public.teams
  drop constraint if exists chk_teams_leader_email_norm;

alter table public.teams
  add constraint chk_teams_leader_email_norm
  check (leader_email = lower(btrim(leader_email)));

-- Remove redundant generated email column/index in favor of canonical normalized personal_email
drop index if exists public.uq_team_members_personal_email_norm;

alter table public.team_members
  drop column if exists personal_email_normalized;

update public.team_members
set
  personal_email = lower(btrim(personal_email)),
  campus_id_normalized = upper(btrim(campus_id)),
  university_name_normalized = lower(btrim(university_name))
where
  personal_email <> lower(btrim(personal_email))
  or campus_id_normalized <> upper(btrim(campus_id))
  or university_name_normalized <> lower(btrim(university_name));

alter table public.team_members
  drop constraint if exists chk_team_members_email_norm;

alter table public.team_members
  add constraint chk_team_members_email_norm
  check (personal_email = lower(btrim(personal_email)));

-- Add member QR ticket columns and final-day attendance tracking columns
alter table public.team_members
  add column if not exists member_code text,
  add column if not exists qr_payload text,
  add column if not exists checked_in boolean not null default false,
  add column if not exists checked_in_at timestamptz null;

update public.team_members m
set member_code = t.team_code || '#' || m.member_order
from public.teams t
where m.team_id = t.id
  and m.member_code is null;

alter table public.team_members
  alter column member_code set not null;

create unique index if not exists uq_team_members_member_code
  on public.team_members (member_code);

create index if not exists idx_team_members_checked_in
  on public.team_members (checked_in, checked_in_at)
  where checked_in = true;

-- Recreate export view with member ticket code and attendance tracking fields
create view public.team_registrations_export
with (security_invoker = true) as
select
  t.team_code,
  m.member_code,
  t.team_name,
  t.team_size,
  t.university_name,
  t.email_status,
  t.created_at as registered_at,
  m.member_order,
  m.role,
  m.preferred_name as certificate_name,
  m.personal_email,
  m.whatsapp_number,
  m.campus_id,
  m.checked_in,
  m.checked_in_at
from public.teams t
inner join public.team_members m on m.team_id = t.id
order by t.created_at desc, m.member_order asc;

-- Maintain strict RLS / privilege isolation
revoke all on sequence public.team_code_seq from anon, authenticated, public;
revoke all on table public.teams from anon, authenticated, public;
revoke all on table public.team_members from anon, authenticated, public;
revoke all on table public.team_registrations_export from anon, authenticated, public;

create or replace function public.next_inspiher_team_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  seq_val bigint;
  candidate text;
begin
  loop
    seq_val := nextval('public.team_code_seq');
    candidate := 'INSPT-' || lpad(seq_val::text, 4, '0');
    exit when not exists (
      select 1 from public.teams where team_code = candidate
    );
  end loop;
  return candidate;
end;
$$;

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

  if p_preferred_team_code is not null and btrim(p_preferred_team_code) <> '' then
    if exists (select 1 from public.teams where team_code = btrim(p_preferred_team_code)) then
      v_team_code := public.next_inspiher_team_code();
    else
      v_team_code := btrim(p_preferred_team_code);
    end if;
  else
    v_team_code := public.next_inspiher_team_code();
  end if;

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
    email_status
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
    'pending'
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
      qr_payload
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
      v_member_qr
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

revoke all on function public.next_inspiher_team_code() from anon, authenticated, public;
revoke all on function public.create_team_registration_tx(text, text, smallint, text, text, text, text, jsonb, text) from anon, authenticated, public;
grant execute on function public.next_inspiher_team_code() to service_role;
grant execute on function public.create_team_registration_tx(text, text, smallint, text, text, text, text, jsonb, text) to service_role;
