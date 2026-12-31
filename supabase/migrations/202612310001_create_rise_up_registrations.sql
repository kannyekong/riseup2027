-- Rise Up 2027 registration storage.
-- Public visitors submit through the register-rise-up Edge Function only.
create table if not exists public.rise_up_registrations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  gender text not null check (gender in ('Female', 'Male')),
  whatsapp text not null check (char_length(whatsapp) between 7 and 30),
  email text not null check (char_length(email) <= 254),
  occupation text not null check (char_length(occupation) between 1 and 120),
  describes_you text not null check (describes_you in ('Career person', 'Entrepreneur', 'Student', 'Other')),
  describes_you_other text not null default '',
  breakout_session text not null check (breakout_session in ('Financial Management', 'CV Review', 'Business Plan', 'LinkedIn Optimization')),
  question text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists rise_up_registrations_created_at_idx
  on public.rise_up_registrations (created_at desc);

create index if not exists rise_up_registrations_email_idx
  on public.rise_up_registrations (lower(email));

alter table public.rise_up_registrations enable row level security;

-- No public or authenticated access. The Edge Function uses the service role.
revoke all on table public.rise_up_registrations from anon, authenticated;
grant all on table public.rise_up_registrations to service_role;
