-- Host can show/hide the score boxes along the bottom (like the strikes bar).
begin;

alter table app_siena_feud.game_state
  add column if not exists show_scores_bar boolean not null default true;

create or replace function app_siena_feud_private.state_json(p_game_id uuid)
returns jsonb language plpgsql stable set search_path = pg_catalog as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'current_board_id', s.current_board_id, 'current_screen', s.current_screen,
    'strikes_count', s.strikes_count, 'sound_enabled', s.sound_enabled,
    'show_game_title', s.show_game_title, 'show_strikes_bar', s.show_strikes_bar,
    'show_scores_bar', s.show_scores_bar,
    'score_1', s.score_1, 'score_2', s.score_2, 'version', s.version)
  into v from app_siena_feud.game_state s where s.game_id = p_game_id;
  if v is null then
    v := jsonb_build_object(
      'current_board_id',
        (select b.id from app_siena_feud.boards b where b.game_id = p_game_id order by b.sort_order limit 1),
      'current_screen', 'pregame', 'strikes_count', 0, 'sound_enabled', true,
      'show_game_title', true, 'show_strikes_bar', true, 'show_scores_bar', true,
      'score_1', 0, 'score_2', 0, 'version', 0);
  end if;
  return v;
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
    show_game_title = true, show_strikes_bar = true, show_scores_bar = true, score_1 = 0, score_2 = 0
  where s.game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

-- New signature (adds the scores bar); drop the old one so calls are unambiguous.
drop function if exists app_siena_feud.set_presentation(text, boolean, boolean);
create or replace function app_siena_feud.set_presentation(
  p_host_code text, p_show_game_title boolean default null, p_show_strikes_bar boolean default null,
  p_show_scores_bar boolean default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set
    show_game_title = coalesce(p_show_game_title, show_game_title),
    show_strikes_bar = coalesce(p_show_strikes_bar, show_strikes_bar),
    show_scores_bar = coalesce(p_show_scores_bar, show_scores_bar)
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

revoke all on all functions in schema app_siena_feud from public, anon, authenticated;
grant execute on all functions in schema app_siena_feud to anon, authenticated, service_role;

commit;
