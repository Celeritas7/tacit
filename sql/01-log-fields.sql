-- tacit PR 2: fields for the "Log what happened" form.
-- Run in the General_apps project: SQL Editor -> New query -> paste all -> Run.
-- Only adds columns and removes unused permissions. Safe to run twice. No rows are changed.
begin;

alter table public.psychology_incidents
  add column if not exists who text,
  add column if not exists place text,
  add column if not exists what_i_said text,
  add column if not exists how_it_went text,
  add column if not exists how_i_felt text,
  add column if not exists called_failure text
    constraint psychology_incidents_called_failure_check
    check (called_failure in ('yes', 'partly', 'no')),
  add column if not exists next_time text;

-- Row-level security already limits every table to its owner. These tables are never
-- used signed out, so signed-out visitors lose table access altogether as well.
revoke all on
  public.psychology_history, public.psychology_incidents, public.psychology_lens_notes,
  public.psychology_patterns, public.psychology_pattern_links, public.psychology_topics,
  public.psychology_questions, public.psychology_reframes
from anon;

-- The apps never use these, and TRUNCATE would ignore row-level security.
revoke truncate, trigger, references on
  public.psychology_history, public.psychology_incidents, public.psychology_lens_notes,
  public.psychology_patterns, public.psychology_pattern_links, public.psychology_topics,
  public.psychology_questions, public.psychology_reframes
from authenticated;

commit;

notify pgrst, 'reload schema';

-- Check: expect new_columns = 7, signed_out_access = false, rls_on = true.
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'psychology_incidents'
      and column_name in ('who', 'place', 'what_i_said', 'how_it_went', 'how_i_felt', 'called_failure', 'next_time')) as new_columns,
  has_table_privilege('anon', 'public.psychology_incidents', 'select') as signed_out_access,
  (select relrowsecurity from pg_class where oid = 'public.psychology_incidents'::regclass) as rls_on;
