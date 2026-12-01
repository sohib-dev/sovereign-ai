-- Supabase schema for Sovereign AI Web Builder persisted websites
create extension if not exists pgcrypto;

create table if not exists public.generated_websites (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  prompt text not null,
  category text not null default 'general',
  html_content text not null,
  user_email text,
  created_at timestamptz not null default now()
);

create index if not exists generated_websites_slug_idx
  on public.generated_websites (slug);

create index if not exists generated_websites_created_at_idx
  on public.generated_websites (created_at desc);

alter table public.generated_websites enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.generated_websites to service_role;
grant select on table public.generated_websites to anon, authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'generated_websites'
      and policyname = 'Public read generated_websites'
  ) then
    create policy "Public read generated_websites"
      on public.generated_websites
      for select
      using (true);
  end if;
end
$$;
