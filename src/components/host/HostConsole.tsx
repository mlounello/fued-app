"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

import { ConfirmDialog, CopyField, PageState, Toast } from "@/components/ui";
import { ScaledPreview } from "./ScaledPreview";
import { SoundGate } from "@/components/display/SoundGate";
import { useDisplaySounds } from "@/components/display/useDisplaySounds";
import { FeudError, hostApi } from "@/lib/feud/api";
import { useLivePayload } from "@/lib/feud/use-live-payload";
import type { DisplayPayload, GameState, ScoringTarget, ScreenMode } from "@/types/display";

const SCREENS: Array<{ value: ScreenMode; label: string; help: string }> = [
  { value: "pregame", label: "Title", help: "Opening image and game title" },
  { value: "board", label: "Board", help: "The question and answers" },
  { value: "question_overlay", label: "Big question", help: "Question only, full screen" },
  { value: "postgame", label: "Closing", help: "Closing image and title" },
];

const SOUND_OPTIONS: Array<{ value: "off" | "host" | "both" | "screen"; label: string; help: string }> = [
  { value: "off", label: "Off", help: "off" },
  { value: "host", label: "Host", help: "this host device only" },
  { value: "both", label: "Both", help: "host device and audience screen" },
  { value: "screen", label: "Screen", help: "audience screen only" },
];

