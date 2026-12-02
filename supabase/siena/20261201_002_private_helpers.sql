begin;

-- Codes use 30 unambiguous characters (no I, L, O, U, 0, 1): ~58.9 bits per 12-char code.
create or replace function app_siena_feud_private.norm_code(p_code text)
returns text language sql immutable set search_path = pg_catalog as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function app_siena_feud_private.hash_code(p_code text)
returns text language sql immutable set search_path = pg_catalog as $$
  select encode(extensions.digest(app_siena_feud_private.norm_code(p_code), 'sha256'), 'hex')
$$;

-- Aliases must not be confusable with a code.
create or replace function app_siena_feud_private.looks_like_code(p_text text)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select app_siena_feud_private.norm_code(p_text) ~ '^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{12}$'
$$;

create or replace function app_siena_feud_private.generate_code()
returns text language plpgsql volatile set search_path = pg_catalog as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
  v_out text := '';
  v_bytes bytea;
  v_i integer;
  v_b integer;
begin
  while char_length(v_out) < 12 loop
    v_bytes := extensions.gen_random_bytes(24);
    for v_i in 0..23 loop
      v_b := get_byte(v_bytes, v_i);
      -- reject >= 240 so 30 divides the range evenly (no modulo bias)
      if v_b < 240 and char_length(v_out) < 12 then
        v_out := v_out || substr(v_alphabet, (v_b % 30) + 1, 1);
      end if;
    end loop;
  end loop;
  return v_out;
end $$;

create or replace function app_siena_feud_private.client_ip()
returns text language plpgsql stable set search_path = pg_catalog as $$
declare v_headers json;
begin
  begin
    v_headers := current_setting('request.headers', true)::json;
  exception when others then
    v_headers := null;
  end;
  return coalesce(split_part(v_headers->>'x-forwarded-for', ',', 1), 'unknown');
end $$;

create or replace function app_siena_feud_private.throttle_check(p_kind text, p_max integer, p_window interval)
returns void language plpgsql set search_path = pg_catalog as $$
declare v_count integer;
begin
  select count(*) into v_count
  from app_siena_feud_private.attempts
  where kind = p_kind and ip = app_siena_feud_private.client_ip() and at > now() - p_window;
  if v_count >= p_max then
    raise exception 'Too many attempts. Please wait a minute and try again.';
  end if;
end $$;

create or replace function app_siena_feud_private.throttle_record(p_kind text)
returns void language plpgsql set search_path = pg_catalog as $$
begin
  insert into app_siena_feud_private.attempts (kind, ip)
  values (p_kind, app_siena_feud_private.client_ip());
  if random() < 0.02 then
    delete from app_siena_feud_private.attempts where at < now() - interval '1 day';
  end if;
end $$;

-- p_mode: 'edit' (edit code), 'host' (host or edit code), 'view' (display code, alias, host or edit code).
-- Returns the game id, or null (and records a failed attempt).
create or replace function app_siena_feud_private.find_game(p_code text, p_mode text)
returns uuid language plpgsql set search_path = pg_catalog as $$
declare
  v_hash text := app_siena_feud_private.hash_code(p_code);
  v_norm text := app_siena_feud_private.norm_code(p_code);
  v_alias text := lower(btrim(coalesce(p_code, '')));
  v_id uuid;
begin
  perform app_siena_feud_private.throttle_check('lookup', 60, interval '1 minute');

  if p_mode = 'edit' then
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null and g.edit_code_hash = v_hash;
  elsif p_mode = 'host' then
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null and (g.host_code_hash = v_hash or g.edit_code_hash = v_hash);
  else
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null
      and (g.display_code = v_norm or g.host_code_hash = v_hash
           or g.edit_code_hash = v_hash or g.alias = v_alias)
    order by (g.display_code = v_norm) desc
    limit 1;
  end if;

  if v_id is null then
    perform app_siena_feud_private.throttle_record('lookup');
  end if;
  return v_id;
end $$;

create or replace function app_siena_feud_private.require_game(p_code text, p_mode text)
returns uuid language plpgsql set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.find_game(p_code, p_mode);
begin
  if v_id is null then
    raise exception 'That code was not recognized.';
  end if;
  return v_id;
