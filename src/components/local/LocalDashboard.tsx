"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  addLocalGame,
  deleteLocalGame,
  duplicateLocalGame,
  getLocalDatabase,
  replaceLocalDatabase,
  subscribeToLocalDatabase,
} from "@/lib/local/database";
import type { LocalGame } from "@/types/local";

export function LocalDashboard() {
  const router = useRouter();
  const importRef = useRef<HTMLInputElement | null>(null);
  const [games, setGames] = useState<LocalGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const state = await getLocalDatabase();
      setGames([...state.games].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unable to load local games.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return subscribeToLocalDatabase(() => void load());
  }, [load]);

  const create = async () => {
    const game = await addLocalGame();
    router.push(`/games/${game.id}/edit`);
  };

  const exportGames = async () => {
    const state = await getLocalDatabase();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fued-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importGames = async (file: File) => {
    const parsed = JSON.parse(await file.text()) as unknown;
    await replaceLocalDatabase(parsed);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Fued</h1>
          <p className="mt-2 text-[color:var(--muted-foreground)]">
            Games live only in this browser. No account or database connection is used.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-xl border border-[color:var(--border)] px-4 py-2 text-sm" onClick={() => void exportGames()} type="button">
            Export Backup
          </button>
          <button className="rounded-xl border border-[color:var(--border)] px-4 py-2 text-sm" onClick={() => importRef.current?.click()} type="button">
            Import Backup
          </button>
          <input
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void importGames(file).catch((caughtError) => {
                setError(caughtError instanceof Error ? caughtError.message : "Unable to import backup.");
              });
              event.currentTarget.value = "";
            }}
            ref={importRef}
            type="file"
          />
          <button className="rounded-xl bg-[color:var(--secondary)] px-4 py-2 text-sm text-[color:var(--secondary-foreground)]" onClick={() => void create()} type="button">
            Create New Game
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Local games stay on this browser and device. Use Export Backup before clearing browser data or moving computers.
      </div>

      {error ? <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-red-800">{error}</div> : null}
      {loading ? <div className="rounded-3xl border border-dashed border-[color:var(--border)] p-8">Loading local games…</div> : null}
      {!loading && !games.length ? (
        <div className="rounded-3xl border border-dashed border-[color:var(--border)] bg-[color:var(--card)] p-8">
          No local games yet. Create one when you are ready.
        </div>
      ) : null}

      <div className="grid gap-4">
        {games.map((game) => (
          <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--card)] p-5" key={game.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-lg font-semibold">{game.title}</div>
                <div className="text-sm text-[color:var(--muted-foreground)]">
                  {game.boards.length} {game.boards.length === 1 ? "board" : "boards"} · saved locally {new Date(game.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" href={`/games/${game.id}/edit`}>Edit</Link>
                <Link className="rounded-xl bg-[color:var(--secondary)] px-3 py-2 text-sm text-[color:var(--secondary-foreground)]" href={`/games/${game.id}/run`}>Open Operator</Link>
                <button className="rounded-xl border border-[color:var(--border)] px-3 py-2 text-sm" onClick={() => void duplicateLocalGame(game.id)} type="button">Duplicate</button>
                <button
                  className="rounded-xl border border-red-300 px-3 py-2 text-sm text-red-700"
                  onClick={() => {
                    if (window.confirm(`Delete “${game.title}” from this browser?`)) {
                      void deleteLocalGame(game.id);
                    }
                  }}
                  type="button"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
