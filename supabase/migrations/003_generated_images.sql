-- Supabase schema for Studio generated images history
create extension if not exists pgcrypto;

create table if not exists public.generated_images (
  id uuid primary key default gen_random_uuid(),
  prompt text not null,
  image_url text not null,
  user_email text,
  created_at timestamptz not null default now()
);

create index if not exists generated_images_user_created_idx
  on public.generated_images (user_email, created_at desc);

alter table public.generated_images enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.generated_images to service_role;
grant select on table public.generated_images to anon, authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'generated_images'
      and policyname = 'Public read generated_images'
  ) then
    create policy "Public read generated_images"
      on public.generated_images
      for select
      using (true);
  end if;
end
$$;
