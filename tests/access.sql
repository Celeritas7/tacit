-- Account A writes an entry; account B and a signed-out visitor try to reach it.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.psychology_incidents (id, title, who, called_failure)
  values ('11111111-1111-1111-1111-111111111111', 'sample', 'M.', 'partly');

do $$ begin
  assert (select count(*) from public.psychology_incidents) = 1, 'owner cannot read own entry';
  begin
    insert into public.psychology_incidents (title, called_failure) values ('sample', 'maybe');
    raise exception 'an invalid answer was accepted';
  exception when check_violation then null; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ declare n int; begin
  assert (select count(*) from public.psychology_incidents) = 0, 'B can read A''s entry';
  update public.psychology_incidents set who = 'x'; get diagnostics n = row_count;
  assert n = 0, 'B can change A''s entry';
  delete from public.psychology_incidents; get diagnostics n = row_count;
  assert n = 0, 'B can delete A''s entry';
  begin
    insert into public.psychology_incidents (title, user_id) values ('sample', '00000000-0000-0000-0000-00000000000a');
    raise exception 'B can write as A';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.psychology_incidents (id, title) values ('11111111-1111-1111-1111-111111111111', 'x')
      on conflict (id) do update set title = excluded.title;
    raise exception 'B can overwrite A''s entry by id';
  exception when insufficient_privilege then null; end;
  begin
    truncate public.psychology_incidents;
    raise exception 'a signed-in account can truncate';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
set role anon;
do $$ declare t text; begin
  foreach t in array array['history','incidents','lens_notes','patterns','pattern_links','topics','questions','reframes'] loop
    begin
      execute format('select 1 from public.psychology_%s', t);
      raise exception 'signed-out visitors can query psychology_%', t;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;

reset role;
do $$ begin
  assert (select who from public.psychology_incidents) = 'M.', 'A''s entry was altered';
end $$;
\echo 'PASS: entries are private to their owner'
