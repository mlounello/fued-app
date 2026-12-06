import { assetUrl } from "./config";
import type {
  DisplayImage,
  DisplayPayload,
  GameState,
  ScoringTarget,
  ScreenMode,
} from "@/types/display";

// Raw shapes returned by the app_siena_feud functions (snake_case JSON).
interface RawState {
  current_board_id: string | null;
  current_screen: ScreenMode;
  strikes_count: number;
  sound_enabled: boolean;
  answer_font_size?: number | null;
  sound_output?: "host" | "both" | "screen";
  show_game_title: boolean;
  show_strikes_bar: boolean;
  show_scores_bar: boolean;
  score_1: number;
  score_2: number;
  version: number;
}

interface RawAnswer {
  id: string;
  display_position: number;
  sort_order: number;
  is_revealed: boolean;
  revealed_for_team?: ScoringTarget | null;
  answer_text: string | null;
  point_value: number | null;
}

export interface RawPayload {
  game: {
    id: string;
    title: string;
    show_team_names: boolean;
    show_scores: boolean;
    team_1_name: string;
    team_2_name: string;
    heading_font: string;
    subhead_font: string;
    body_font: string;
    brand_primary_color: string;
    brand_secondary_color: string;
    brand_accent_color: string;
    brand_background_color: string;
    logo_path: string | null;
    pregame_path: string | null;
    postgame_path: string | null;
  };
  state: RawState;
  boards: Array<{
    id: string;
    question_text: string;
    sort_order: number;
    answers: RawAnswer[];
  }>;
  alias?: string | null;
  display_code?: string;
}

export function mapState(raw: RawState): GameState {
  return {
    currentBoardId: raw.current_board_id,
    currentScreen: raw.current_screen,
    strikesCount: raw.strikes_count,
    soundEnabled: raw.sound_enabled,
    answerFontSize: raw.answer_font_size ?? null,
    soundOutput: raw.sound_output ?? "screen",
    showGameTitle: raw.show_game_title,
    showStrikesBar: raw.show_strikes_bar,
    showScoresBar: raw.show_scores_bar ?? true,
    score1: raw.score_1,
    score2: raw.score_2,
    version: raw.version,
  };
}

function image(path: string | null): DisplayImage | null {
  return path ? { path, url: assetUrl(path) } : null;
}

export function mapPayload(raw: RawPayload): DisplayPayload {
  const g = raw.game;
  return {
    game: {
      id: g.id,
      title: g.title,
      showTeamNames: g.show_team_names,
      showScores: g.show_scores,
      team1Name: g.team_1_name,
      team2Name: g.team_2_name,
      headingFont: g.heading_font,
      subheadFont: g.subhead_font,
      bodyFont: g.body_font,
      brandPrimaryColor: g.brand_primary_color,
      brandSecondaryColor: g.brand_secondary_color,
      brandAccentColor: g.brand_accent_color,
      brandBackgroundColor: g.brand_background_color,
    },
    assets: {
      logo: image(g.logo_path),
      pregameImage: image(g.pregame_path),
      postgameImage: image(g.postgame_path),
    },
    state: mapState(raw.state),
    boards: raw.boards.map((b) => ({
      id: b.id,
      questionText: b.question_text,
      sortOrder: b.sort_order,
      answers: b.answers.map((a) => ({
        id: a.id,
        displayPosition: a.display_position,
        sortOrder: a.sort_order,
        isRevealed: a.is_revealed,
        revealedForTeam: a.revealed_for_team ?? null,
        answerText: a.answer_text,
        pointValue: a.point_value,
      })),
    })),
    alias: raw.alias,
    displayCode: raw.display_code,
  };
}