end $$;

-- Broadcast a tiny "changed" ping; clients refetch. Never breaks the caller.
create or replace function app_siena_feud_private.notify(p_game_id uuid, p_version bigint)
returns void language plpgsql set search_path = pg_catalog as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object('v', p_version), 'state', 'app_siena_feud:' || p_game_id::text, false);
  exception when others then
    null;
  end;
end $$;

create or replace function app_siena_feud_private.ensure_state(p_game_id uuid)
returns void language plpgsql set search_path = pg_catalog as $$
begin
  insert into app_siena_feud.game_state (game_id, current_board_id)
  values (
    p_game_id,
    (select b.id from app_siena_feud.boards b where b.game_id = p_game_id order by b.sort_order limit 1))
  on conflict (game_id) do nothing;
end $$;

create or replace function app_siena_feud_private.bump(p_game_id uuid)
returns bigint language plpgsql set search_path = pg_catalog as $$
declare v_version bigint;
begin
  update app_siena_feud.game_state
  set version = version + 1, updated_at = now()
  where game_id = p_game_id
  returning version into v_version;
  update app_siena_feud.games set last_activity_at = now() where id = p_game_id;
  perform app_siena_feud_private.notify(p_game_id, v_version);
  return v_version;
end $$;

create or replace function app_siena_feud_private.state_json(p_game_id uuid)
returns jsonb language plpgsql stable set search_path = pg_catalog as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'current_board_id', s.current_board_id, 'current_screen', s.current_screen,
    'strikes_count', s.strikes_count, 'sound_enabled', s.sound_enabled,
    'show_game_title', s.show_game_title, 'show_strikes_bar', s.show_strikes_bar,
    'score_1', s.score_1, 'score_2', s.score_2, 'version', s.version)
  into v from app_siena_feud.game_state s where s.game_id = p_game_id;
  if v is null then
    v := jsonb_build_object(
      'current_board_id',
        (select b.id from app_siena_feud.boards b where b.game_id = p_game_id order by b.sort_order limit 1),
      'current_screen', 'pregame', 'strikes_count', 0, 'sound_enabled', true,
      'show_game_title', true, 'show_strikes_bar', true, 'score_1', 0, 'score_2', 0, 'version', 0);
  end if;
  return v;
end $$;

-- p_reveal_all = true for host/editor (full answers); false for the public display.
create or replace function app_siena_feud_private.build_payload(p_game_id uuid, p_reveal_all boolean)
returns jsonb language sql stable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'game', jsonb_build_object(
      'id', g.id, 'title', g.title,
      'show_team_names', g.show_team_names, 'show_scores', g.show_scores,
      'team_1_name', g.team_1_name, 'team_2_name', g.team_2_name,
      'heading_font', g.heading_font, 'subhead_font', g.subhead_font, 'body_font', g.body_font,
      'brand_primary_color', g.brand_primary_color, 'brand_secondary_color', g.brand_secondary_color,
      'brand_accent_color', g.brand_accent_color, 'brand_background_color', g.brand_background_color,
      'logo_path', g.logo_path, 'pregame_path', g.pregame_path, 'postgame_path', g.postgame_path),
    'state', app_siena_feud_private.state_json(g.id),
    'boards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'question_text', b.question_text, 'sort_order', b.sort_order,
        'answers', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id, 'display_position', a.display_position, 'sort_order', a.sort_order,
            'is_revealed', r.answer_id is not null,
            'revealed_for_team', case when p_reveal_all then r.revealed_for_team end,
            'answer_text', case when p_reveal_all or r.answer_id is not null then a.answer_text end,
            'point_value', case when p_reveal_all or r.answer_id is not null then a.point_value end
          ) order by a.display_position)
          from app_siena_feud.answers a
          left join app_siena_feud.revealed_answers r on r.answer_id = a.id and r.game_id = g.id
          where a.board_id = b.id), '[]'::jsonb)
      ) order by b.sort_order)
      from app_siena_feud.boards b where b.game_id = g.id), '[]'::jsonb)
  )
  from app_siena_feud.games g where g.id = p_game_id
$$;

commit;
