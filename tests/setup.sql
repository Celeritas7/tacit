-- Stand-in for the parts of Supabase the access test needs. Throwaway database only.
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

do $$
declare t text;
begin
  foreach t in array array['history','incidents','lens_notes','patterns','pattern_links','topics','questions','reframes'] loop
    execute format('create table public.psychology_%s (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null default auth.uid() references auth.users on delete cascade)', t);
    execute format('alter table public.psychology_%s enable row level security', t);
    execute format('create policy psychology_%1$s_owner on public.psychology_%1$s for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('grant all on public.psychology_%s to anon, authenticated', t);
  end loop;
end $$;

alter table public.psychology_incidents
  add occurred_at timestamptz not null default now(), add title text not null,
  add what_happened text, add before_state text, add the_moment text, add after_cost text, add echoes text,
  add intensity smallint check (intensity between 1 and 5), add source text not null default 'self',
  add tags text[] not null default '{}', add created_at timestamptz not null default now(),
  add updated_at timestamptz not null default now();
