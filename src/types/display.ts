export type ScreenMode = "pregame" | "board" | "question_overlay" | "postgame";
export type ScoringTarget = "team_1" | "team_2" | "none";

export interface DisplayAnswer {
  id: string;
  displayPosition: number;
  sortOrder: number;
  isRevealed: boolean;
  revealedForTeam: ScoringTarget | null;
  /** null on the public display until the answer is revealed */
  answerText: string | null;
  pointValue: number | null;
}

export interface DisplayBoard {
  id: string;
  questionText: string;
  sortOrder: number;
  answers: DisplayAnswer[];
}

export interface GameState {
  currentBoardId: string | null;
  currentScreen: ScreenMode;
  strikesCount: number;
  soundEnabled: boolean;
  /** Manual answer text size in tenths of a percent of screen height; null = auto-fit each tile. */
  answerFontSize: number | null;
  /** Where sounds play: the host device, the audience screen, or both. */
  soundOutput: "host" | "both" | "screen";
  showGameTitle: boolean;
  showStrikesBar: boolean;
  showScoresBar: boolean;
  score1: number;
  score2: number;
  version: number;
}

export interface GameSettings {
  id: string;
  title: string;
  showTeamNames: boolean;
  showScores: boolean;
  team1Name: string;
  team2Name: string;
  headingFont: string;
  subheadFont: string;
  bodyFont: string;
  brandPrimaryColor: string;
  brandSecondaryColor: string;
  brandAccentColor: string;
  brandBackgroundColor: string;
}

export interface DisplayImage {
  path: string;
  url: string;
}

export interface DisplayPayload {
  game: GameSettings;
  assets: {
    logo: DisplayImage | null;
    pregameImage: DisplayImage | null;
    postgameImage: DisplayImage | null;
  };
  state: GameState;
  boards: DisplayBoard[];
  /** Present on host/edit payloads */
  alias?: string | null;
  displayCode?: string;
}
