const CHIP_TONES = [
  "chip-lavender",
  "chip-mint",
  "chip-aqua",
  "chip-periwinkle",
];

/** Cycles the pastel icon-tile colours by position in a list. */
export function chipTone(index: number): string {
  return CHIP_TONES[index % CHIP_TONES.length];
}
