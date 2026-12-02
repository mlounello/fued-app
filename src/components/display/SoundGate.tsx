"use client";

import { useEffect, useState } from "react";

import { audioReady, unlockAudio } from "@/lib/feud/sounds";

/** Browsers block audio until someone clicks. One click anywhere (or this button) turns sound on. */
export function SoundGate({ wanted }: { wanted: boolean }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onGesture = () => {
      void unlockAudio().then((ok) => { if (ok) setReady(true); });
    };
    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, []);

  if (!wanted || ready || audioReady()) return null;
  return (
    <button
      type="button"
      className="fixed bottom-3 right-3 z-50 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white"
      onClick={() => void unlockAudio().then((ok) => setReady(ok))}
    >
      🔊 Click to enable sound
    </button>
  );
}
