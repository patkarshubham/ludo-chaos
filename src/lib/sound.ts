let audioCtx: AudioContext | null = null;
let muted = false;

export function isSoundMuted(): boolean {
  return muted;
}

export function setSoundMuted(value: boolean): void {
  muted = value;
}

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  dur = 0.12,
  type: OscillatorType = "sine",
  vol = 0.14
): void {
  if (muted) return;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Ignore autoplay restrictions
  }
}

export const SFX = {
  roll: () => {
    [220, 290, 340, 410].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.06, "triangle", 0.11), i * 65)
    );
  },
  open: () => {
    playTone(523, 0.1, "sine");
    setTimeout(() => playTone(784, 0.18, "sine"), 80);
  },
  hop: (stepIdx = 0) => {
    const baseFreq = 420 + Math.min(stepIdx, 6) * 42;
    playTone(baseFreq, 0.055, "triangle", 0.09);
  },
  capture: () => {
    playTone(200, 0.15, "sawtooth", 0.15);
    setTimeout(() => playTone(120, 0.22, "sawtooth", 0.13), 90);
  },
  home: () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.18, "sine", 0.14), i * 80)
    );
  },
  doubleSix: () => {
    [587, 740, 880, 1175].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.2, "square", 0.08), i * 70)
    );
  },
  win: () => {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      setTimeout(() => playTone(f, 0.22, "triangle", 0.15), i * 110)
    );
  },
};
