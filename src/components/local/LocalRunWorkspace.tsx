"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { DisplayShell } from "@/components/display/DisplayShell";
import { getLocalGame } from "@/lib/local/database";
import { publishLocalDisplay } from "@/lib/local/display-channel";
import type { DisplayPayload } from "@/types/display";
import type { LocalGame } from "@/types/local";
import type { ScoringTarget, ScreenMode } from "@/types/sessions";

interface OperatorState {
  currentBoardId: string | null;
  currentScreen: ScreenMode;
  strikesCount: number;
  soundEnabled: boolean;
  showGameTitle: boolean;
  showStrikesBar: boolean;
  score1: number;
  score2: number;
  revealed: Record<string, ScoringTarget>;
}

function initialOperatorState(game: LocalGame): OperatorState {
  return {
    currentBoardId: game.boards[0]?.id ?? null,
    currentScreen: "pregame",
    strikesCount: 0,
    soundEnabled: true,
    showGameTitle: true,
    showStrikesBar: true,
    score1: 0,
    score2: 0,
    revealed: {},
  };
}

function makePayload(game: LocalGame, token: string, state: OperatorState): DisplayPayload {
  return {
    session: { id: token, publicToken: token, status: "live", startedAt: null, endedAt: null },
    game: {
      id: game.id,
      title: game.title,
      showTeamNames: game.showTeamNames,
      showScores: game.showScores,
      team1Name: game.team1Name,
      team2Name: game.team2Name,
      headingFont: "Oswald",
      subheadFont: "Gudea",
      bodyFont: "Merriweather",
      brandPrimaryColor: game.brandPrimaryColor,
      brandSecondaryColor: game.brandSecondaryColor,
      brandAccentColor: game.brandAccentColor,
      brandBackgroundColor: game.brandBackgroundColor,
    },
    assets: {
      logo: game.logoUrl ? { path: "local", bucket: "browser", mimeType: "image/*", url: game.logoUrl } : null,
      pregameImage: game.pregameUrl ? { path: "local", bucket: "browser", mimeType: "image/*", url: game.pregameUrl } : null,
      postgameImage: game.postgameUrl ? { path: "local", bucket: "browser", mimeType: "image/*", url: game.postgameUrl } : null,
    },
    state: {
      currentBoardId: state.currentBoardId,
      currentScreen: state.currentScreen,
      strikesCount: state.strikesCount,
      soundEnabled: state.soundEnabled,
      showGameTitle: state.showGameTitle,
      showStrikesBar: state.showStrikesBar,
      score1: state.score1,
      score2: state.score2,
    },
    boards: game.boards.map((board) => ({
      id: board.id,
      questionText: board.questionText,
      sortOrder: board.sortOrder,
      answers: board.answers.map((answer) => ({
        id: answer.id,
        displayPosition: answer.displayPosition,
        sortOrder: answer.displayPosition,
        pointValue: answer.pointValue,
        isRevealed: Boolean(state.revealed[answer.id]),
        answerText: state.revealed[answer.id] ? answer.answerText : null,
      })),
    })),
  };
}

