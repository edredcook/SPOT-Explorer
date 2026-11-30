-- SPOT Explorer download registrations. SPOT-only tables in the shared
-- Supabase project; written by the Flask server with the secret key.
-- Row level security is on with no policies, so the publishable key and
-- signed-in users (including COP31 users) can neither read nor write them.

create table if not exists public.spot_download_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 254),
  organisation text not null check (char_length(organisation) between 1 and 200),
  sector text check (sector is null or char_length(sector) <= 100),
  purpose text not null check (char_length(purpose) between 1 and 1000),
  release_emails boolean not null default false,
  unsubscribed_at timestamptz,
  release text not null check (char_length(release) <= 64)
);
comment on table public.spot_download_registrations is 'SPOT Explorer: people who filled in the download form (server-side writes only).';
create index if not exists spot_download_registrations_email_idx on public.spot_download_registrations (lower(email));
create index if not exists spot_download_registrations_created_idx on public.spot_download_registrations (created_at desc);

create table if not exists public.spot_download_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  registration_id uuid references public.spot_download_registrations (id) on delete cascade,
  kind text not null check (kind in ('registered', 'download', 'snapshot', 'municipal')),
  detail text check (detail is null or char_length(detail) <= 1000),
  release text not null check (char_length(release) <= 64)
);
comment on table public.spot_download_events is 'SPOT Explorer: one row per gated file download (server-side writes only).';
create index if not exists spot_download_events_registration_idx on public.spot_download_events (registration_id);
create index if not exists spot_download_events_created_idx on public.spot_download_events (created_at desc);

alter table public.spot_download_registrations enable row level security;
alter table public.spot_download_events enable row level security;
revoke all on table public.spot_download_registrations from anon, authenticated;
revoke all on table public.spot_download_events from anon, authenticated;
grant select, insert, update, delete on table public.spot_download_registrations to service_role;
grant select, insert on table public.spot_download_events to service_role;
