/* eslint-disable react-hooks/set-state-in-effect -- animation sequencing (phase changes are the point); candidate for a CSS/animation refactor */
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { DisplayAnswer } from "@/types/display";

/**
 * Sizes the answer text (and its points) to the biggest font that fits the tile, wrapping onto
 * more lines when needed and shrinking as the text gets longer. Works on the DOM directly (no
 * re-render per step) and re-runs whenever the tile is resized or the text changes.
 */
function useFitText(manualSize: number | null, deps: unknown[]) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const points = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const boxEl = box.current;
    const textEl = text.current;
    const pointsEl = points.current;
    if (!boxEl || !textEl || !pointsEl) return;

    // Manual mode: every tile uses the same size (tenths of a percent of the screen height).
    if (manualSize !== null) {
      const vh = manualSize / 10;
      textEl.style.fontSize = `${vh}vh`;
      pointsEl.style.fontSize = `${vh * 0.9}vh`;
      return;
    }

    const apply = (px: number) => {
      textEl.style.fontSize = `${px}px`;
      pointsEl.style.fontSize = `${px * 0.9}px`;
    };
    const fits = () =>
      textEl.offsetHeight <= boxEl.clientHeight + 0.5 &&
      textEl.scrollWidth <= (textEl.parentElement?.clientWidth ?? 0) + 0.5;

    const fit = () => {
      if (boxEl.clientHeight < 8 || boxEl.clientWidth < 8) return;
      let lo = 10;
      let hi = Math.max(lo, boxEl.clientHeight * 0.8);
      apply(lo);
      for (let i = 0; i < 12 && hi - lo > 0.5; i++) {
        const mid = (lo + hi) / 2;
        apply(mid);
        if (fits()) lo = mid;
        else hi = mid;
      }
      apply(lo);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(boxEl);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are supplied by the caller
  }, [manualSize, ...deps]);

  return { box, text, points };
}

export function AnswerTile({ answer, fontSize = null }: { answer: DisplayAnswer; fontSize?: number | null }) {
  const [revealed, setRevealed] = useState(answer.isRevealed);
  const { box: fitBox, text: fitText, points: fitPoints } = useFitText(fontSize, [answer.answerText, answer.pointValue, answer.isRevealed]);

  useEffect(() => {
    if (answer.isRevealed) {
      const frame = requestAnimationFrame(() => {
        setRevealed(true);
      });

      return () => cancelAnimationFrame(frame);
    }

    setRevealed(false);
  }, [answer.isRevealed]);

  return (
    <div
      className="relative flex min-h-0 h-full items-center justify-center rounded-[1.2rem] border-[4px] px-[clamp(0.9rem,1.4vw,1.4rem)] py-[clamp(0.5rem,1vh,0.9rem)]"
      style={
        {
          backgroundColor: "var(--display-primary)",
          borderColor: "var(--display-secondary)",
          color: "var(--display-tile-text)",
        } as CSSProperties
      }
    >
      <div
        className="absolute inset-[6px] rounded-[0.8rem] border-[3px]"
        style={
          {
            borderColor: "var(--display-secondary)",
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--display-primary) 76%, white 24%) 0%, var(--display-primary) 58%, color-mix(in srgb, var(--display-primary) 84%, black 16%) 100%)",
            transformOrigin: "top center",
            transform: revealed ? "rotateX(-92deg)" : "rotateX(0deg)",
            transition: "transform 300ms cubic-bezier(0.2, 0.95, 0.25, 1)",
            backfaceVisibility: "hidden",
            boxShadow: revealed
              ? "0 12px 18px rgba(0,0,0,0.22)"
              : "inset 0 2px 0 rgba(255,255,255,0.18)",
          } as CSSProperties
        }
      >
        {!revealed ? (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-[clamp(1.8rem,min(3.8vw,4.1vh),3.8rem)] font-black leading-none" style={{ color: "var(--display-secondary)" }}>
              {answer.displayPosition}
            </span>
          </div>
        ) : null}
      </div>
      <div
        ref={fitBox}
        className="relative flex h-full w-full items-center gap-[0.6em] overflow-hidden"
        style={{
          opacity: revealed ? 1 : 0.14,
          transform: revealed ? "scale(1)" : "scale(0.96)",
          transition: "opacity 180ms ease 110ms, transform 220ms ease 110ms",
        }}
      >
        <div className="flex h-full min-w-0 flex-1 items-center justify-center">
          <span ref={fitText} className="block text-center text-[1.4rem] font-black leading-[0.95] tracking-tight">
            {answer.answerText ?? ""}
          </span>
        </div>
        <span
          ref={fitPoints}
          className="shrink-0 text-right text-[1.2rem] font-black leading-none"
          style={{ color: "var(--display-secondary)" } as CSSProperties}
        >
          {answer.isRevealed ? answer.pointValue : ""}
        </span>
      </div>
    </div>
  );
}
