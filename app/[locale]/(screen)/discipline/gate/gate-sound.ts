let audio: AudioContext | null = null;

/** Called from the tap that opens the camera: browsers stay silent before. */
export function unlockSound() {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  audio.resume().catch(() => {});
}

export type Tone = "ok" | "again" | "refused";

const NOTES: Record<Tone, { pitch: number; at: number; length: number }[]> = {
  ok: [
    { pitch: 1047, at: 0, length: 0.12 },
    { pitch: 1568, at: 0.1, length: 0.2 },
  ],
  again: [{ pitch: 784, at: 0, length: 0.25 }],
  refused: [
    { pitch: 220, at: 0, length: 0.2 },
    { pitch: 196, at: 0.25, length: 0.35 },
  ],
};

/** The person at the gate knows the answer without looking at the screen. */
export function playTone(tone: Tone, muted: boolean) {
  navigator.vibrate?.(tone === "ok" ? 80 : [120, 80, 120]);
  if (muted || !audio) return;
  const start = audio.currentTime + 0.01;
  for (const { pitch, at, length } of NOTES[tone]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.type = tone === "refused" ? "square" : "sine";
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(tone === "refused" ? 0.25 : 0.7, start + at);
    volume.gain.exponentialRampToValueAtTime(0.001, start + at + length);
    note.connect(volume).connect(audio.destination);
    note.start(start + at);
    note.stop(start + at + length);
  }
}
