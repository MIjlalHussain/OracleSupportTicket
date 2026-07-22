-- Supabase demo schema for Oracle Support Portal
-- Create this in your free Supabase project SQL editor.

create table if not exists public.tickets (
  id text primary key,
  requestername text,
  email text,
  department text,
  contact text,
  category text,
  module text,
  subject text,
  description text,
  priority text,
  status text,
  unread boolean default true,
  createdat text,
  updatedat text,
  conversations jsonb default '[]'::jsonb
);

alter table public.tickets enable row level security;

create policy "Allow public read access"
on public.tickets
for select
using (true);

create policy "Allow public insert access"
on public.tickets
for insert
with check (true);

create policy "Allow public update access"
on public.tickets
for update
using (true)
with check (true);

create policy "Allow public delete access"
on public.tickets
for delete
using (true);

-- Optional: easiest demo mode, fully public for test use
alter table public.tickets
  owner to postgres;