function Section({ title, children, id }: { title: string; children: React.ReactNode; id: string }) {
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id} className="card-title">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function HostConsole({ code }: { code: string }) {
  const { payload, status, error, connected, refresh, ping, update } = useLivePayload(code, "host");
  // When sound output is Host or Both, this device plays the buzzer/ding (e.g. a video wall with no speakers).
  useDisplaySounds(payload, true, "host");
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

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

  const onBoard = state.currentScreen === "board";
  const boardIndex = board ? boards.findIndex((b) => b.id === board.id) : -1;
  const toggle = (label: string, on: boolean, run: () => void, onText = "shown", offText = "hidden") => (
    <button className="btn btn-sm" type="button" aria-pressed={on} onClick={run}>
      {label}: {on ? onText : offText}
    </button>
  );

  return (
    <div className="space-y-4">
      <SoundGate wanted />
      <Toast message={toast} onDismiss={() => setToast(null)} />
      <ConfirmDialog
        open={confirmReset}
        title="Reset the whole game?"
        body="This hides every answer, sets both scores and strikes to zero, and returns to the title screen. It can’t be undone."
        confirmLabel="Reset game"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          setShareOpen(false);
          void act(() => hostApi.reset(code), (p) => ({
            ...p,
            boards: p.boards.map((b) => ({
              ...b,
              answers: b.answers.map((a) => ({ ...a, isRevealed: false, revealedForTeam: null })),
            })),
          }));
        }}
      />

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{game.title}</h1>
          <p className="help" role="status">
            <span aria-hidden>{connected ? "🟢" : "🟠"}</span>{" "}
            {connected ? "Live — screens update instantly" : "Connecting… screens still update every few seconds"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" type="button" aria-expanded={shareOpen} aria-controls="share-panel"
            onClick={() => setShareOpen((o) => !o)}>
            Options {shareOpen ? "▲" : "▼"}
          </button>
          <a className="btn btn-primary" href={screenUrl} target="_blank" rel="noopener">
            Open audience screen<span className="sr-only"> (new tab)</span> ↗
          </a>
        </div>
      </header>

      {shareOpen ? (
        <section id="share-panel" className="card" aria-label="Options">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <CopyField label="Link for the audience" value={screenUrl} hint="Open on a projector or TV." />
            <CopyField label="Link for slides" value={embedUrl} hint="Use in a web-embed add-in in Slides or PowerPoint." />
            {payload.alias ? (
              <CopyField label="Control room link (private)" value={`${origin}/host/${payload.alias}`} hint="Opens this host console with no code." />
            ) : null}
            {payload.displayCode ? (
              <CopyField mono label="Screen code" value={payload.displayCode.replace(/(.{4})(?=.)/g, "$1-")} />
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-[color:var(--border)] pt-3">
            <Link className="btn" href={`/edit/${encodeURIComponent(payload.alias ?? code)}`}>
              Edit game
            </Link>
            <button className="btn btn-danger" type="button" onClick={() => setConfirmReset(true)}>
              Reset game…
            </button>
          </div>
        </section>
      ) : null}

      <section className="card" aria-label="Display options">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Screen">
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
          <span className="mx-1 hidden h-8 w-px bg-[color:var(--border)] md:block" aria-hidden />
          {toggle("Title", state.showGameTitle, () => void act(() => hostApi.setPresentation(code, { showGameTitle: !state.showGameTitle })))}
          {onBoard ? toggle("Strikes bar", state.showStrikesBar, () => void act(() => hostApi.setPresentation(code, { showStrikesBar: !state.showStrikesBar }))) : null}
          {onBoard ? (
            <div className="flex items-center gap-1" role="group" aria-label="Answer text size">
              <button type="button" className="btn btn-sm" aria-pressed={state.answerFontSize === null}
                onClick={() => void act(() => hostApi.setAnswerFont(code, state.answerFontSize === null ? 45 : null))}>
                Text size: {state.answerFontSize === null ? "auto" : "manual"}
              </button>
              {state.answerFontSize !== null ? (
                <>
                  <button type="button" className="btn btn-sm" aria-label="Smaller answer text"
                    disabled={state.answerFontSize <= 10}
                    onClick={() => void act(() => hostApi.setAnswerFont(code, Math.max(10, state.answerFontSize! - 3)))}>▼</button>
                  <span className="min-w-8 text-center text-sm font-bold" aria-live="polite">{state.answerFontSize}</span>
                  <button type="button" className="btn btn-sm" aria-label="Larger answer text"
                    disabled={state.answerFontSize >= 150}
                    onClick={() => void act(() => hostApi.setAnswerFont(code, Math.min(150, state.answerFontSize! + 3)))}>▲</button>
                </>
              ) : null}
            </div>
          ) : null}
          {onBoard ? toggle("Scores bar", state.showScoresBar, () => void act(() => hostApi.setPresentation(code, { showScoresBar: !state.showScoresBar }))) : null}
          <span className="mx-1 hidden h-8 w-px bg-[color:var(--border)] md:block" aria-hidden />
          <div className="flex items-center gap-1" role="group" aria-label="Sound plays on">
            <span className="mr-1 text-sm font-semibold">Sound:</span>
            {SOUND_OPTIONS.map((o) => {
              const active = o.value === "off" ? !state.soundEnabled : state.soundEnabled && state.soundOutput === o.value;
              return (
                <button key={o.value} type="button" className="btn btn-sm" aria-pressed={active}
                  aria-label={`Sound: ${o.help}`}
                  onClick={() => void act(() => o.value === "off"
                    ? hostApi.setSound(code, false)
                    : hostApi.setSound(code, true, o.value))}>
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Section id="preview-h" title="What the audience sees">
            <ScaledPreview title="Audience screen preview" src={`${origin}/embed/${payload.displayCode ?? shareName}?mute=1`} />
          </Section>

          {onBoard ? (
            <Section id="scoring-h" title="Scores and strikes">
              <div className="grid grid-cols-3 gap-2">
                {([[1, game.team1Name, state.score1], [2, game.team2Name, state.score2]] as const).map(([team, name, score]) => (
                  <div key={team} className="rounded-xl bg-[color:var(--surface-2)] p-2 text-center">
                    <div className="truncate text-sm font-semibold">{name}</div>
                    <div className="text-4xl font-black" aria-live="polite">{score}</div>
                    <div className="mt-1 flex justify-center gap-1">
                      <button className="btn btn-sm" type="button" aria-label={`Subtract one point from ${name}`}
                        onClick={() => void act(() => hostApi.adjustScore(code, team, -1))}>−1</button>
                      <button className="btn btn-sm" type="button" aria-label={`Add one point to ${name}`}
                        onClick={() => void act(() => hostApi.adjustScore(code, team, 1))}>+1</button>
                    </div>
                  </div>
                ))}
                <div className="rounded-xl bg-[color:var(--surface-2)] p-2 text-center">
                  <div className="text-sm font-semibold">Strikes</div>
                  <div className="text-4xl font-black text-[color:var(--danger)]" aria-live="polite">
                    {state.strikesCount}
                    <span className="sr-only"> of 3 strikes</span>
                  </div>
                  <div className="mt-1 flex justify-center gap-1">
                    <button className="btn btn-sm" type="button" disabled={state.strikesCount === 0}
                      aria-label="Remove strike" onClick={() => void act(() => hostApi.adjustStrikes(code, -1))}>−</button>
                    <button className="btn btn-danger btn-sm" type="button" disabled={state.strikesCount >= 3}
                      aria-label="Add strike" onClick={() => void act(() => hostApi.adjustStrikes(code, 1))}>✗ Add strike</button>
                  </div>
                </div>
              </div>
            </Section>
          ) : null}
        </div>

        <div className="space-y-4">
          {!onBoard ? (
            <section className="card">
              <p className="help">
                Scores, strikes and answers are hidden while the {state.currentScreen === "pregame" ? "title" : state.currentScreen === "postgame" ? "closing" : "big question"} screen is showing, so nothing is changed by accident. Choose <strong>Board</strong> to run the game.
              </p>
            </section>
          ) : (
            <>
              <Section id="boards-h" title="Question">
                {boards.length === 0 ? (
                  <p className="help">This game has no questions yet. Add some in the editor.</p>
                ) : (
                  <div className="flex items-center gap-2">
                    <button className="btn" type="button" aria-label="Previous question" disabled={boardIndex <= 0}
                      onClick={() => void act(() => hostApi.changeBoard(code, boards[boardIndex - 1].id))}>◀</button>
                    <select
                      className="input min-w-0 flex-1"
                      aria-label="Current question"
                      value={board?.id ?? ""}
                      onChange={(e) => void act(() => hostApi.changeBoard(code, e.target.value))}
                    >
                      {boards.map((b, i) => (
                        <option key={b.id} value={b.id}>{i + 1}. {b.questionText}</option>
                      ))}
                    </select>
                    <button className="btn" type="button" aria-label="Next question" disabled={boardIndex < 0 || boardIndex >= boards.length - 1}
                      onClick={() => void act(() => hostApi.changeBoard(code, boards[boardIndex + 1].id))}>▶</button>
                  </div>
                )}
              </Section>

              {board ? (
                <Section id="answers-h" title="Answers">
                  <p className="mb-2 font-bold">{board.questionText}</p>
                  <ul className="space-y-2">
                    {board.answers.map((a) => (
                      <li key={a.id} className="rounded-xl border-2 border-[color:var(--border)] p-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold">{a.displayPosition}. {a.answerText}</div>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
