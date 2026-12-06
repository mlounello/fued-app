-- Optional manual answer text size (shared by every tile so they look unified).
-- null = auto-fit each tile. Unit: tenths of a percent of the screen height (45 = 4.5vh).
begin;

alter table app_siena_feud.game_state
  add column if not exists answer_font_size integer
  check (answer_font_size is null or answer_font_size between 10 and 150);

create or replace function app_siena_feud_private.state_json(p_game_id uuid)
returns jsonb language plpgsql stable set search_path = pg_catalog as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'current_board_id', s.current_board_id, 'current_screen', s.current_screen,
    'strikes_count', s.strikes_count, 'sound_enabled', s.sound_enabled, 'sound_output', s.sound_output,
    'show_game_title', s.show_game_title, 'show_strikes_bar', s.show_strikes_bar,
    'show_scores_bar', s.show_scores_bar, 'answer_font_size', s.answer_font_size,
    'score_1', s.score_1, 'score_2', s.score_2, 'version', s.version)
  into v from app_siena_feud.game_state s where s.game_id = p_game_id;
  if v is null then
    v := jsonb_build_object(
      'current_board_id',
        (select b.id from app_siena_feud.boards b where b.game_id = p_game_id order by b.sort_order limit 1),
      'current_screen', 'pregame', 'strikes_count', 0, 'sound_enabled', true, 'sound_output', 'screen',
      'show_game_title', true, 'show_strikes_bar', true, 'show_scores_bar', true, 'answer_font_size', null,
      'score_1', 0, 'score_2', 0, 'version', 0);
  end if;
  return v;
end $$;

-- p_size null = auto-fit.
create or replace function app_siena_feud.set_answer_font(p_host_code text, p_size integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if p_size is not null and p_size not between 10 and 150 then
    raise exception 'Text size out of range.';
  end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set answer_font_size = p_size where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

revoke all on all functions in schema app_siena_feud from public, anon, authenticated;
grant execute on all functions in schema app_siena_feud to anon, authenticated, service_role;

commit;
