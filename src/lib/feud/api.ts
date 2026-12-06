import { SCHEMA } from "./config";
import { getClient } from "./client";
import { cleanLookup } from "./codes";
import { mapPayload, mapState, type RawPayload } from "./mappers";
import type { DisplayPayload, GameState, ScoringTarget, ScreenMode } from "@/types/display";

export class FeudError extends Error {}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let result;
  try {
    result = await getClient().schema(SCHEMA).rpc(fn, args);
  } catch {
    throw new FeudError("Can't reach the game server. Check your connection and try again.");
  }
  if (result.error) {
    const { code, message } = result.error;
    // P0001 = messages we raise on purpose (already user-friendly).
    throw new FeudError(
      code === "P0001" || code === "23514"
        ? message
        : "Something went wrong talking to the game server. Please try again.",
    );
  }
  return result.data as T;
}

export interface CreatedGame {
  gameId: string;
  displayCode: string;
  hostCode: string;
  editCode: string;
}

export async function createGame(title: string): Promise<CreatedGame> {
  const r = await call<{ game_id: string; display_code: string; host_code: string; edit_code: string }>(
    "create_game",
    { p_title: title },
  );
  return { gameId: r.game_id, displayCode: r.display_code, hostCode: r.host_code, editCode: r.edit_code };
}

export type CodeRole = "edit" | "host" | "display";
export interface ResolvedCode {
  role: CodeRole;
  gameId: string;
  title: string;
  displayCode: string;
  alias: string | null;
}

export async function resolveCode(input: string): Promise<ResolvedCode | null> {
  const r = await call<{
    role: CodeRole; game_id: string; title: string; display_code: string; alias: string | null;
  } | null>("resolve_code", { p_code: cleanLookup(input) });
  return r ? { role: r.role, gameId: r.game_id, title: r.title, displayCode: r.display_code, alias: r.alias } : null;
}

export async function getDisplayPayload(code: string): Promise<DisplayPayload | null> {
  const r = await call<RawPayload | null>("get_display_payload", { p_code: cleanLookup(code) });
  return r ? mapPayload(r) : null;
}

export async function getHostPayload(code: string): Promise<DisplayPayload> {
  return mapPayload(await call<RawPayload>("get_host_payload", { p_host_code: cleanLookup(code) }));
}

export async function getEditPayload(code: string): Promise<DisplayPayload> {
  return mapPayload(await call<RawPayload>("get_game_for_edit", { p_edit_code: cleanLookup(code) }));
}

// ---- editing ----
export interface SaveGameInput {
  game: Record<string, unknown>;
  boards: Array<{
    id?: string;
    question_text: string;
    answers: Array<{ id?: string; answer_text: string; point_value: number }>;
  }>;
}

export async function saveGame(editCode: string, input: SaveGameInput): Promise<DisplayPayload> {
  return mapPayload(
    await call<RawPayload>("save_game", {
      p_edit_code: cleanLookup(editCode),
      p_game: input.game,
      p_boards: input.boards,
    }),
  );
}

export async function setAlias(editCode: string, alias: string): Promise<string | null> {
  const r = await call<{ alias: string | null }>("set_alias", {
    p_edit_code: cleanLookup(editCode),
    p_alias: alias,
  });
  return r.alias;
}

export async function rotateHostCode(editCode: string): Promise<string> {
  const r = await call<{ host_code: string }>("rotate_host_code", { p_edit_code: cleanLookup(editCode) });
  return r.host_code;
}

export async function deleteGame(editCode: string): Promise<void> {
  await call<null>("delete_game", { p_edit_code: cleanLookup(editCode) });
}

// ---- host controls (each returns the new state) ----
type RawState = Parameters<typeof mapState>[0];
async function host(fn: string, hostCode: string, args: Record<string, unknown> = {}): Promise<GameState> {
  return mapState(await call<RawState>(fn, { p_host_code: cleanLookup(hostCode), ...args }));
}

export const hostApi = {
  changeBoard: (code: string, boardId: string) => host("change_board", code, { p_board_id: boardId }),
  setScreen: (code: string, screen: ScreenMode) => host("set_screen", code, { p_screen: screen }),
  reveal: (code: string, answerId: string, team: ScoringTarget) =>
    host("reveal_answer", code, { p_answer_id: answerId, p_team: team }),
  adjustScore: (code: string, team: 1 | 2, delta: number) =>
    host("adjust_score", code, { p_team: team, p_delta: delta }),
  setScore: (code: string, team: 1 | 2, score: number) =>
    host("set_score", code, { p_team: team, p_score: score }),
  adjustStrikes: (code: string, delta: 1 | -1) => host("adjust_strikes", code, { p_delta: delta }),
  setAnswerFont: (code: string, size: number | null) => host("set_answer_font", code, { p_size: size }),
  setSound: (code: string, enabled: boolean, output?: "host" | "both" | "screen") =>
    host("set_sound", code, { p_enabled: enabled, ...(output ? { p_output: output } : {}) }),
  setPresentation: (
    code: string,
    opts: { showGameTitle?: boolean; showStrikesBar?: boolean; showScoresBar?: boolean },
  ) =>
    host("set_presentation", code, {
      p_show_game_title: opts.showGameTitle ?? null,
      p_show_strikes_bar: opts.showStrikesBar ?? null,
      p_show_scores_bar: opts.showScoresBar ?? null,
    }),
  reset: (code: string) => host("reset_session", code),
};
