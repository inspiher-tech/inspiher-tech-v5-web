-- InspiHER{Tech} V5.0 — Hardened Team Registration Schema & RLS
-- Run in Supabase SQL Editor or via Supabase CLI migrations.

create extension if not exists pgcrypto;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  team_code text not null unique,
  team_name text not null,
  team_name_normalized text not null unique,
  team_size smallint not null check (team_size in (2, 3)),
  university_selection text not null,
  university_name text not null,
  university_name_normalized text not null,
  leader_email text not null,
  qr_payload text not null,
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  role text not null check (role in ('leader', 'member_01', 'member_02')),
  member_order smallint not null check (member_order in (1, 2, 3)),
  preferred_name text not null,
  personal_email text not null unique,
  whatsapp_number text not null,
  campus_id text not null,
  campus_id_normalized text not null,
  university_name text not null,
  university_name_normalized text not null,
  created_at timestamptz not null default now(),
  constraint uq_team_member_order unique (team_id, member_order),
  constraint uq_team_member_role unique (team_id, role),
  constraint uq_university_campus_id unique (university_name_normalized, campus_id_normalized)
);

create index if not exists idx_teams_created_at on public.teams (created_at desc);
create index if not exists idx_team_members_team_id on public.team_members (team_id);

-- Export-ready relational view for clean CSV / XLSX export from Supabase Dashboard or server tooling
drop view if exists public.team_registrations_export;

create view public.team_registrations_export
with (security_invoker = true) as
select
  t.team_code,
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
  m.campus_id
from public.teams t
inner join public.team_members m on m.team_id = t.id
order by t.created_at desc, m.member_order asc;

-- Strict Row Level Security: enable RLS and revoke all client/public privileges.
-- Only server-side Next.js API routes using SUPABASE_SERVICE_ROLE_KEY may access these tables.
alter table public.teams enable row level security;
alter table public.team_members enable row level security;

revoke all on table public.teams from anon, authenticated, public;
revoke all on table public.team_members from anon, authenticated, public;
revoke all on public.team_registrations_export from anon, authenticated, public;

