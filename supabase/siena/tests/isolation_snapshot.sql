-- Run this BEFORE and AFTER applying the migrations. The "fingerprint" must be identical:
-- it covers every table, column, function, policy, trigger, and grant outside the
-- app_siena_feud* schemas (system schemas included). Only the storage bucket count
-- is allowed to differ (+1: app-siena-feud-assets).
with app_ns as (
  -- app schemas, plus pg_toast (its tables are auto-created per table and named by oid)
  select oid from pg_namespace where nspname in ('app_siena_feud', 'app_siena_feud_private', 'pg_toast')
), parts as (
  select 'rel:' || c.oid::regclass::text || ':' || c.relkind::text || ':' || c.relrowsecurity::text
         || ':' || coalesce(c.relacl::text, '') as p
  from pg_class c where c.relnamespace not in (select oid from app_ns)
  union all
  select 'col:' || attrelid::regclass::text || '.' || attname || ':' || atttypid::regtype::text
  from pg_attribute a join pg_class c on c.oid = a.attrelid
  where a.attnum > 0 and not a.attisdropped and c.relnamespace not in (select oid from app_ns)
  union all
  select 'fn:' || p.oid::regprocedure::text || ':' || md5(p.prosrc) || ':' || coalesce(p.proacl::text, '')
  from pg_proc p where p.pronamespace not in (select oid from app_ns)
  union all
  select 'pol:' || schemaname || '.' || tablename || '.' || policyname || ':' || coalesce(qual, '') || coalesce(with_check, '')
  from pg_policies where schemaname not in ('app_siena_feud', 'app_siena_feud_private')
  union all
  select 'trg:' || t.tgrelid::regclass::text || '.' || t.tgname from pg_trigger t join pg_class tc on tc.oid = t.tgrelid
  where not t.tgisinternal and tc.relnamespace not in (select oid from app_ns)
  union all
  select 'ns:' || nspname || ':' || coalesce(nspacl::text, '') from pg_namespace
  where oid not in (select oid from app_ns)
  union all
  select 'ext:' || extname || ':' || extversion from pg_extension
)
select count(*) as objects_outside_app_schemas,
       md5(string_agg(p, E'\n' order by p)) as fingerprint
from parts;
