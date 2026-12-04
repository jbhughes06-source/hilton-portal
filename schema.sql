-- Run this in the Supabase SQL Editor

create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text,
  status text check (status in ('pending', 'completed')) default 'pending',
  grade text,
  feedback text,
  due_date date,
  completed_date date,
  created_at timestamp with time zone default now()
);

-- Enable Row Level Security
alter table assignments enable row level security;

-- Allow logged-in users to read all assignments (we can tighten this later)
create policy "Allow authenticated read" on assignments
  for select using (auth.role() = 'authenticated');

-- Optional: allow inserts/updates for authenticated users (for a teacher view later)
create policy "Allow authenticated insert" on assignments
  for insert with check (auth.role() = 'authenticated');

create policy "Allow authenticated update" on assignments
  for update using (auth.role() = 'authenticated');
