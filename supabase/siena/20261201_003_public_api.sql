-- Public API: every function is SECURITY DEFINER and authorizes by code, not by login.
begin;

create or replace function app_siena_feud.create_game(p_title text default 'Untitled Game')
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_display text; v_host text; v_edit text; v_id uuid; v_try integer := 0;
begin
  perform app_siena_feud_private.throttle_check('create', 20, interval '1 hour');
  loop
    v_try := v_try + 1;
    v_display := app_siena_feud_private.generate_code();
    v_host := app_siena_feud_private.generate_code();
    v_edit := app_siena_feud_private.generate_code();
    begin
      insert into app_siena_feud.games (title, display_code, host_code_hash, edit_code_hash)
      values (
        coalesce(nullif(btrim(p_title), ''), 'Untitled Game'),
        v_display,
        app_siena_feud_private.hash_code(v_host),
        app_siena_feud_private.hash_code(v_edit))
      returning id into v_id;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise exception 'Could not create a game. Please try again.'; end if;
    end;
  end loop;
  perform app_siena_feud_private.throttle_record('create');
  -- Host and edit codes are returned ONCE; only their hashes are stored.
  return jsonb_build_object('game_id', v_id, 'display_code', v_display,
                            'host_code', v_host, 'edit_code', v_edit);
end $$;

