// Sound effects are synthesized with the Web Audio API: no audio files, no licensing, no downloads.
// Browsers only allow audio after a user gesture, so the audience screen offers a one-time unlock.

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

/** Call from a click/tap handler. Returns true when audio is ready to play. */
export async function unlockAudio(): Promise<boolean> {
  const c = getCtx();
  if (!c) return false;
  try {
    if (c.state !== "running") await c.resume();
  } catch {
    return false;
  }
  if (c.state === "running") void loadCustom(c);
  return c.state === "running";
}

export function audioReady(): boolean {
  return ctx?.state === "running";
}

function envelope(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// Optional custom sounds: drop files at public/sounds/strike.mp3 and public/sounds/reveal.mp3
// and they are used instead of the built-in synthesized versions.
const custom: Record<"strike" | "reveal", AudioBuffer | null> = { strike: null, reveal: null };
let customLoading: Promise<void> | null = null;

function loadCustom(c: AudioContext): Promise<void> {
  customLoading ??= Promise.all(
    (["strike", "reveal"] as const).map(async (name) => {
      for (const ext of ["mp3", "wav", "ogg", "m4a"]) {
        try {
          const res = await fetch(`/sounds/${name}.${ext}`);
          if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("audio")) continue;
          custom[name] = await c.decodeAudioData(await res.arrayBuffer());
          return;
        } catch {
          /* fall through to the next extension, then to the synthesized sound */
        }
      }
    }),
  ).then(() => undefined);
  return customLoading;
}

function playCustom(c: AudioContext, name: "strike" | "reveal"): boolean {
  const buf = custom[name];
  if (!buf) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  src.start();
  return true;
}

/** Game-show style wrong-answer buzzer: a short, low, harsh "BZZZ-ZT". */
export function playStrike(): void {
  const c = getCtx();
  if (!c || c.state !== "running") return;
  void loadCustom(c);
  if (playCustom(c, "strike")) return;
  const t = c.currentTime;
  const out = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
  out.gain.setValueAtTime(0.6, t + 0.78);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  filter.connect(out).connect(c.destination);
  // square waves a few Hz apart beat against each other, giving the buzzy "wobble"
  for (const f of [110, 113.5, 220, 226]) {
    const o = c.createOscillator();
    o.type = "square";
    o.frequency.value = f;
    const og = c.createGain();
    og.gain.value = f > 200 ? 0.35 : 1;
    o.connect(og).connect(filter);
    o.start(t);
    o.stop(t + 0.95);
  }
}

/** Bright bell "ding" for a revealed answer, with the classic rising double hit. */
export function playReveal(): void {
  const c = getCtx();
  if (!c || c.state !== "running") return;
  void loadCustom(c);
  if (playCustom(c, "reveal")) return;
  const t = c.currentTime;
  [[1046.5, 0], [1568, 0.12]].forEach(([freq, delay]) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t + delay);
    g.gain.exponentialRampToValueAtTime(0.35, t + delay + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.4);
    g.connect(c.destination);
    // bell partials are not whole-number multiples: that is what makes it sound like metal
    for (const [mult, level, len] of [[1, 1, 1.4], [2.76, 0.45, 0.8], [5.4, 0.2, 0.4]] as const) {
      const o = c.createOscillator();
      const og = c.createGain();
      og.gain.setValueAtTime(level, t + delay);
      og.gain.exponentialRampToValueAtTime(0.0001, t + delay + len);
      o.type = "sine";
      o.frequency.value = freq * mult;
      o.connect(og).connect(g);
      o.start(t + delay);
      o.stop(t + delay + len + 0.05);
    }
  });
}
