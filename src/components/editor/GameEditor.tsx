"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { ConfirmDialog, CopyButton, CopyField, PageState, Toast } from "@/components/ui";
import {
  deleteGame, FeudError, rotateHostCode, saveGame, setAlias,
} from "@/lib/feud/api";
import { formatCode, looksLikeCode, validateAlias } from "@/lib/feud/codes";
import { MAX_IMAGE_BYTES } from "@/lib/feud/config";
import { contrastRatio, MIN_READABLE } from "@/lib/feud/contrast";
import { forgetGame, rememberGame } from "@/lib/feud/recent";
import { useLivePayload } from "@/lib/feud/use-live-payload";
import type { DisplayPayload } from "@/types/display";

import {
  hasProblems, isHex, move, newKey, toDraft, toSaveInput, validateDraft,
  type Draft, type DraftBoard,
} from "./draft";

function Card({ id, title, help, children }: { id: string; title: string; help?: string; children: React.ReactNode }) {
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id} className="card-title">{title}</h2>
      {help ? <p className="help">{help}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      <span className="flex gap-2">
        <input type="color" aria-label={`${label} color picker`} value={isHex(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)} className="h-12 w-14 cursor-pointer rounded border-2 border-[color:var(--border)]" />
        <input className="input code-text" value={value} maxLength={7} aria-invalid={!isHex(value) || undefined}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}

