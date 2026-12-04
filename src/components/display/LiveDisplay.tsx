"use client";

import { useEffect } from "react";

import { useLivePayload } from "@/lib/feud/use-live-payload";

import { DisplayShell } from "./DisplayShell";
import { SoundGate } from "./SoundGate";
import { StrikeOverlay } from "./StrikeOverlay";
import { useDisplaySounds } from "./useDisplaySounds";

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-[#111827] px-6 text-center text-white" role="status">
      <div>
        <h1 className="text-[clamp(1.5rem,4vw,3rem)] font-black">{title}</h1>
        <p className="mt-3 text-[clamp(1rem,2vw,1.5rem)] text-slate-300">{body}</p>
      </div>
    </div>
  );
}

/** The audience screen. `code` may be a display code or a friendly name. */
export function LiveDisplay({ code, muted = false }: { code: string; muted?: boolean }) {
  const { payload, status, error } = useLivePayload(code, "display");
  useDisplaySounds(payload, !muted, "screen");

  // Marks the page as an audience screen so full-motion transitions are kept (see globals.css).
  useEffect(() => {
    document.documentElement.classList.add("display-screen");
    return () => document.documentElement.classList.remove("display-screen");
  }, []);

  if (status === "missing") {
    return <Message title="Game not found" body="Check the code or name, or ask the host for a new link." />;
  }
  if (!payload) {
    return status === "error"
      ? <Message title="Can't connect" body={error ?? "Retrying…"} />
      : <Message title="Loading game…" body="One moment." />;
  }

  const board = payload.boards.find((b) => b.id === payload.state.currentBoardId);
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {payload.state.currentScreen === "board" && board ? `Question: ${board.questionText}` : payload.game.title}
      </p>
      <DisplayShell payload={payload} />
      <StrikeOverlay count={payload.state.strikesCount} />
      <SoundGate wanted={!muted && payload.state.soundEnabled && payload.state.soundOutput !== "host"} />
    </>
  );
}
