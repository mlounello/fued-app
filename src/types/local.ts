import type { DisplayPayload } from "@/types/display";

export interface LocalAnswer {
  id: string;
  answerText: string;
  pointValue: number;
  displayPosition: number;
}

export interface LocalBoard {
  id: string;
  questionText: string;
  sortOrder: number;
  answers: LocalAnswer[];
}

export interface LocalGame {
  id: string;
  title: string;
  showTeamNames: boolean;
  showScores: boolean;
  team1Name: string;
  team2Name: string;
  brandPrimaryColor: string;
  brandSecondaryColor: string;
  brandAccentColor: string | null;
  brandBackgroundColor: string | null;
  logoUrl: string | null;
  pregameUrl: string | null;
  postgameUrl: string | null;
  boards: LocalBoard[];
  createdAt: string;
  updatedAt: string;
}

export interface LocalDatabase {
  version: 1;
  games: LocalGame[];
}

export interface LocalDisplayMessage {
  token: string;
  payload: DisplayPayload;
  updatedAt: string;
}