function ImageField({
  label, kind, editCode, current, onChanged, onError,
}: {
  label: string; kind: "logo" | "pregame" | "postgame"; editCode: string;
  current: string | null; onChanged: () => void; onError: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const send = async (form: FormData) => {
    setBusy(true);
    try {
      form.set("editCode", editCode);
      form.set("kind", kind);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Upload failed.");
      }
      onChanged();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="rounded-xl border-2 border-[color:var(--border)] p-3">
      <div className="font-semibold">{label}</div>
      <div className="mt-2 flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-[color:var(--surface-2)]">
        {current
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={current} alt={`${label} preview`} className="h-full w-full object-contain" />
          : <span className="help">No image</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="btn btn-sm cursor-pointer">
          {busy ? "Uploading…" : current ? "Replace" : "Upload"}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > MAX_IMAGE_BYTES) { onError("That image is too large (4 MB maximum)."); e.target.value = ""; return; }
              const form = new FormData();
              form.set("file", f);
              void send(form);
            }} />
        </label>
        {current ? (
          <button type="button" className="btn btn-sm" disabled={busy}
            onClick={() => { const f = new FormData(); f.set("remove", "1"); void send(f); }}>
            Remove<span className="sr-only"> {label}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function GameEditor({ code }: { code: string }) {
  const router = useRouter();
  const { payload, status, error, refresh } = useLivePayload(code, "edit");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [aliasValue, setAliasValue] = useState("");
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [newHost, setNewHost] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "rotate" | "delete">(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);

  // Initialise the draft once from the server; later server refreshes only update images/alias.
  useEffect(() => {
    if (payload && loadedFor.current !== code) {
      loadedFor.current = code;
      const d = toDraft(payload);
      setDraft(d);
      setSaved(JSON.stringify(toSaveInput(d)));
      setAliasValue(payload.alias ?? "");
      rememberGame({ title: payload.game.title, code, role: "edit" });
    }
  }, [payload, code]);

  const dirty = draft ? JSON.stringify(toSaveInput(draft)) !== saved : false;
  const problems = useMemo(() => (draft ? validateDraft(draft) : null), [draft]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (status === "missing") {
    return (
      <PageState kind="error" title="That edit code isn’t valid" body="Check the code, or ask the game’s creator.">
        <Link className="btn btn-primary" href="/">Back to start</Link>
      </PageState>
    );
  }
  if (!payload || !draft || !problems) {
    return status === "error"
      ? <PageState kind="error" title="Can’t reach the game" body={error ?? undefined}>
          <button className="btn btn-primary" onClick={() => void refresh()}>Try again</button>
        </PageState>
      : <PageState kind="loading" title="Loading editor…" />;
  }

  const origin = window.location.origin;
  const shareName = payload.alias ?? payload.displayCode ?? "";
  const set = <K extends keyof Draft["settings"]>(k: K, v: Draft["settings"][K]) =>
    setDraft({ ...draft, settings: { ...draft.settings, [k]: v } });
  const setBoards = (boards: DraftBoard[]) => setDraft({ ...draft, boards });
  const patchBoard = (i: number, patch: Partial<DraftBoard>) =>
    setBoards(draft.boards.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  const onSave = async () => {
    if (hasProblems(problems)) { setToast("Fix the highlighted problems first."); return; }
    setSaving(true);
    try {
      const next: DisplayPayload = await saveGame(code, toSaveInput(draft));
      const d = toDraft(next);
      setDraft(d);
      setSaved(JSON.stringify(toSaveInput(d)));
      setNotice("Saved. Screens update right away.");
      void refresh();
    } catch (e) {
      setToast(e instanceof FeudError ? e.message : "Could not save. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  };

  const allProblems = [...problems.settings, ...Object.values(problems.boards).flat()];

  return (
    <div className="space-y-6 pb-28">
      <Toast message={toast} onDismiss={() => setToast(null)} />
      <ConfirmDialog
        open={confirm === "rotate"}
        title="Make a new host code?"
        body="The current host code stops working immediately. Anyone running the game will need the new one."
        confirmLabel="Make new host code" danger={false}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          try {
            const h = await rotateHostCode(code);
            setNewHost(h);
            rememberGame({ title: payload.game.title, code: h, role: "host" });
          } catch (e) { setToast(e instanceof FeudError ? e.message : "Could not make a new code."); }
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title="Delete this game?"
        body="The game and its codes stop working for everyone. This can’t be undone from the app."
        confirmLabel="Delete game"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          try {
            await deleteGame(code);
            forgetGame(code, "edit");
            router.push("/");
          } catch (e) { setToast(e instanceof FeudError ? e.message : "Could not delete the game."); }
        }}
      />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Edit game</h1>
          <p className="help">Your edit code opens this page. Keep it private.</p>
        </div>
        <Link className="btn btn-primary" href={`/host/${encodeURIComponent(code)}`}>Run this game →</Link>
      </header>

      {allProblems.length > 0 ? (
        <div className="card border-[color:var(--danger)]" role="alert">
          <strong>Fix before saving:</strong>
          <ul className="ml-5 list-disc">{allProblems.slice(0, 8).map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      ) : null}

      <Card id="share-h" title="Share" help="Anyone with these can use the game — pick what to hand out.">
        <div className="grid gap-4 md:grid-cols-2">
          <CopyField label="Audience screen link" value={`${origin}/play/${shareName}`} />
          <CopyField label="Link for slides (16:9)" value={`${origin}/embed/${shareName}`} />
          <CopyField mono label="Screen code" value={formatCode(payload.displayCode ?? "")} />
          {looksLikeCode(code) ? (
            <CopyField mono label="Your edit code" value={formatCode(code)} hint="Keep private. Needed to delete the game or replace the host code." />
          ) : null}
        </div>
        <form className="mt-5" onSubmit={async (e) => {
          e.preventDefault();
          const err = validateAlias(aliasValue);
          setAliasError(err);
          if (err) return;
          try {
            const saved = await setAlias(code, aliasValue);
            // When this page was opened by the friendly name, move to the new address.
            if (!looksLikeCode(code)) router.replace(`/edit/${encodeURIComponent(saved ?? payload.displayCode ?? code)}`);
            setNotice(aliasValue.trim() ? "Friendly name saved." : "Friendly name removed.");
            void refresh();
          } catch (ex) { setAliasError(ex instanceof FeudError ? ex.message : "Could not save the name."); }
        }}>
          <label className="field">
            <span className="label">Friendly name for the screen (optional)</span>
            <span className="flex gap-2">
              <input className="input" value={aliasValue} placeholder="siena-trivia" autoCapitalize="none" spellCheck={false}
                aria-invalid={aliasError ? true : undefined} aria-describedby="alias-help"
                onChange={(e) => setAliasValue(e.target.value)} />
              <button className="btn">Save name</button>
            </span>
          </label>
          <p id="alias-help" className="help">
            People can type this instead of the code. It also works for the host and editor pages (/host/name, /edit/name), so only share it with people you trust to run the game.
          </p>
          {aliasError ? <p className="error-text" role="alert">{aliasError}</p> : null}
        </form>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => setConfirm("rotate")}>Lost the host code? Make a new one</button>
          {newHost ? (
            <span className="flex items-center gap-2 rounded-lg bg-[color:var(--accent)] p-2 font-semibold">
              New host code: <span className="code-text">{formatCode(newHost)}</span>
              <CopyButton value={formatCode(newHost)} />
            </span>
          ) : null}
        </div>
      </Card>

      <Card id="settings-h" title="Game settings">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="field md:col-span-3"><span className="label">Game name</span>
            <input className="input" value={draft.settings.title} maxLength={120} onChange={(e) => set("title", e.target.value)} /></label>
          <label className="field"><span className="label">Team 1 name</span>
            <input className="input" value={draft.settings.team1Name} maxLength={60} onChange={(e) => set("team1Name", e.target.value)} /></label>
          <label className="field"><span className="label">Team 2 name</span>
            <input className="input" value={draft.settings.team2Name} maxLength={60} onChange={(e) => set("team2Name", e.target.value)} /></label>
          <fieldset className="flex flex-col justify-end gap-2">
            <legend className="sr-only">Display toggles</legend>
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={draft.settings.showScores}
              onChange={(e) => set("showScores", e.target.checked)} /> Show scores</label>
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={draft.settings.showTeamNames}
              onChange={(e) => set("showTeamNames", e.target.checked)} /> Show team names</label>
          </fieldset>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ColorField label="Main color" value={draft.settings.primary} onChange={(v) => set("primary", v)} />
          <ColorField label="Border color" value={draft.settings.secondary} onChange={(v) => set("secondary", v)} />
          <ColorField label="Text color" value={draft.settings.accent} onChange={(v) => set("accent", v)} />
          <ColorField label="Background" value={draft.settings.background} onChange={(v) => set("background", v)} />
        </div>
        {(() => {
          const r = contrastRatio(draft.settings.accent, draft.settings.background);
          return r !== null && r < MIN_READABLE ? (
            <p className="error-text" role="status">
              Hard to read: the text color on the background (questions and titles) has contrast {r.toFixed(1)}:1.
              Aim for {MIN_READABLE}:1 or more — try a lighter text color or a darker background.
            </p>
          ) : null;
        })()}
        <p className="help mt-2">Answer text on the main color switches to dark or white automatically so it stays readable.</p>
        <div className="mt-5 rounded-xl p-4 text-center text-xl font-black"
          style={{ background: draft.settings.background, color: draft.settings.accent }}>
          <span className="inline-block rounded-lg border-4 px-4 py-2"
            style={{ background: draft.settings.primary, borderColor: draft.settings.secondary }}>
            Preview: answer text
          </span>
        </div>
      </Card>

      <Card id="images-h" title="Images" help="PNG, JPEG, WebP or GIF, up to 4 MB. Images save immediately. 16:9 works best for title and closing images.">
        <div className="grid gap-4 md:grid-cols-3">
          <ImageField label="Logo" kind="logo" editCode={code} current={payload.assets.logo?.url ?? null}
            onChanged={() => void refresh()} onError={setToast} />
          <ImageField label="Title screen image" kind="pregame" editCode={code} current={payload.assets.pregameImage?.url ?? null}
            onChanged={() => void refresh()} onError={setToast} />
          <ImageField label="Closing screen image" kind="postgame" editCode={code} current={payload.assets.postgameImage?.url ?? null}
            onChanged={() => void refresh()} onError={setToast} />
        </div>
      </Card>

      <Card id="questions-h" title="Questions and answers" help="Answers appear on the board in this order. Points are what the host awards when an answer is revealed.">
        {draft.boards.length === 0 ? <p className="help">No questions yet.</p> : null}
        <ol className="space-y-5">
          {draft.boards.map((b, i) => (
            <li key={b.key} className="rounded-xl border-2 border-[color:var(--border)] p-4">
              <div className="flex flex-wrap items-end gap-2">
                <label className="field min-w-[16rem] flex-1">
                  <span className="label">Question {i + 1}</span>
                  <input className="input" value={b.question} maxLength={300} aria-label={`Question ${i + 1}`} placeholder="Name something people take on a picnic"
                    aria-invalid={problems.boards[b.key]?.some((m) => m.includes("Question " + (i + 1) + ": Question")) || undefined}
                    onChange={(e) => patchBoard(i, { question: e.target.value })} />
                </label>
                <button type="button" className="btn btn-sm" disabled={i === 0} aria-label={`Move question ${i + 1} up`}
                  onClick={() => setBoards(move(draft.boards, i, i - 1))}>↑</button>
                <button type="button" className="btn btn-sm" disabled={i === draft.boards.length - 1} aria-label={`Move question ${i + 1} down`}
                  onClick={() => setBoards(move(draft.boards, i, i + 1))}>↓</button>
                <button type="button" className="btn btn-sm btn-danger" aria-label={`Delete question ${i + 1}`}
                  onClick={() => setBoards(draft.boards.filter((_, j) => j !== i))}>Delete</button>
              </div>
              <ul className="mt-3 space-y-2">
                {b.answers.map((a, j) => (
                  <li key={a.key} className="flex flex-wrap items-end gap-2">
                    <span className="w-6 pb-3 text-right font-bold">{j + 1}.</span>
                    <label className="field min-w-[12rem] flex-1">
                      <span className="sr-only">Answer {j + 1} text</span>
                      <input className="input" value={a.text} maxLength={120} placeholder="Answer" aria-label={`Answer ${j + 1} text`}
                        onChange={(e) => patchBoard(i, { answers: b.answers.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} />
                    </label>
                    <label className="field w-28">
                      <span className="sr-only">Answer {j + 1} points</span>
                      <input className="input" inputMode="numeric" value={a.points} aria-label={`Points for answer ${j + 1}`}
                        onChange={(e) => patchBoard(i, { answers: b.answers.map((x, k) => (k === j ? { ...x, points: e.target.value } : x)) })} />
                    </label>
                    <button type="button" className="btn btn-sm" disabled={j === 0} aria-label={`Move answer ${j + 1} up`}
                      onClick={() => patchBoard(i, { answers: move(b.answers, j, j - 1) })}>↑</button>
                    <button type="button" className="btn btn-sm" disabled={j === b.answers.length - 1} aria-label={`Move answer ${j + 1} down`}
                      onClick={() => patchBoard(i, { answers: move(b.answers, j, j + 1) })}>↓</button>
                    <button type="button" className="btn btn-sm" aria-label={`Remove answer ${j + 1}`}
                      onClick={() => patchBoard(i, { answers: b.answers.filter((_, k) => k !== j) })}>✕</button>
                  </li>
                ))}
              </ul>
              {problems.boards[b.key] ? (
                <ul className="error-text ml-5 list-disc">{problems.boards[b.key].map((m) => <li key={m}>{m}</li>)}</ul>
              ) : null}
              <button type="button" className="btn btn-sm mt-3" disabled={b.answers.length >= 20}
                onClick={() => patchBoard(i, { answers: [...b.answers, { key: newKey(), text: "", points: "10" }] })}>
                + Add answer
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn mt-4" disabled={draft.boards.length >= 100}
          onClick={() => setBoards([...draft.boards, { key: newKey(), question: "", answers: [{ key: newKey(), text: "", points: "10" }] }])}>
          + Add question
        </button>
      </Card>

      <Card id="danger-h" title="Delete game">
        <button type="button" className="btn btn-danger" onClick={() => setConfirm("delete")}>Delete this game…</button>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[color:var(--border)] bg-[color:var(--surface)] px-5 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p role="status" className="font-semibold">
            {dirty ? "You have unsaved changes." : notice ?? "All changes saved."}
          </p>
          <button type="button" className="btn btn-primary btn-lg" disabled={!dirty || saving} onClick={() => void onSave()}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
