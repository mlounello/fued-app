"use client";

import { useEffect, useState } from "react";

const SHOW_MS = 1500;

/** Size of each X so 1, 2, or 3 always fit the screen: one big, two medium, three across. */
function xSize(count: number) {
  if (count <= 1) return "min(46vw, 78vh)";
  if (count === 2) return "min(36vw, 62vh)";
  return "min(29vw, 50vh)";
}

function BigX({ size }: { size: string }) {
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size }} aria-hidden="true" className="strike-x">
      {/* white outline, then red body, like the TV strike */}
      <g strokeLinecap="round" fill="none">
        <path d="M14 14 L86 86 M86 14 L14 86" stroke="#ffffff" strokeWidth="24" />
        <path d="M14 14 L86 86 M86 14 L14 86" stroke="#d11a1a" strokeWidth="16" />
        <path d="M14 14 L86 86 M86 14 L14 86" stroke="#ff4d4d" strokeWidth="5" opacity="0.55" />
      </g>
    </svg>
  );
}

/** Flashes 1, 2, or 3 big X's whenever the strike count goes up. */
export function StrikeOverlay({ count }: { count: number }) {
  const [prev, setPrev] = useState(count);
  const [flash, setFlash] = useState<{ count: number; n: number } | null>(null);

  // Derive during render (React's pattern for "react to a prop change") — no initial flash on load.
  if (count !== prev) {
    setPrev(count);
    if (count > prev) setFlash((f) => ({ count, n: (f?.n ?? 0) + 1 }));
  }

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [flash]);

  if (!flash) return null;
  return (
    <div
      key={flash.n}
      className="strike-overlay pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/55"
      style={{ gap: "min(2vw, 3vh)" }}
    >
      <span className="sr-only" role="status">Strike {flash.count}</span>
      {Array.from({ length: flash.count }, (_, i) => (
        <BigX key={i} size={xSize(flash.count)} />
      ))}
    </div>
  );
}
