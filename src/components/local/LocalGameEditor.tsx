"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { fileToDataUrl, getLocalGame, saveLocalGame, subscribeToLocalDatabase } from "@/lib/local/database";
import type { LocalAnswer, LocalBoard, LocalGame } from "@/types/local";

type Tab = "setup" | "boards" | "assets";

export function LocalGameEditor({ gameId }: { gameId: string }) {
  const [game, setGame] = useState<LocalGame | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>("setup");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setGame(await getLocalGame(gameId));
    setLoaded(true);
  }, [gameId]);
  useEffect(() => {
    void load();
    return subscribeToLocalDatabase(() => void load());
  }, [load]);

  const commit = async (next: LocalGame, success = "Saved locally.") => {
    try {
      const saved = await saveLocalGame(next);
      setGame(saved);
      setMessage(success);
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unable to save local game.");
    }
  };

  if (!loaded) {
    return <div className="rounded-3xl border border-dashed border-[color:var(--border)] p-8">Loading local game…</div>;
  }

  if (!game) {
    return (
      <div className="space-y-4 rounded-3xl border border-dashed border-[color:var(--border)] p-8">
        <p>This local game was not found in this browser.</p>
        <Link className="underline" href="/dashboard">Return to dashboard</Link>
      </div>
    );
  }

  const updateBoard = (boardId: string, updater: (board: LocalBoard) => LocalBoard) => ({
    ...game,
    boards: game.boards.map((board) => (board.id === boardId ? updater(board) : board)),
  });

  const updateAnswer = (boardId: string, answerId: string, updater: (answer: LocalAnswer) => LocalAnswer) =>
    updateBoard(boardId, (board) => ({
      ...board,
      answers: board.answers.map((answer) => (answer.id === answerId ? updater(answer) : answer)),
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{game.title}</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">Editing this browser’s local copy.</p>
        </div>
        <div className="flex gap-2">
          <Link className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" href="/dashboard">Dashboard</Link>
          <Link className="rounded-xl bg-[color:var(--secondary)] px-3 py-2 text-sm text-[color:var(--secondary-foreground)]" href={`/games/${game.id}/run`}>Open Operator</Link>
        </div>
      </div>

      <div className="flex gap-2">
        {(["setup", "boards", "assets"] as Tab[]).map((item) => (
          <button className={tab === item ? "rounded-xl bg-[color:var(--accent)] px-3 py-2 font-semibold" : "rounded-xl border border-[color:var(--border)] px-3 py-2"} key={item} onClick={() => setTab(item)} type="button">
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>

      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {tab === "setup" ? (
        <form
          className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-6"
          onSubmit={(event) => {
            event.preventDefault();
            void commit(game);
          }}
        >
          <h2 className="text-xl font-semibold">Game Setup</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <TextField label="Title" value={game.title} onChange={(title) => setGame({ ...game, title })} />
            <TextField label="Team 1" value={game.team1Name} onChange={(team1Name) => setGame({ ...game, team1Name })} />
            <TextField label="Team 2" value={game.team2Name} onChange={(team2Name) => setGame({ ...game, team2Name })} />
            <div className="grid gap-3">
              <CheckField checked={game.showTeamNames} label="Show team names" onChange={(showTeamNames) => setGame({ ...game, showTeamNames })} />
              <CheckField checked={game.showScores} label="Show scores" onChange={(showScores) => setGame({ ...game, showScores })} />
            </div>
            <TextField label="Primary color" value={game.brandPrimaryColor} onChange={(brandPrimaryColor) => setGame({ ...game, brandPrimaryColor })} />
            <TextField label="Secondary color" value={game.brandSecondaryColor} onChange={(brandSecondaryColor) => setGame({ ...game, brandSecondaryColor })} />
            <TextField label="Accent color" value={game.brandAccentColor ?? ""} onChange={(value) => setGame({ ...game, brandAccentColor: value || null })} />
            <TextField label="Background color" value={game.brandBackgroundColor ?? ""} onChange={(value) => setGame({ ...game, brandBackgroundColor: value || null })} />
          </div>
          <button className="mt-6 rounded-xl bg-[color:var(--secondary)] px-4 py-2 text-sm text-[color:var(--secondary-foreground)]" type="submit">Save Setup Locally</button>
        </form>
      ) : null}

      {tab === "boards" ? (
        <div className="space-y-4">
          {game.boards.map((board) => (
            <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-6" key={board.id}>
              <div className="flex flex-wrap items-start gap-3">
                <textarea className="min-h-20 flex-1 rounded-xl border border-[color:var(--border)] bg-white px-3 py-2" onChange={(event) => setGame(updateBoard(board.id, (item) => ({ ...item, questionText: event.target.value })))} value={board.questionText} />
                <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => void commit(game)} type="button">Save Board</button>
                <button className="rounded-xl border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => void commit({ ...game, boards: game.boards.filter((item) => item.id !== board.id) }, "Board deleted locally.")} type="button">Delete Board</button>
              </div>
              <div className="mt-4 space-y-3">
                {board.answers.map((answer) => (
                  <div className="grid gap-3 rounded-2xl border border-[color:var(--border)] bg-white/70 p-3 md:grid-cols-[40px_1fr_100px_auto] md:items-center" key={answer.id}>
                    <span>{answer.displayPosition}</span>
                    <input className="rounded-xl border border-[color:var(--border)] px-3 py-2" onChange={(event) => setGame(updateAnswer(board.id, answer.id, (item) => ({ ...item, answerText: event.target.value })))} value={answer.answerText} />
                    <input className="rounded-xl border border-[color:var(--border)] px-3 py-2" min="0" onChange={(event) => setGame(updateAnswer(board.id, answer.id, (item) => ({ ...item, pointValue: Number(event.target.value) })))} type="number" value={answer.pointValue} />
                    <button className="rounded-xl border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => void commit(updateBoard(board.id, (item) => ({ ...item, answers: item.answers.filter((candidate) => candidate.id !== answer.id).map((candidate, index) => ({ ...candidate, displayPosition: index + 1 })) })), "Answer deleted locally.")} type="button">Delete</button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="rounded-xl bg-[color:var(--secondary)] px-4 py-2 text-sm text-[color:var(--secondary-foreground)]"
                  disabled={board.answers.length >= 8}
                  onClick={() => void commit(updateBoard(board.id, (item) => ({ ...item, answers: [...item.answers, { id: crypto.randomUUID(), answerText: "New answer", pointValue: 0, displayPosition: item.answers.length + 1 }] })), "Answer added locally.")}
                  type="button"
                >
                  Add Answer
                </button>
                <button className="rounded-xl border border-[color:var(--border)] px-4 py-2 text-sm" onClick={() => void commit(game)} type="button">Save Answers</button>
              </div>
            </div>
          ))}
          <button
            className="rounded-xl bg-[color:var(--secondary)] px-4 py-2 text-sm text-[color:var(--secondary-foreground)]"
            onClick={() => void commit({ ...game, boards: [...game.boards, { id: crypto.randomUUID(), questionText: "New question", sortOrder: game.boards.length + 1, answers: [] }] }, "Board added locally.")}
            type="button"
          >
            Add Board
          </button>
        </div>
      ) : null}

      {tab === "assets" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <AssetField imageUrl={game.logoUrl} label="Logo" onSave={(logoUrl) => commit({ ...game, logoUrl }, "Logo saved locally.")} />
          <AssetField imageUrl={game.pregameUrl} label="Pregame Image" onSave={(pregameUrl) => commit({ ...game, pregameUrl }, "Pregame image saved locally.")} />
          <AssetField imageUrl={game.postgameUrl} label="Postgame Image" onSave={(postgameUrl) => commit({ ...game, postgameUrl }, "Postgame image saved locally.")} />
        </div>
      ) : null}
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="grid gap-2"><span className="text-sm font-medium">{label}</span><input className="rounded-xl border border-[color:var(--border)] bg-white px-3 py-2" onChange={(event) => onChange(event.target.value)} value={value} /></label>;
}

function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input checked={checked} onChange={(event) => onChange(event.target.checked)} type="checkbox" />{label}</label>;
}

function AssetField({ label, imageUrl, onSave }: { label: string; imageUrl: string | null; onSave: (url: string | null) => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-5">
      <div className="font-medium">{label}</div>
      <div className="mt-3 aspect-video overflow-hidden rounded-xl border border-[color:var(--border)] bg-white/50">
        {imageUrl ? <img alt={label} className="h-full w-full object-contain" src={imageUrl} /> : <div className="flex h-full items-center justify-center text-sm text-[color:var(--muted-foreground)]">No local image</div>}
      </div>
      <input
        accept="image/png,image/jpeg,image/webp"
        className="mt-3 block w-full text-sm"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          void fileToDataUrl(file).then(onSave).catch((caughtError) => setError(caughtError instanceof Error ? caughtError.message : "Unable to save image."));
        }}
        type="file"
      />
      {imageUrl ? <button className="mt-3 rounded-xl border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => void onSave(null)} type="button">Remove Image</button> : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
