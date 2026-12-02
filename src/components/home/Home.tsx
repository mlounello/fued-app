"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CopyField, CopyButton } from "@/components/ui";
import { createGame, FeudError, resolveCode, type CreatedGame } from "@/lib/feud/api";
import { cleanLookup, formatCode } from "@/lib/feud/codes";
import { forgetGame, loadRecent, rememberGame, type RecentGame } from "@/lib/feud/recent";

const ROLE_LABEL = { edit: "Editor", host: "Host", display: "Screen" } as const;
const ROLE_PATH = { edit: "edit", host: "host", display: "play" } as const;

function CreateCard() {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<(CreatedGame & { title: string }) | null>(null);

  if (created) return <CreatedPanel game={created} />;

  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const name = title.trim() || "Untitled Game";
          const game = await createGame(name);
          rememberGame({ title: name, code: game.editCode, role: "edit" });
          rememberGame({ title: name, code: game.hostCode, role: "host" });
          setCreated({ ...game, title: name });
        } catch (err) {
          setError(err instanceof FeudError ? err.message : "Could not create the game.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="card-title">Create a new game</h2>
      <p className="help">You get three codes to share. No account needed.</p>
      <label className="field mt-4">
        <span className="label">Game name</span>
        <input
          className="input"
          value={title}
          maxLength={120}
          placeholder="e.g. Siena Trivia Night"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-lg mt-4 w-full" disabled={busy}>
        {busy ? "Creating…" : "Create game"}
      </button>
    </form>
  );
}

function CreatedPanel({ game }: { game: CreatedGame & { title: string } }) {
  const all =
    `${game.title}\nScreen code: ${formatCode(game.displayCode)}\n` +
    `Host code: ${formatCode(game.hostCode)}\nEdit code: ${formatCode(game.editCode)}`;
  return (
    <section className="card" aria-labelledby="created-h">
      <h2 id="created-h" className="card-title">“{game.title}” is ready</h2>
      <p className="mt-2 rounded-lg bg-[color:var(--accent)] p-3 font-semibold text-[color:var(--accent-text)]">
        Save these codes now. The host and edit codes can’t be shown again
        (they’re also remembered in this browser).
      </p>
      <div className="mt-4 space-y-4">
        <CopyField mono label="Screen code" value={formatCode(game.displayCode)}
          hint="Safe to share with the audience. Shows the game board only." />
        <CopyField mono label="Host code" value={formatCode(game.hostCode)}
          hint="Whoever has this can run the game from any computer." />
        <CopyField mono label="Edit code" value={formatCode(game.editCode)}
          hint="Keep private. Edits questions and settings; also can host." />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link className="btn btn-primary btn-lg" href={`/edit/${game.editCode}`}>Build your questions</Link>
        <Link className="btn btn-lg" href={`/host/${game.hostCode}`}>Run the game</Link>
        <CopyButton value={all} label="Copy all codes" className="btn-lg" />
      </div>
    </section>
  );
}

function OpenCard() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        const lookup = cleanLookup(value);
        if (!lookup) { setError("Enter a game code or friendly name."); return; }
        setBusy(true);
        setError(null);
        try {
          const found = await resolveCode(lookup);
          if (!found) {
            setError("We couldn’t find that code or name. Check for typos — codes use letters and numbers only.");
            return;
          }
          rememberGame({ title: found.title, code: lookup, role: found.role });
          router.push(`/${ROLE_PATH[found.role]}/${encodeURIComponent(lookup)}`);
        } catch (err) {
          setError(err instanceof FeudError ? err.message : "Could not look that up.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="card-title">Open a game</h2>
      <p className="help">Enter a code or friendly name someone shared with you.</p>
      <label className="field mt-4">
        <span className="label">Game code or friendly name</span>
        <input
          className="input code-text"
          value={value}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="ABCD-EFGH-JKMN or siena-trivia"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "open-err" : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {error ? <p id="open-err" className="error-text" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-lg mt-4 w-full" disabled={busy}>
        {busy ? "Looking…" : "Open game"}
      </button>
    </form>
  );
}

function RecentList() {
  const [items, setItems] = useState<RecentGame[] | null>(null);
  useEffect(() => setItems(loadRecent()), []);
  if (!items || items.length === 0) return null;
  return (
    <section className="card mt-6" aria-labelledby="recent-h">
      <h2 id="recent-h" className="card-title">Recent games on this computer</h2>
      <ul className="mt-3 divide-y divide-[color:var(--border)]">
        {items.map((g) => (
          <li key={`${g.role}-${g.code}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-semibold">{g.title}</div>
              <div className="help">{ROLE_LABEL[g.role]}</div>
            </div>
            <div className="flex gap-2">
              <Link className="btn btn-sm" href={`/${ROLE_PATH[g.role]}/${encodeURIComponent(g.code)}`}>
                Open<span className="sr-only"> {g.title} as {ROLE_LABEL[g.role]}</span>
              </Link>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => { forgetGame(g.code, g.role); setItems(loadRecent()); }}
              >
                Forget<span className="sr-only"> {g.title}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Home() {
  return (
    <div>
      <h1 className="text-3xl font-extrabold tracking-tight">Run a Feud game from anywhere</h1>
      <p className="mt-2 max-w-2xl text-lg text-[color:var(--muted)]">
        Build a game, share a code, and control it from one computer while the
        board shows on another — or inside your slides.
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <CreateCard />
        <OpenCard />
      </div>
      <RecentList />
    </div>
  );
}
