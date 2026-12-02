-- Run ONCE in the Supabase SQL editor (as the default postgres user).
-- Creates a login role that can only create/own the app_siena_feud* schemas, so
-- deploying cannot modify any other app's data. Replace the password first.
create role siena_deploy login password 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';

grant create on database postgres to siena_deploy;       -- needed to create the two new schemas
grant usage on schema extensions to siena_deploy;        -- pgcrypto (digest, gen_random_bytes)
grant usage on schema realtime to siena_deploy;          -- live-update pings
grant execute on function realtime.send(jsonb, text, text, boolean) to siena_deploy;

-- realtime.send writes to realtime.messages as the function owner; without this, live
-- update pings are silently dropped (the app falls back to polling).
grant insert on realtime.messages to siena_deploy;

-- AFTER deployment is verified, lock it again:
--   alter role siena_deploy nologin;
