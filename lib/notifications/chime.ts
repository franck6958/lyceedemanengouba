const MUTED_KEY = "notifications:muted";
const RUNG_KEY = "notifications:rung";

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  context ??= new AudioContext();
  return context;
}

/** Browsers keep a page silent until it is first touched or typed in. Returns
 *  the cleanup. */
export function unlockChimeOnGesture(): () => void {
  const unlock = () => {
    const audio = getContext();
    if (audio && audio.state !== "running") audio.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
}

// Storage is refused in some private windows: the sound then stays on.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function isMuted(): boolean {
  return read(MUTED_KEY) === "1";
}

export function setMuted(muted: boolean) {
  write(MUTED_KEY, muted ? "1" : "0");
}

/** A soft two-note bell, drawn by the browser: no file to download. */
export function playChime() {
  const audio = getContext();
  if (!audio) return;
  if (audio.state !== "running") audio.resume().catch(() => {});

  const volume = audio.createGain();
  volume.gain.value = 0.35;
  volume.connect(audio.destination);
  const start = audio.currentTime + 0.02;
  const notes = [
    { frequency: 880, at: 0 },
    { frequency: 1318.5, at: 0.14 },
  ];
  for (const { frequency, at } of notes) {
    // The overtone gives the metallic ring of a bell.
    for (const [ratio, level, length] of [
      [1, 0.7, 0.9],
      [2.76, 0.15, 0.35],
    ]) {
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(0.0001, start + at);
      envelope.gain.exponentialRampToValueAtTime(level, start + at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + at + length);
      tone.connect(envelope).connect(volume);
      tone.start(start + at);
      tone.stop(start + at + length);
    }
  }
}

/** Rings once per arrival, even with the app open in several tabs. */
export function ringFor(key: string) {
  if (isMuted() || read(RUNG_KEY) === key) return;
  write(RUNG_KEY, key);
  playChime();
}
