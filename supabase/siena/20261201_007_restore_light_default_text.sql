-- Supersedes 006. The single "text color" is drawn on the dark background (questions, titles),
-- so it must stay light. Text on the colored answer tiles is now chosen automatically by the
-- app for contrast, which makes a dark default unnecessary.
begin;
alter table app_siena_feud.games alter column brand_accent_color set default '#ffffff';
update app_siena_feud.games
set brand_accent_color = '#ffffff'
where lower(brand_accent_color) = '#111827' and lower(brand_primary_color) = '#f7c948'
  and lower(brand_background_color) = '#111827';
commit;
