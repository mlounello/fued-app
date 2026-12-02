-- Behavioral smoke test. Run AFTER the migrations, as a superuser (e.g. SQL editor):
--   it switches to the anon role to prove what the public can and cannot do,
--   and deletes the throwaway game it creates.
set role anon;
do $$
declare
  g jsonb; edit text; host text; disp text; gid uuid;
  e jsonb; board1 uuid; ans1 uuid; ans2 uuid; p jsonb; s jsonb; n integer;
begin
  g := app_siena_feud.create_game('Smoke Test');
  edit := g->>'edit_code'; host := g->>'host_code'; disp := g->>'display_code'; gid := (g->>'game_id')::uuid;
  assert length(edit) = 12 and edit ~ '^[A-Z2-9]+$', 'code format';

  -- anon cannot touch tables or private helpers directly
  begin perform 1 from app_siena_feud.games; assert false, 'anon read games';
  exception when insufficient_privilege then null; end;
  begin perform app_siena_feud_private.generate_code(); assert false, 'anon private fn';
  exception when insufficient_privilege then null; end;

  -- save a game with 1 board / 2 answers
  e := app_siena_feud.save_game(edit, '{"title":"Smoke Test 2","team_1_name":"Reds"}'::jsonb,
    '[{"question_text":"Name a fruit","answers":[{"answer_text":"Apple","point_value":40},{"answer_text":"Banana","point_value":25}]}]'::jsonb);
  board1 := (e->'boards'->0->>'id')::uuid;
  ans1 := (e->'boards'->0->'answers'->0->>'id')::uuid;
  ans2 := (e->'boards'->0->'answers'->1->>'id')::uuid;
  assert e->'game'->>'team_1_name' = 'Reds', 'settings saved';

  -- roles
  assert app_siena_feud.resolve_code(edit)->>'role' = 'edit', 'edit role';
  assert app_siena_feud.resolve_code(upper(substr(host,1,4)||'-'||substr(host,5,4)||'-'||substr(host,9,4)))->>'role' = 'host', 'host role w/ dashes';
  assert app_siena_feud.resolve_code(lower(disp))->>'role' = 'display', 'display role';
  assert app_siena_feud.resolve_code('ZZZZZZZZZZZZ') is null, 'unknown code';

  -- host controls refuse a display code
  begin perform app_siena_feud.reveal_answer(disp, ans1, 'team_1'); assert false, 'display code hosted';
  exception when others then assert sqlerrm like '%not recognized%', sqlerrm; end;

  -- reveal scores once, display hides unrevealed answers
  s := app_siena_feud.reveal_answer(host, ans1, 'team_1');
  s := app_siena_feud.reveal_answer(host, ans1, 'team_1');
  assert (s->>'score_1')::int = 40, 'score applied exactly once';
  p := app_siena_feud.get_display_payload(disp);
  assert p->'boards'->0->'answers'->0->>'answer_text' = 'Apple', 'revealed text visible';
  assert p->'boards'->0->'answers'->1->>'answer_text' is null, 'unrevealed text hidden';
  assert p->'boards'->0->'answers'->1->>'point_value' is null, 'unrevealed points hidden';
  assert (app_siena_feud.get_host_payload(host)->'boards'->0->'answers'->1->>'answer_text') = 'Banana', 'host sees all';

  -- strikes clamp, screens, board change resets strikes
  perform app_siena_feud.adjust_strikes(host, 1); perform app_siena_feud.adjust_strikes(host, 1);
  perform app_siena_feud.adjust_strikes(host, 1); s := app_siena_feud.adjust_strikes(host, 1);
  assert (s->>'strikes_count')::int = 3, 'strikes max 3';
  s := app_siena_feud.change_board(host, board1);
  assert (s->>'strikes_count')::int = 0 and s->>'current_screen' = 'board', 'board change';
  begin perform app_siena_feud.set_screen(host, 'nope'); assert false; exception when others then null; end;

  -- editing keeps ids/reveals when ids are echoed back
  e := app_siena_feud.save_game(edit, '{}'::jsonb, jsonb_build_array(jsonb_build_object(
    'id', board1, 'question_text', 'Name a fruit', 'answers', jsonb_build_array(
      jsonb_build_object('id', ans1, 'answer_text', 'Apple', 'point_value', 40)))));
  assert jsonb_array_length(e->'boards'->0->'answers') = 1, 'answer removed';
  assert (app_siena_feud.get_host_payload(host)->'state'->>'score_1')::int = 40, 'score preserved';
  assert (app_siena_feud.get_display_payload(disp)->'boards'->0->'answers'->0->>'is_revealed')::boolean, 'reveal preserved';

  -- alias: display only, not code-shaped, unique
  perform app_siena_feud.set_alias(edit, 'Smoke-Test-Game');
  assert app_siena_feud.resolve_code('smoke-test-game')->>'role' = 'display', 'alias is display only';
  begin perform app_siena_feud.reveal_answer('smoke-test-game', ans1, 'none'); assert false;
  exception when others then assert sqlerrm like '%not recognized%'; end;
  begin perform app_siena_feud.set_alias(edit, 'abcd-efgh-jkmn'); assert false, 'code-like alias';
  exception when others then assert sqlerrm like '%look like a game code%', sqlerrm; end;
  begin perform app_siena_feud.set_alias(edit, 'a'); assert false, 'short alias';
  exception when others then assert sqlerrm like '%3-40%', sqlerrm; end;

  -- asset path must live under this game
  begin perform app_siena_feud.set_asset(edit, 'logo', 'games/other/x.png'); assert false;
  exception when others then assert sqlerrm like '%Invalid image path%'; end;
  perform app_siena_feud.set_asset(edit, 'logo', 'games/' || gid || '/logo.png');

  -- delete hides everything
  perform app_siena_feud.delete_game(edit);
  assert app_siena_feud.get_display_payload(disp) is null, 'deleted game gone';
  raise notice 'SMOKE TEST PASSED';
end $$;
reset role;
delete from app_siena_feud.games where title like 'Smoke Test%';
delete from app_siena_feud_private.attempts;