export function LocalRunWorkspace({ gameId }: { gameId: string }) {
  const [game, setGame] = useState<LocalGame | null>(null);
  const [state, setState] = useState<OperatorState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const token = `local-${gameId}`;

  useEffect(() => {
    void getLocalGame(gameId).then((loaded) => {
      setGame(loaded);
      if (loaded) setState(initialOperatorState(loaded));
      setLoaded(true);
    });
  }, [gameId]);

  const payload = useMemo(() => (game && state ? makePayload(game, token, state) : null), [game, state, token]);

  useEffect(() => {
    if (payload) void publishLocalDisplay(token, payload);
  }, [payload, token]);

  if (!loaded) {
    return <div className="rounded-3xl border border-dashed border-[color:var(--border)] p-8">Loading local game…</div>;
  }

  if (!game || !state || !payload) {
    return <div className="rounded-3xl border border-dashed border-[color:var(--border)] p-8">This local game was not found in this browser. <Link className="underline" href="/dashboard">Return to dashboard</Link>.</div>;
  }

  const currentBoard = game.boards.find((board) => board.id === state.currentBoardId) ?? game.boards[0] ?? null;
  const patch = (changes: Partial<OperatorState>) => setState((current) => (current ? { ...current, ...changes } : current));
  const displayUrl = `${window.location.origin}/display/${token}`;

  const reveal = (answerId: string, target: ScoringTarget) => {
    const answer = currentBoard?.answers.find((item) => item.id === answerId);
    if (!answer) return;
    patch({
      revealed: { ...state.revealed, [answerId]: target },
      score1: target === "team_1" ? state.score1 + answer.pointValue : state.score1,
      score2: target === "team_2" ? state.score2 + answer.pointValue : state.score2,
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h1 className="text-2xl font-bold">{game.title}</h1><p className="mt-1 text-sm text-[color:var(--muted-foreground)]">Session state is temporary and stays in this browser.</p></div>
          <div className="flex flex-wrap gap-2">
            <Link className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" href={`/games/${game.id}/edit`}>Edit Game</Link>
            <button className="rounded-xl bg-[color:var(--secondary)] px-3 py-2 text-sm text-[color:var(--secondary-foreground)]" onClick={() => window.open(displayUrl, "_blank", "noopener,noreferrer")} type="button">Open Audience Display</button>
            <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => void navigator.clipboard.writeText(displayUrl)} type="button">Copy Display Link</button>
          </div>
        </div>
      </div>

      {!game.boards.length ? <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900">Add at least one board before running this game.</div> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
          <div className="text-sm text-[color:var(--muted-foreground)]">Board</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {game.boards.map((board) => <button className={board.id === state.currentBoardId ? "rounded-full bg-[color:var(--accent)] px-3 py-2 text-sm font-semibold" : "rounded-full border border-[color:var(--border)] px-3 py-2 text-sm"} key={board.id} onClick={() => patch({ currentBoardId: board.id, currentScreen: "board", strikesCount: 0 })} type="button">Board {board.sortOrder}</button>)}
          </div>
        </div>
        <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
          <div className="text-sm text-[color:var(--muted-foreground)]">Audience Screen</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["pregame", "board", "question_overlay", "postgame"] as ScreenMode[]).map((screen) => <button className={screen === state.currentScreen ? "rounded-xl bg-[color:var(--accent)] px-3 py-2 text-sm font-semibold" : "rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm"} key={screen} onClick={() => patch({ currentScreen: screen })} type="button">{screen.replace("_", " ")}</button>)}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <div className="overflow-hidden rounded-[2rem] border border-[color:var(--border)] bg-black/10">
          <div className="bg-[#101827] px-6 py-3 text-sm uppercase tracking-[.3em] text-yellow-300">Audience Preview</div>
          <div className="origin-top-left scale-[0.82]" style={{ width: "121.95%" }}><DisplayShell payload={payload} /></div>
        </div>
        <div className="space-y-6">
          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
            <h2 className="font-semibold">Scores and Strikes</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ScoreBox label={game.team1Name} score={state.score1} onChange={(score1) => patch({ score1 })} />
              <ScoreBox label={game.team2Name} score={state.score2} onChange={(score2) => patch({ score2 })} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2"><span className="font-medium">Strikes: {state.strikesCount}</span><button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => patch({ strikesCount: Math.max(0, state.strikesCount - 1) })} type="button">Remove</button><button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => patch({ strikesCount: Math.min(3, state.strikesCount + 1) })} type="button">Add</button></div>
          </div>

          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
            <h2 className="font-semibold">Presentation</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => patch({ showGameTitle: !state.showGameTitle })} type="button">{state.showGameTitle ? "Hide" : "Show"} Title</button>
              <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => patch({ showStrikesBar: !state.showStrikesBar })} type="button">{state.showStrikesBar ? "Hide" : "Show"} Strikes</button>
              <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => patch({ soundEnabled: !state.soundEnabled })} type="button">Sound {state.soundEnabled ? "On" : "Off"}</button>
              <button className="rounded-xl border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => setState(initialOperatorState(game))} type="button">Reset Session</button>
            </div>
          </div>

          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
            <h2 className="font-semibold">{currentBoard?.questionText ?? "No board selected"}</h2>
            <div className="mt-4 space-y-3">
              {currentBoard?.answers.map((answer) => (
                <div className="rounded-2xl border border-[color:var(--border)] bg-white/70 p-3" key={answer.id}>
                  <div className="font-medium">{answer.displayPosition}. {answer.answerText} · {answer.pointValue}</div>
                  {state.revealed[answer.id] ? <div className="mt-2 text-sm font-medium text-green-700">Revealed</div> : <div className="mt-2 flex flex-wrap gap-2"><button className="rounded-xl border border-[color:var(--border)] px-2 py-1 text-sm" onClick={() => reveal(answer.id, "team_1")} type="button">Reveal T1</button><button className="rounded-xl border border-[color:var(--border)] px-2 py-1 text-sm" onClick={() => reveal(answer.id, "team_2")} type="button">Reveal T2</button><button className="rounded-xl border border-[color:var(--border)] px-2 py-1 text-sm" onClick={() => reveal(answer.id, "none")} type="button">Reveal Only</button></div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ScoreBox({ label, score, onChange }: { label: string; score: number; onChange: (value: number) => void }) {
  return <div className="rounded-2xl bg-white/70 p-4"><div className="text-sm text-[color:var(--muted-foreground)]">{label}</div><div className="text-3xl font-bold">{score}</div><div className="mt-3 flex gap-2"><button className="rounded-xl border border-[color:var(--border)] px-3 py-2" onClick={() => onChange(Math.max(0, score - 1))} type="button">−1</button><button className="rounded-xl border border-[color:var(--border)] px-3 py-2" onClick={() => onChange(score + 1)} type="button">+1</button></div></div>;
}
