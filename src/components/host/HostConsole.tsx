"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

import { ConfirmDialog, CopyField, PageState, Toast } from "@/components/ui";
import { ScaledPreview } from "./ScaledPreview";
import { FeudError, hostApi } from "@/lib/feud/api";
import { useLivePayload } from "@/lib/feud/use-live-payload";
import type { DisplayPayload, GameState, ScoringTarget, ScreenMode } from "@/types/display";

const SCREENS: Array<{ value: ScreenMode; label: string; help: string }> = [
  { value: "pregame", label: "Title", help: "Opening image and game title" },
  { value: "board", label: "Board", help: "The question and answers" },
  { value: "question_overlay", label: "Big question", help: "Question only, full screen" },
  { value: "postgame", label: "Closing", help: "Closing image and title" },
];

function Section({ title, children, id }: { title: string; children: React.ReactNode; id: string }) {
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id} className="card-title">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function HostConsole({ code }: { code: string }) {
  const { payload, status, error, connected, refresh, ping, update } = useLivePayload(code, "host");
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  /** Run a host action; apply the confirmed state locally, then tell other screens. */
  const act = useCallback(
    async (
      fn: () => Promise<GameState>,
      extra?: (p: DisplayPayload) => DisplayPayload,
    ) => {
      try {
        const state = await fn();
        update((p) => (extra ? extra({ ...p, state }) : { ...p, state }));
        ping();
      } catch (e) {
        setToast(e instanceof FeudError ? e.message : "That didn’t work. Please try again.");
        void refresh();
      }
    },
    [ping, refresh, update],
  );

  if (status === "missing") {
    return (
      <PageState kind="error" title="That host code isn’t valid" body="Check the code, or ask the game’s creator for the host code.">
        <Link className="btn btn-primary" href="/">Back to start</Link>
      </PageState>
    );
  }
  if (!payload) {
    return status === "error"
      ? <PageState kind="error" title="Can’t reach the game" body={error ?? undefined}>
          <button className="btn btn-primary" onClick={() => void refresh()}>Try again</button>
        </PageState>
      : <PageState kind="loading" title="Loading your game…" />;
  }

  const { game, state, boards } = payload;
  const board = boards.find((b) => b.id === state.currentBoardId) ?? boards[0] ?? null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const shareName = payload.alias ?? payload.displayCode ?? "";
  const screenUrl = `${origin}/play/${shareName}`;
  const embedUrl = `${origin}/embed/${shareName}`;

  const revealLocal = (answerId: string, team: ScoringTarget) => (p: DisplayPayload): DisplayPayload => ({
    ...p,
    boards: p.boards.map((b) => ({
      ...b,
      answers: b.answers.map((a) => (a.id === answerId ? { ...a, isRevealed: true, revealedForTeam: team } : a)),
    })),
  });

  return (
    <div className="space-y-6">
      <Toast message={toast} onDismiss={() => setToast(null)} />
      <ConfirmDialog
        open={confirmReset}
        title="Reset the whole game?"
        body="This hides every answer, sets both scores and strikes to zero, and returns to the title screen. It can’t be undone."
        confirmLabel="Reset game"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void act(() => hostApi.reset(code), (p) => ({
            ...p,
            boards: p.boards.map((b) => ({
              ...b,
              answers: b.answers.map((a) => ({ ...a, isRevealed: false, revealedForTeam: null })),
            })),
          }));
        }}
      />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{game.title}</h1>
          <p className="help" role="status">
            <span aria-hidden>{connected ? "🟢" : "🟠"}</span>{" "}
            {connected ? "Live — screens update instantly" : "Connecting… screens still update every few seconds"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-primary" href={screenUrl} target="_blank" rel="noopener">
            Open audience screen<span className="sr-only"> (new tab)</span> ↗
          </a>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Section id="preview-h" title="What the audience sees">
            <ScaledPreview title="Audience screen preview" src={`${origin}/embed/${payload.displayCode ?? shareName}?mute=1`} />
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Screen">
              {SCREENS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className="btn"
                  aria-pressed={state.currentScreen === s.value}
                  onClick={() => void act(() => hostApi.setScreen(code, s.value))}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Section>

          <Section id="boards-h" title="Questions">
            {boards.length === 0 ? (
              <p className="help">This game has no questions yet. Add some in the editor.</p>
            ) : (
              <ol className="space-y-2">
                {boards.map((b, i) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      className="btn w-full justify-start text-left"
                      aria-pressed={b.id === board?.id}
                      aria-current={b.id === board?.id ? "true" : undefined}
                      onClick={() => void act(() => hostApi.changeBoard(code, b.id))}
                    >
                      <span className="font-extrabold">{i + 1}.</span> {b.questionText}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          {board ? (
            <Section id="answers-h" title={`Answers — ${board.questionText}`}>
              <ul className="space-y-3">
                {board.answers.map((a) => (
                  <li key={a.id} className="rounded-xl border-2 border-[color:var(--border)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-lg font-bold">{a.displayPosition}. {a.answerText}</div>
                        <div className="help">{a.pointValue} points</div>
                      </div>
                      {a.isRevealed ? (
                        <span className="font-bold text-[color:var(--success)]">
                          ✓ Shown{a.revealedForTeam === "team_1" ? ` · ${game.team1Name}` : a.revealedForTeam === "team_2" ? ` · ${game.team2Name}` : ""}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-2" role="group" aria-label={`Reveal ${a.answerText}`}>
                          <button className="btn btn-accent btn-sm" type="button"
                            onClick={() => void act(() => hostApi.reveal(code, a.id, "team_1"), revealLocal(a.id, "team_1"))}>
                            Give to {game.team1Name}
                          </button>
                          <button className="btn btn-accent btn-sm" type="button"
                            onClick={() => void act(() => hostApi.reveal(code, a.id, "team_2"), revealLocal(a.id, "team_2"))}>
                            Give to {game.team2Name}
                          </button>
                          <button className="btn btn-sm" type="button"
                            onClick={() => void act(() => hostApi.reveal(code, a.id, "none"), revealLocal(a.id, "none"))}>
                            Show only
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>

        <div className="space-y-6">
          <Section id="scores-h" title="Scores">
            <div className="grid gap-3 sm:grid-cols-2">
              {([[1, game.team1Name, state.score1], [2, game.team2Name, state.score2]] as const).map(([team, name, score]) => (
                <div key={team} className="rounded-xl bg-[color:var(--surface-2)] p-3 text-center">
                  <div className="font-semibold">{name}</div>
                  <div className="text-5xl font-black" aria-live="polite">{score}</div>
                  <div className="mt-2 flex justify-center gap-2">
                    <button className="btn" type="button" aria-label={`Subtract one point from ${name}`}
                      onClick={() => void act(() => hostApi.adjustScore(code, team, -1))}>−1</button>
                    <button className="btn" type="button" aria-label={`Add one point to ${name}`}
                      onClick={() => void act(() => hostApi.adjustScore(code, team, 1))}>+1</button>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="strikes-h" title="Strikes">
            <div className="text-center text-4xl font-black text-[color:var(--danger)]" aria-live="polite">
              {state.strikesCount === 0 ? <span className="text-[color:var(--muted)]">None</span> : "✗ ".repeat(state.strikesCount)}
              <span className="sr-only">{state.strikesCount} of 3 strikes</span>
            </div>
            <div className="mt-3 flex justify-center gap-2">
              <button className="btn" type="button" disabled={state.strikesCount === 0}
                onClick={() => void act(() => hostApi.adjustStrikes(code, -1))}>Remove strike</button>
              <button className="btn btn-danger" type="button" disabled={state.strikesCount >= 3}
                onClick={() => void act(() => hostApi.adjustStrikes(code, 1))}>Add strike</button>
            </div>
          </Section>

          <Section id="display-h" title="Display options">
            <div className="flex flex-wrap gap-2">
              <button className="btn" type="button" aria-pressed={state.showGameTitle}
                onClick={() => void act(() => hostApi.setPresentation(code, { showGameTitle: !state.showGameTitle }))}>
                Game title: {state.showGameTitle ? "shown" : "hidden"}
              </button>
              <button className="btn" type="button" aria-pressed={state.showStrikesBar}
                onClick={() => void act(() => hostApi.setPresentation(code, { showStrikesBar: !state.showStrikesBar }))}>
                Strikes bar: {state.showStrikesBar ? "shown" : "hidden"}
              </button>
              <button className="btn" type="button" aria-pressed={state.showScoresBar}
                onClick={() => void act(() => hostApi.setPresentation(code, { showScoresBar: !state.showScoresBar }))}>
                Scores bar: {state.showScoresBar ? "shown" : "hidden"}
              </button>
              <button className="btn" type="button" aria-pressed={state.soundEnabled}
                onClick={() => void act(() => hostApi.setSound(code, !state.soundEnabled))}>
                Sound: {state.soundEnabled ? "on" : "off"}
              </button>
            </div>
          </Section>

          <Section id="share-h" title="Share the screen">
            <div className="space-y-3">
              <CopyField label="Link for the audience" value={screenUrl} hint="Open on a projector or TV." />
              <CopyField label="Link for slides" value={embedUrl} hint="Use in a web-embed add-in in Slides or PowerPoint." />
              {payload.displayCode ? (
                <CopyField mono label="Screen code" value={payload.displayCode.replace(/(.{4})(?=.)/g, "$1-")} />
              ) : null}
            </div>
          </Section>

          <button className="btn btn-danger w-full" type="button" onClick={() => setConfirmReset(true)}>
            Reset game…
          </button>
        </div>
      </div>
    </div>
  );
}
