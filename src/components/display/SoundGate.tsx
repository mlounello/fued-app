"use client";

import { useEffect } from "react";

import { unlockAudio } from "@/lib/feud/sounds";

/**
 * Sound is always on for the audience screen (the host's Sound toggle and ?mute=1 still silence it).
 * Browsers only allow audio after a user gesture, so this tries to unlock at load (works on kiosks and
 * signage players that permit autoplay) and otherwise unlocks silently on the first click/tap/key.
 * There is deliberately no visible button, so nothing covers the screen.
 */
export function SoundGate({ wanted }: { wanted: boolean }) {
  useEffect(() => {
    if (!wanted) return;
    void unlockAudio();
    const onGesture = () => { void unlockAudio(); };
    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [wanted]);

  return null;
}
