begin;

-- Start from nothing, then grant exactly what the app needs.
revoke all on schema app_siena_feud from public, anon, authenticated;
revoke all on schema app_siena_feud_private from public, anon, authenticated;
revoke all on all tables in schema app_siena_feud from public, anon, authenticated;
revoke all on all tables in schema app_siena_feud_private from public, anon, authenticated;
revoke all on all functions in schema app_siena_feud from public, anon, authenticated;
revoke all on all functions in schema app_siena_feud_private from public, anon, authenticated;

grant usage on schema app_siena_feud to anon, authenticated, service_role;
grant execute on all functions in schema app_siena_feud to anon, authenticated, service_role;
grant usage on schema app_siena_feud_private to service_role;
grant all on all tables in schema app_siena_feud to service_role;

-- Public bucket for display images. Paths are games/<game uuid>/..., written only by the
-- server (service role) after it verifies an edit code. No storage.objects policies are
-- added, so nothing else in the shared project is affected.
-- A restricted deploy role may not be allowed to write storage.buckets; in that case this
-- is skipped with a notice and the bucket is created through the Storage API instead.
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('app-siena-feud-assets', 'app-siena-feud-assets', true, 5242880,
          array['image/png','image/jpeg','image/webp','image/gif'])
  on conflict (id) do nothing;
exception when insufficient_privilege then
  raise notice 'Skipped bucket creation (insufficient privilege). Create bucket app-siena-feud-assets via the Storage API/dashboard: public, 5 MB, png/jpeg/webp/gif.';
end $$;

commit;
