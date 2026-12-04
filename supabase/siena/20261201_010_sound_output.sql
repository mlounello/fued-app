-- Where game sounds play: the host's device, the audience screen, or both.
-- (On/off stays in sound_enabled; the host UI shows them together as Off / Host / Both / Screen.)
begin;

alter table app_siena_feud.game_state
  add column if not exists sound_output text not null default 'screen'
  check (sound_output in ('host', 'both', 'screen'));

create or replace function app_siena_feud_private.state_json(p_game_id uuid)
returns jsonb language plpgsql stable set search_path = pg_catalog as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'current_board_id', s.current_board_id, 'current_screen', s.current_screen,
    'strikes_count', s.strikes_count, 'sound_enabled', s.sound_enabled, 'sound_output', s.sound_output,
    'show_game_title', s.show_game_title, 'show_strikes_bar', s.show_strikes_bar,
    'show_scores_bar', s.show_scores_bar,
    'score_1', s.score_1, 'score_2', s.score_2, 'version', s.version)
  into v from app_siena_feud.game_state s where s.game_id = p_game_id;
  if v is null then
    v := jsonb_build_object(
      'current_board_id',
        (select b.id from app_siena_feud.boards b where b.game_id = p_game_id order by b.sort_order limit 1),
      'current_screen', 'pregame', 'strikes_count', 0, 'sound_enabled', true, 'sound_output', 'screen',
      'show_game_title', true, 'show_strikes_bar', true, 'show_scores_bar', true,
      'score_1', 0, 'score_2', 0, 'version', 0);
  end if;
  return v;
end $$;

-- Replaces set_sound(text, boolean); p_output is optional so old callers keep working.
drop function if exists app_siena_feud.set_sound(text, boolean);
create or replace function app_siena_feud.set_sound(
  p_host_code text, p_enabled boolean default null, p_output text default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if p_output is not null and p_output not in ('host', 'both', 'screen') then
    raise exception 'Unknown sound output.';
  end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set
    sound_enabled = coalesce(p_enabled, sound_enabled),
    sound_output = coalesce(p_output, sound_output)
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

revoke all on all functions in schema app_siena_feud from public, anon, authenticated;
grant execute on all functions in schema app_siena_feud to anon, authenticated, service_role;

commit;
