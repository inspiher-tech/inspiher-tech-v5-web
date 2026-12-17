-- InspiHER{Tech} V5.0 — Final-Day Check-In Audit Logs & Atomic Idempotent Check-In RPC
-- Migration 0003: idempotent upgrade safe to run after 0001 and 0002.

create table if not exists public.checkin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  member_code text not null,
  team_code text not null,
  operator_username text not null,
  operator_display_name text not null,
  status text not null check (status in ('CHECKED_IN_NOW', 'ALREADY_CHECKED_IN', 'INVALID_PASS')),
  source text not null check (source in ('qr_url', 'qr_camera', 'qr_legacy', 'manual_code', 'manual_button')),
  scanned_at timestamptz not null default now()
);

create index if not exists idx_checkin_audit_logs_scanned_at
  on public.checkin_audit_logs (scanned_at desc);

create index if not exists idx_checkin_audit_logs_member_code
  on public.checkin_audit_logs (member_code, scanned_at desc);

create index if not exists idx_checkin_audit_logs_operator
  on public.checkin_audit_logs (operator_username, scanned_at desc);

alter table public.checkin_audit_logs enable row level security;

revoke all on table public.checkin_audit_logs from anon, authenticated, public;
grant all on table public.checkin_audit_logs to service_role;

create or replace function public.perform_member_checkin(
  p_member_code text,
  p_operator_username text,
  p_operator_display_name text,
  p_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(p_member_code));
  v_op_user text := coalesce(nullif(lower(btrim(p_operator_username)), ''), 'unknown');
  v_op_name text := coalesce(nullif(btrim(p_operator_display_name), ''), 'Desk Operator');
  v_source text := lower(btrim(coalesce(p_source, '')));
  v_member record;
  v_team record;
  v_original_op record;
begin
  if v_source not in ('qr_url', 'qr_camera', 'qr_legacy', 'manual_code', 'manual_button') then
    raise exception 'INVALID_CHECKIN_SOURCE';
  end if;

  -- Atomic conditional update: only first check-in succeeds without overwriting checked_in_at
  update public.team_members m
  set
    checked_in = true,
    checked_in_at = now()
  where m.member_code = v_code
    and m.checked_in = false
  returning
    m.id,
    m.team_id,
    m.member_code,
    m.member_order,
    m.role,
    m.preferred_name,
    m.campus_id,
    m.checked_in_at
  into v_member;

  if found then
    select
      t.team_code,
      t.team_name,
      t.university_name,
      t.team_size
    into v_team
    from public.teams t
    where t.id = v_member.team_id;

    insert into public.checkin_audit_logs (
      member_code,
      team_code,
      operator_username,
      operator_display_name,
      status,
      source,
      scanned_at
    )
    values (
      v_member.member_code,
      v_team.team_code,
      v_op_user,
      v_op_name,
      'CHECKED_IN_NOW',
      v_source,
      v_member.checked_in_at
    );

    return jsonb_build_object(
      'status', 'CHECKED_IN_NOW',
      'member_code', v_member.member_code,
      'member_order', v_member.member_order,
      'role', v_member.role,
      'preferred_name', v_member.preferred_name,
      'campus_id', v_member.campus_id,
      'team_code', v_team.team_code,
      'team_name', v_team.team_name,
      'university_name', v_team.university_name,
      'team_size', v_team.team_size,
      'checked_in_at', v_member.checked_in_at,
      'checked_in_by_username', v_op_user,
      'checked_in_by_name', v_op_name
    );
  end if;

  -- Not updated: check if member already checked in earlier vs unknown code
  select
    m.member_code,
    m.member_order,
    m.role,
    m.preferred_name,
    m.campus_id,
    m.checked_in_at,
    t.team_code,
    t.team_name,
    t.university_name,
    t.team_size
  into v_member
  from public.team_members m
  inner join public.teams t on t.id = m.team_id
  where m.member_code = v_code
  limit 1;

  if found then
    select
      l.operator_username,
      l.operator_display_name
    into v_original_op
    from public.checkin_audit_logs l
    where l.member_code = v_member.member_code
      and l.status = 'CHECKED_IN_NOW'
    order by l.scanned_at asc
    limit 1;

    insert into public.checkin_audit_logs (
      member_code,
      team_code,
      operator_username,
      operator_display_name,
      status,
      source
    )
    values (
      v_member.member_code,
      v_member.team_code,
      v_op_user,
      v_op_name,
      'ALREADY_CHECKED_IN',
      v_source
    );

    return jsonb_build_object(
      'status', 'ALREADY_CHECKED_IN',
      'member_code', v_member.member_code,
      'member_order', v_member.member_order,
      'role', v_member.role,
      'preferred_name', v_member.preferred_name,
      'campus_id', v_member.campus_id,
      'team_code', v_member.team_code,
      'team_name', v_member.team_name,
      'university_name', v_member.university_name,
      'team_size', v_member.team_size,
      'checked_in_at', v_member.checked_in_at,
      'checked_in_by_username', v_original_op.operator_username,
      'checked_in_by_name', coalesce(v_original_op.operator_display_name, 'Previous Desk Operator')
    );
  end if;

  insert into public.checkin_audit_logs (
    member_code,
    team_code,
    operator_username,
    operator_display_name,
    status,
    source
  )
  values (
    v_code,
    'UNKNOWN',
    v_op_user,
    v_op_name,
    'INVALID_PASS',
    v_source
  );

  return jsonb_build_object(
    'status', 'NOT_FOUND',
    'member_code', v_code
  );
end;
$$;

revoke all on function public.perform_member_checkin(text, text, text, text) from anon, authenticated, public;
grant execute on function public.perform_member_checkin(text, text, text, text) to service_role;