-- Tells the client what a code (or friendly name) unlocks.
create or replace function app_siena_feud.resolve_code(p_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_hash text := app_siena_feud_private.hash_code(p_code);
  v_id uuid; v_role text; v_row record;
begin
  v_id := app_siena_feud_private.find_game(p_code, 'view');
  if v_id is null then return null; end if;
  select g.title, g.display_code, g.alias, g.host_code_hash, g.edit_code_hash
  into v_row from app_siena_feud.games g where g.id = v_id;
  v_role := case
    when v_row.edit_code_hash = v_hash then 'edit'
    when v_row.host_code_hash = v_hash then 'host'
    else 'display' end;
  return jsonb_build_object('role', v_role, 'game_id', v_id, 'title', v_row.title,
                            'display_code', v_row.display_code, 'alias', v_row.alias);
end $$;

create or replace function app_siena_feud.get_display_payload(p_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.find_game(p_code, 'view');
begin
  if v_id is null then return null; end if;
  return app_siena_feud_private.build_payload(v_id, false);
end $$;

create or replace function app_siena_feud.get_host_payload(p_host_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  return app_siena_feud_private.build_payload(v_id, true);
end $$;

create or replace function app_siena_feud.get_game_for_edit(p_edit_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
begin
  return app_siena_feud_private.build_payload(v_id, true) || (
    select jsonb_build_object('alias', g.alias, 'display_code', g.display_code)
    from app_siena_feud.games g where g.id = v_id);
end $$;

-- Replaces settings + boards atomically. Ids are kept when they belong to this game
-- (so live reveal state survives edits); anything omitted is deleted.
create or replace function app_siena_feud.save_game(p_edit_code text, p_game jsonb, p_boards jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
  v_board jsonb; v_answer jsonb;
  v_board_id uuid; v_answer_id uuid;
  v_bi integer; v_ai integer;
  v_keep_boards uuid[] := '{}'; v_keep_answers uuid[];
begin
  if p_boards is null or jsonb_typeof(p_boards) <> 'array' then
    raise exception 'Boards must be a list.';
  end if;
  if jsonb_array_length(p_boards) > 100 then raise exception 'A game can have at most 100 questions.'; end if;

  update app_siena_feud.games g set
    title = coalesce(nullif(btrim(p_game->>'title'), ''), g.title),
    team_1_name = coalesce(nullif(btrim(p_game->>'team_1_name'), ''), g.team_1_name),
    team_2_name = coalesce(nullif(btrim(p_game->>'team_2_name'), ''), g.team_2_name),
    show_team_names = coalesce((p_game->>'show_team_names')::boolean, g.show_team_names),
    show_scores = coalesce((p_game->>'show_scores')::boolean, g.show_scores),
    heading_font = coalesce(nullif(p_game->>'heading_font', ''), g.heading_font),
    subhead_font = coalesce(nullif(p_game->>'subhead_font', ''), g.subhead_font),
    body_font = coalesce(nullif(p_game->>'body_font', ''), g.body_font),
    brand_primary_color = coalesce(nullif(p_game->>'brand_primary_color', ''), g.brand_primary_color),
    brand_secondary_color = coalesce(nullif(p_game->>'brand_secondary_color', ''), g.brand_secondary_color),
    brand_accent_color = coalesce(nullif(p_game->>'brand_accent_color', ''), g.brand_accent_color),
    brand_background_color = coalesce(nullif(p_game->>'brand_background_color', ''), g.brand_background_color)
  where g.id = v_id;

  for v_bi in 0 .. jsonb_array_length(p_boards) - 1 loop
    v_board := p_boards -> v_bi;
    v_board_id := null;
    if v_board->>'id' is not null then
      update app_siena_feud.boards b
      set question_text = v_board->>'question_text', sort_order = v_bi + 1
      where b.id = (v_board->>'id')::uuid and b.game_id = v_id
      returning b.id into v_board_id;
    end if;
    if v_board_id is null then
      insert into app_siena_feud.boards (game_id, question_text, sort_order)
      values (v_id, v_board->>'question_text', v_bi + 1)
      returning id into v_board_id;
    end if;
    v_keep_boards := v_keep_boards || v_board_id;

    if jsonb_typeof(coalesce(v_board->'answers', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(v_board->'answers', '[]'::jsonb)) > 20 then
      raise exception 'Each question can have at most 20 answers.';
    end if;
    v_keep_answers := '{}';
    for v_ai in 0 .. jsonb_array_length(coalesce(v_board->'answers', '[]'::jsonb)) - 1 loop
      v_answer := (v_board->'answers') -> v_ai;
      v_answer_id := null;
      if v_answer->>'id' is not null then
        update app_siena_feud.answers a
        set answer_text = v_answer->>'answer_text',
            point_value = (v_answer->>'point_value')::integer,
            display_position = v_ai + 1, sort_order = v_ai + 1
        where a.id = (v_answer->>'id')::uuid and a.board_id = v_board_id
        returning a.id into v_answer_id;
      end if;
      if v_answer_id is null then
        insert into app_siena_feud.answers (board_id, answer_text, point_value, display_position, sort_order)
        values (v_board_id, v_answer->>'answer_text', (v_answer->>'point_value')::integer, v_ai + 1, v_ai + 1)
        returning id into v_answer_id;
      end if;
      v_keep_answers := v_keep_answers || v_answer_id;
    end loop;
    delete from app_siena_feud.answers a where a.board_id = v_board_id and not (a.id = any (v_keep_answers));
  end loop;

  delete from app_siena_feud.boards b where b.game_id = v_id and not (b.id = any (v_keep_boards));

  if exists (select 1 from app_siena_feud.game_state s where s.game_id = v_id) then
    update app_siena_feud.game_state s
    set current_board_id = coalesce(s.current_board_id,
      (select b.id from app_siena_feud.boards b where b.game_id = v_id order by b.sort_order limit 1))
    where s.game_id = v_id;
    perform app_siena_feud_private.bump(v_id);
  end if;

  return app_siena_feud.get_game_for_edit(p_edit_code);
end $$;

create or replace function app_siena_feud.set_alias(p_edit_code text, p_alias text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
  v_alias text := nullif(lower(btrim(coalesce(p_alias, ''))), '');
begin
  if v_alias is not null and app_siena_feud_private.looks_like_code(v_alias) then
    raise exception 'Pick a friendly name that does not look like a game code.';
  end if;
  begin
    update app_siena_feud.games set alias = v_alias where id = v_id;
  exception
    when unique_violation then raise exception 'That name is already taken.';
    when check_violation then
      raise exception 'Use 3-40 lowercase letters, numbers, and single hyphens (for example: siena-trivia).';
  end;
  return jsonb_build_object('alias', v_alias);
end $$;

-- Records an uploaded image path; returns the previous path so the server can delete it.
create or replace function app_siena_feud.set_asset(p_edit_code text, p_kind text, p_path text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
  v_old text;
begin
  if p_kind not in ('logo','pregame','postgame') then raise exception 'Unknown image type.'; end if;
  if p_path is not null and p_path not like ('games/' || v_id::text || '/%') then
    raise exception 'Invalid image path.';
  end if;
  select case p_kind when 'logo' then logo_path when 'pregame' then pregame_path else postgame_path end
  into v_old from app_siena_feud.games where id = v_id;
  update app_siena_feud.games set
    logo_path = case when p_kind = 'logo' then p_path else logo_path end,
    pregame_path = case when p_kind = 'pregame' then p_path else pregame_path end,
    postgame_path = case when p_kind = 'postgame' then p_path else postgame_path end
  where id = v_id;
  if exists (select 1 from app_siena_feud.game_state where game_id = v_id) then
    perform app_siena_feud_private.bump(v_id);
  end if;
  return jsonb_build_object('previous_path', v_old);
end $$;

create or replace function app_siena_feud.delete_game(p_edit_code text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
begin
  update app_siena_feud.games set deleted_at = now(), alias = null where id = v_id;
end $$;

-- ---------- Host controls (host code or edit code) ----------

create or replace function app_siena_feud.start_session(p_host_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  return app_siena_feud_private.build_payload(v_id, true);
end $$;

create or replace function app_siena_feud.reset_session(p_host_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  delete from app_siena_feud.revealed_answers where game_id = v_id;
  update app_siena_feud.game_state s set
    current_board_id = (select b.id from app_siena_feud.boards b where b.game_id = v_id order by b.sort_order limit 1),
    current_screen = 'pregame', strikes_count = 0, sound_enabled = true,
    show_game_title = true, show_strikes_bar = true, score_1 = 0, score_2 = 0
  where s.game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.change_board(p_host_code text, p_board_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if not exists (select 1 from app_siena_feud.boards b where b.id = p_board_id and b.game_id = v_id) then
    raise exception 'Question not found in this game.';
  end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set current_board_id = p_board_id, current_screen = 'board', strikes_count = 0
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.set_screen(p_host_code text, p_screen text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if p_screen not in ('pregame','board','question_overlay','postgame') then
    raise exception 'Unknown screen.';
  end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set current_screen = p_screen where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.reveal_answer(p_host_code text, p_answer_id uuid, p_team text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
  v_points integer; v_rows integer;
begin
  if p_team not in ('team_1','team_2','none') then raise exception 'Unknown team.'; end if;
  select a.point_value into v_points
  from app_siena_feud.answers a join app_siena_feud.boards b on b.id = a.board_id
  where a.id = p_answer_id and b.game_id = v_id;
  if v_points is null then raise exception 'Answer not found in this game.'; end if;

  perform app_siena_feud_private.ensure_state(v_id);
  insert into app_siena_feud.revealed_answers (game_id, answer_id, revealed_for_team)
  values (v_id, p_answer_id, p_team) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then  -- only the first reveal scores (race-safe)
    update app_siena_feud.game_state set
      score_1 = score_1 + case when p_team = 'team_1' then v_points else 0 end,
      score_2 = score_2 + case when p_team = 'team_2' then v_points else 0 end
    where game_id = v_id;
  end if;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.set_score(p_host_code text, p_team integer, p_score integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if p_team not in (1, 2) then raise exception 'Unknown team.'; end if;
  if p_score is null or p_score < 0 or p_score > 100000 then raise exception 'Score must be 0 or more.'; end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set
    score_1 = case when p_team = 1 then p_score else score_1 end,
    score_2 = case when p_team = 2 then p_score else score_2 end
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.adjust_strikes(p_host_code text, p_delta integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state
  set strikes_count = greatest(0, least(3, strikes_count + sign(p_delta)::integer))
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.set_sound(p_host_code text, p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set sound_enabled = coalesce(p_enabled, sound_enabled) where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

create or replace function app_siena_feud.set_presentation(
  p_host_code text, p_show_game_title boolean default null, p_show_strikes_bar boolean default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set
    show_game_title = coalesce(p_show_game_title, show_game_title),
    show_strikes_bar = coalesce(p_show_strikes_bar, show_strikes_bar)
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

commit;
