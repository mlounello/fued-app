"use client";

import { useEffect, useRef } from "react";

import { playReveal, playStrike } from "@/lib/feud/sounds";
import type { DisplayPayload } from "@/types/display";

/** Plays the strike buzzer and the reveal ding when the host's actions change the game. */
export function useDisplaySounds(payload: DisplayPayload | null, enabled: boolean, where: "host" | "screen") {
  const last = useRef<{ strikes: number; revealed: number } | null>(null);

  const strikes = payload?.state.strikesCount ?? 0;
  const revealed = payload
    ? payload.boards.reduce((n, b) => n + b.answers.filter((a) => a.isRevealed).length, 0)
    : 0;
  const loaded = payload !== null;
  const output = payload?.state.soundOutput ?? "screen";
  const soundOn = enabled && (payload?.state.soundEnabled ?? false) && (output === "both" || output === where);

  useEffect(() => {
    if (!loaded) return;
    const prev = last.current;
    last.current = { strikes, revealed };
    if (!prev || !soundOn) return; // first load never makes noise
    if (strikes > prev.strikes) playStrike();
    else if (revealed > prev.revealed) playReveal();
  }, [loaded, strikes, revealed, soundOn]);
}
