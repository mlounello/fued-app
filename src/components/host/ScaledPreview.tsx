"use client";

import { useEffect, useRef, useState } from "react";

/** Renders the audience screen at a true 1280×720 and scales it to fit, so small previews look like the real thing. */
export function ScaledPreview({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / 1280);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-xl border-2 border-[color:var(--border)] bg-black">
      <iframe
        title={title}
        src={src}
        width={1280}
        height={720}
        tabIndex={-1}
        className="absolute left-0 top-0 origin-top-left border-0"
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}
