-- Account Pulse — Supabase schema
-- Run once in the Supabase SQL editor. The app falls back to the built-in
-- sample dataset until these tables exist and are populated.

-- Clients: one row per client, the whole client object stored as JSON.
create table if not exists ap_clients (
  id   text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

-- Outcome log: what happened to each recommendation (feeds phase-5 learning).
create table if not exists ap_outcomes (
  id          uuid primary key,
  "clientId"  text not null,
  "clientName" text not null,
  action      text not null,
  result      text not null check (result in ('accepted','declined','saved','lost','pending')),
  note        text default '',
  "recordedAt" timestamptz not null default now()
);

-- Row-level security: lock down and let the service role (server) through.
alter table ap_clients  enable row level security;
alter table ap_outcomes enable row level security;

-- Allow signed-in users to read; writes go through the server (service role,
-- which bypasses RLS). Adjust to your org's auth model.
create policy "read clients"  on ap_clients  for select using (auth.role() = 'authenticated');
create policy "read outcomes" on ap_outcomes for select using (auth.role() = 'authenticated');

-- To seed the sample clients, POST them from the app's seed, or insert JSON here:
-- insert into ap_clients (id, data) values ('abcoffee', '{ ... }'::jsonb) on conflict (id) do update set data = excluded.data;
