-- Optional Supabase schema for user-isolated chat sessions sync
create extension if not exists pgcrypto;

create table if not exists public.chat_sessions (
  id text primary key,
  user_scope text not null,
  title text not null,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_sessions_user_scope_idx
  on public.chat_sessions (user_scope, updated_at desc);

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.chat_sessions to service_role;
