-- The friendly name now opens the screen, the host console AND the editor (owner's choice for
-- small, private use). Deleting the game, and replacing the host code, still need the real edit code.
begin;

create or replace function app_siena_feud_private.find_game(p_code text, p_mode text)
returns uuid language plpgsql set search_path = pg_catalog as $$
declare
  v_hash text := app_siena_feud_private.hash_code(p_code);
  v_norm text := app_siena_feud_private.norm_code(p_code);
  v_alias text := lower(btrim(coalesce(p_code, '')));
  v_id uuid;
begin
  perform app_siena_feud_private.throttle_check('lookup', 60, interval '1 minute');

  if p_mode = 'owner' then
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null and g.edit_code_hash = v_hash;
  elsif p_mode = 'edit' then
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null and (g.edit_code_hash = v_hash or g.alias = v_alias);
  elsif p_mode = 'host' then
    select g.id into v_id from app_siena_feud.games g
    where g.deleted_at is null
      and (g.host_code_hash = v_hash or g.edit_code_hash = v_hash or g.alias = v_alias);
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
    if p_mode = 'owner' then
      raise exception 'That needs the real edit code, not the friendly name.';
    end if;
    raise exception 'That code was not recognized.';
  end if;
  return v_id;
end $$;

create or replace function app_siena_feud.delete_game(p_edit_code text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'owner');
begin
  update app_siena_feud.games set deleted_at = now(), alias = null where id = v_id;
end $$;

create or replace function app_siena_feud.rotate_host_code(p_edit_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_id uuid := app_siena_feud_private.require_game(p_edit_code, 'owner');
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

commit;
