-- Additive: host payload carries share info; atomic score changes; host code rotation.
begin;

create or replace function app_siena_feud.get_host_payload(p_host_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  return app_siena_feud_private.build_payload(v_id, true) || (
    select jsonb_build_object('alias', g.alias, 'display_code', g.display_code)
    from app_siena_feud.games g where g.id = v_id);
end $$;

-- Atomic +/- so rapid clicks (or two hosts) never lose an update.
create or replace function app_siena_feud.adjust_score(p_host_code text, p_team integer, p_delta integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_host_code, 'host');
begin
  if p_team not in (1, 2) then raise exception 'Unknown team.'; end if;
  if p_delta is null or abs(p_delta) > 1000 then raise exception 'Invalid score change.'; end if;
  perform app_siena_feud_private.ensure_state(v_id);
  update app_siena_feud.game_state set
    score_1 = case when p_team = 1 then greatest(0, score_1 + p_delta) else score_1 end,
    score_2 = case when p_team = 2 then greatest(0, score_2 + p_delta) else score_2 end
  where game_id = v_id;
  perform app_siena_feud_private.bump(v_id);
  return app_siena_feud_private.state_json(v_id);
end $$;

-- Editors can replace a lost host code (the old one stops working immediately).
create or replace function app_siena_feud.rotate_host_code(p_edit_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'edit');
  v_new text; v_try integer := 0;
begin
  loop
    v_try := v_try + 1;
    v_new := app_siena_feud_private.generate_code();
    begin
      update app_siena_feud.games set host_code_hash = app_siena_feud_private.hash_code(v_new) where id = v_id;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise exception 'Could not create a new code. Please try again.'; end if;
    end;
  end loop;
  return jsonb_build_object('host_code', v_new);
end $$;

revoke all on all functions in schema app_siena_feud from public, anon, authenticated;
grant execute on all functions in schema app_siena_feud to anon, authenticated, service_role;

commit;
