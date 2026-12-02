import type { DisplayPayload } from "@/types/display";
import type { SaveGameInput } from "@/lib/feud/api";

export interface DraftAnswer { key: string; id?: string; text: string; points: string }
export interface DraftBoard { key: string; id?: string; question: string; answers: DraftAnswer[] }
export interface DraftSettings {
  title: string; team1Name: string; team2Name: string;
  showTeamNames: boolean; showScores: boolean;
  primary: string; secondary: string; accent: string; background: string;
}
export interface Draft { settings: DraftSettings; boards: DraftBoard[] }

let counter = 0;
export const newKey = () => `k${++counter}`;

export function toDraft(p: DisplayPayload): Draft {
  const g = p.game;
  return {
    settings: {
      title: g.title, team1Name: g.team1Name, team2Name: g.team2Name,
      showTeamNames: g.showTeamNames, showScores: g.showScores,
      primary: g.brandPrimaryColor, secondary: g.brandSecondaryColor,
      accent: g.brandAccentColor, background: g.brandBackgroundColor,
    },
    boards: p.boards.map((b) => ({
      key: newKey(), id: b.id, question: b.questionText,
      answers: b.answers.map((a) => ({
        key: newKey(), id: a.id, text: a.answerText ?? "", points: String(a.pointValue ?? 0),
      })),
    })),
  };
}

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (v: string) => HEX.test(v);

export interface Problems { settings: string[]; boards: Record<string, string[]> }

export function validateDraft(d: Draft): Problems {
  const settings: string[] = [];
  if (!d.settings.title.trim()) settings.push("Game name can’t be blank.");
  if (!d.settings.team1Name.trim() || !d.settings.team2Name.trim()) settings.push("Both team names are required.");
  for (const [label, v] of [["Main", d.settings.primary], ["Border", d.settings.secondary],
    ["Text", d.settings.accent], ["Background", d.settings.background]] as const) {
    if (!isHex(v)) settings.push(`${label} color must look like #1A2B3C.`);
  }
  const boards: Record<string, string[]> = {};
  d.boards.forEach((b, i) => {
    const errs: string[] = [];
    if (!b.question.trim()) errs.push("Question can’t be blank.");
    if (b.answers.length === 0) errs.push("Add at least one answer.");
    if (b.answers.length > 20) errs.push("At most 20 answers.");
    b.answers.forEach((a, j) => {
      if (!a.text.trim()) errs.push(`Answer ${j + 1} can’t be blank.`);
      const n = Number(a.points);
      if (!Number.isInteger(n) || n < 0 || n > 1000) errs.push(`Answer ${j + 1} needs points from 0 to 1000.`);
    });
    if (errs.length) boards[b.key] = errs.map((e) => `Question ${i + 1}: ${e}`);
  });
  return { settings, boards };
}

export const hasProblems = (p: Problems) => p.settings.length > 0 || Object.keys(p.boards).length > 0;

export function toSaveInput(d: Draft): SaveGameInput {
  const s = d.settings;
  return {
    game: {
      title: s.title.trim(), team_1_name: s.team1Name.trim(), team_2_name: s.team2Name.trim(),
      show_team_names: s.showTeamNames, show_scores: s.showScores,
      brand_primary_color: s.primary, brand_secondary_color: s.secondary,
      brand_accent_color: s.accent, brand_background_color: s.background,
    },
    boards: d.boards.map((b) => ({
      id: b.id, question_text: b.question.trim(),
      answers: b.answers.map((a) => ({ id: a.id, answer_text: a.text.trim(), point_value: Number(a.points) })),
    })),
  };
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
