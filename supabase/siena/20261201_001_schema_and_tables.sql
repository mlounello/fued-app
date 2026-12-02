-- app_siena_feud: isolated schema for the code-based (account-free) Feud app.
-- Touches ONLY the app_siena_feud and app_siena_feud_private schemas (plus one
-- storage bucket in 004). Safe to re-run.
begin;

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_siena_feud;          -- public API (functions only)
create schema if not exists app_siena_feud_private;  -- helpers, never exposed

create table if not exists app_siena_feud.games (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled Game',
  team_1_name text not null default 'Team 1',
  team_2_name text not null default 'Team 2',
  show_team_names boolean not null default true,
  show_scores boolean not null default true,
  heading_font text not null default 'Oswald',
  subhead_font text not null default 'Gudea',
  body_font text not null default 'Merriweather',
  brand_primary_color text not null default '#f7c948',
  brand_secondary_color text not null default '#0f172a',
  brand_accent_color text not null default '#ffffff',
  brand_background_color text not null default '#111827',
  logo_path text null,
  pregame_path text null,
  postgame_path text null,
  display_code text not null unique,      -- low-secret: screen-only access
  host_code_hash text not null unique,    -- sha256 of normalized host code
  edit_code_hash text not null unique,    -- sha256 of normalized edit code
  alias text null unique,                 -- friendly name; grants display access only
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  deleted_at timestamptz null,
  constraint games_title_ok check (btrim(title) <> '' and char_length(title) <= 120),
  constraint games_team_names_ok check (
    btrim(team_1_name) <> '' and btrim(team_2_name) <> ''
    and char_length(team_1_name) <= 60 and char_length(team_2_name) <= 60),
  constraint games_fonts_ok check (
    char_length(heading_font) <= 60 and char_length(subhead_font) <= 60
    and char_length(body_font) <= 60),
  constraint games_colors_ok check (
    brand_primary_color ~ '^#[0-9a-fA-F]{6}$' and brand_secondary_color ~ '^#[0-9a-fA-F]{6}$'
    and brand_accent_color ~ '^#[0-9a-fA-F]{6}$' and brand_background_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint games_alias_ok check (
    alias is null or (char_length(alias) between 3 and 40
      and alias ~ '^[a-z0-9]+(-[a-z0-9]+)*$'))
);

create table if not exists app_siena_feud.boards (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references app_siena_feud.games(id) on delete cascade,
  question_text text not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint boards_question_ok check (btrim(question_text) <> '' and char_length(question_text) <= 300),
  constraint boards_sort_positive check (sort_order > 0)
);
create index if not exists idx_siena_boards_game on app_siena_feud.boards (game_id, sort_order);

create table if not exists app_siena_feud.answers (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references app_siena_feud.boards(id) on delete cascade,
  answer_text text not null,
  point_value integer not null,
  display_position integer not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint answers_text_ok check (btrim(answer_text) <> '' and char_length(answer_text) <= 120),
  constraint answers_points_ok check (point_value between 0 and 1000),
  constraint answers_positions_positive check (display_position > 0 and sort_order > 0)
);
create index if not exists idx_siena_answers_board on app_siena_feud.answers (board_id, display_position);

-- One live state per game (no accounts => no per-owner sessions).
create table if not exists app_siena_feud.game_state (
  game_id uuid primary key references app_siena_feud.games(id) on delete cascade,
  current_board_id uuid null references app_siena_feud.boards(id) on delete set null,
  current_screen text not null default 'pregame',
  strikes_count integer not null default 0,
  sound_enabled boolean not null default true,
  show_game_title boolean not null default true,
  show_strikes_bar boolean not null default true,
  score_1 integer not null default 0,
  score_2 integer not null default 0,
  version bigint not null default 0,
  updated_at timestamptz not null default now(),
  constraint game_state_screen_ok check (current_screen in ('pregame','board','question_overlay','postgame')),
  constraint game_state_strikes_ok check (strikes_count between 0 and 3),
  constraint game_state_scores_ok check (score_1 >= 0 and score_2 >= 0)
);

-- Presence of a row = answer revealed.
create table if not exists app_siena_feud.revealed_answers (
  game_id uuid not null references app_siena_feud.games(id) on delete cascade,
  answer_id uuid not null references app_siena_feud.answers(id) on delete cascade,
  revealed_for_team text not null default 'none',
  revealed_at timestamptz not null default now(),
  primary key (game_id, answer_id),
  constraint revealed_team_ok check (revealed_for_team in ('team_1','team_2','none'))
);

-- Lock everything down: no policies => no direct access for anon/authenticated.
-- All access goes through the SECURITY DEFINER functions in 003.
alter table app_siena_feud.games enable row level security;
alter table app_siena_feud.boards enable row level security;
alter table app_siena_feud.answers enable row level security;
alter table app_siena_feud.game_state enable row level security;
alter table app_siena_feud.revealed_answers enable row level security;

create table if not exists app_siena_feud_private.attempts (
  id bigint generated always as identity primary key,
  kind text not null,
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists idx_siena_attempts_lookup on app_siena_feud_private.attempts (kind, ip, at desc);

create or replace function app_siena_feud_private.set_updated_at()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists trg_siena_games_updated on app_siena_feud.games;
create trigger trg_siena_games_updated before update on app_siena_feud.games
  for each row execute function app_siena_feud_private.set_updated_at();
drop trigger if exists trg_siena_boards_updated on app_siena_feud.boards;
create trigger trg_siena_boards_updated before update on app_siena_feud.boards
  for each row execute function app_siena_feud_private.set_updated_at();
drop trigger if exists trg_siena_answers_updated on app_siena_feud.answers;
create trigger trg_siena_answers_updated before update on app_siena_feud.answers
  for each row execute function app_siena_feud_private.set_updated_at();

commit;
