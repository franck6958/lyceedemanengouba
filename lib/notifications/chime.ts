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
  const unlockIfUsed = () => {
    if (context && document.visibilityState === "visible") unlock();
  };
  // Phones only count the end of a touch, and pause the sound of an app left
  // for another one: hence the listeners stay.
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("touchend", unlock);
  window.addEventListener("keydown", unlock);
  document.addEventListener("visibilitychange", unlockIfUsed);
  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("touchend", unlock);
    window.removeEventListener("keydown", unlock);
    document.removeEventListener("visibilitychange", unlockIfUsed);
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

/** Draws two bell strokes, each of three rising notes, near full volume. The
 *  notes sit where small phone speakers are loudest. */
export function drawChime(audio: BaseAudioContext, start: number) {
  // Evens out the overlapping notes, so they can be loud without crackling.
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  const volume = audio.createGain();
  volume.gain.value = 1.3;
  limiter.connect(volume).connect(audio.destination);

  for (const stroke of [0, 0.62]) {
    for (const [i, frequency] of [1046.5, 1318.5, 1568].entries()) {
      const at = start + stroke + i * 0.11;
      // The overtones give the bright ring of a bell.
      for (const [ratio, level, length] of [
        [1, 0.8, 0.9],
        [2, 0.4, 0.55],
        [2.76, 0.2, 0.3],
      ]) {
        const tone = audio.createOscillator();
        const envelope = audio.createGain();
        tone.frequency.value = frequency * ratio;
        envelope.gain.setValueAtTime(0.0001, at);
        envelope.gain.exponentialRampToValueAtTime(level, at + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
        tone.connect(envelope).connect(limiter);
        tone.start(at);
        tone.stop(at + length);
      }
    }
  }
}

const CHIME_MS = 2_000;
let release: ReturnType<typeof setTimeout> | undefined;

/** Played by the browser itself: no file to download. */
export function playChime() {
  // Android phones also vibrate; iPhones do not offer it to web pages.
  navigator.vibrate?.([200, 100, 200]);
  const audio = getContext();
  if (!audio) return;
  // On iPhone, web sounds follow the silent switch unless the page says it is
  // playing something. Given back afterwards, for the user's music.
  const { audioSession } = navigator as Navigator & {
    audioSession?: { type: string };
  };
  if (audioSession) {
    audioSession.type = "playback";
    clearTimeout(release);
    release = setTimeout(() => {
      audioSession.type = "auto";
    }, CHIME_MS);
  }
  if (audio.state !== "running") audio.resume().catch(() => {});
  drawChime(audio, audio.currentTime + 0.03);
}

/** Rings once per arrival, even with the app open in several tabs. */
export function ringFor(key: string) {
  if (isMuted() || read(RUNG_KEY) === key) return;
  write(RUNG_KEY, key);
  playChime();
}
