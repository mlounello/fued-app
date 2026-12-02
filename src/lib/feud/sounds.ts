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

/** Low, harsh buzzer (the wrong-answer sound). */
export function playStrike(): void {
  const c = getCtx();
  if (!c || c.state !== "running") return;
  const t = c.currentTime;
  const out = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  envelope(out, t, 0.55, 0.02, 1.0);
  filter.connect(out).connect(c.destination);
  for (const f of [98, 104, 147]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 0.92, t + 1.0);
    o.connect(filter);
    o.start(t);
    o.stop(t + 1.1);
  }
}

/** Bright two-note "ding" (a correct answer is revealed). */
export function playReveal(): void {
  const c = getCtx();
  if (!c || c.state !== "running") return;
  const t = c.currentTime;
  [[880, 0], [1318.5, 0.11]].forEach(([freq, delay]) => {
    const g = c.createGain();
    envelope(g, t + delay, 0.32, 0.01, 1.1);
    g.connect(c.destination);
    for (const [mult, level] of [[1, 1], [2, 0.25]] as const) {
      const o = c.createOscillator();
      const og = c.createGain();
      og.gain.value = level;
      o.type = "sine";
      o.frequency.value = freq * mult;
      o.connect(og).connect(g);
      o.start(t + delay);
      o.stop(t + delay + 1.2);
    }
  });
}
