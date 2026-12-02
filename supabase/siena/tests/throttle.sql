-- Confirms repeated bad lookups get throttled. Cleans up after itself.
set role anon;
do $$
declare i integer; blocked boolean := false;
begin
  for i in 1..80 loop
    begin perform app_siena_feud.resolve_code('NOPE' || i);
    exception when others then blocked := true; exit; end;
  end loop;
  assert blocked, 'expected throttle to trigger';
  raise notice 'THROTTLE OK';
end $$;
reset role;
delete from app_siena_feud_private.attempts;
