-- White text on the default amber tiles was ~1.6:1 contrast. New games default to dark text.
-- Existing games are only changed if they still use the old white default AND the old amber main color.
begin;
alter table app_siena_feud.games alter column brand_accent_color set default '#111827';
update app_siena_feud.games
set brand_accent_color = '#111827'
where lower(brand_accent_color) = '#ffffff' and lower(brand_primary_color) = '#f7c948';
commit;
