/** Finds the class a pupil goes to after the one they are in. */

type ClassRef = { id: string; name: string; level: string };

/** Levels of each section, from the first year to the last. */
const LADDERS: RegExp[][] = [
  [
    /^6\s*(e|eme|ieme)?\b|^sixieme/,
    /^5\s*(e|eme|ieme)?\b|^cinquieme/,
    /^4\s*(e|eme|ieme)?\b|^quatrieme/,
    /^3\s*(e|eme|ieme)?\b|^troisieme/,
    /^2\s*(e|nde|nd)\b|^seconde/,
    /^1\s*(ere|re)\b|^premiere/,
    /^t(le|erm\w*)?\b/,
  ],
  [
    /^form\s*(1|one)\b/,
    /^form\s*(2|two)\b/,
    /^form\s*(3|three)\b/,
    /^form\s*(4|four)\b/,
    /^form\s*(5|five)\b/,
    /^lower\s*(6|six\w*)/,
    /^upper\s*(6|six\w*)/,
  ],
];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

function locate(text: string) {
  const value = plain(text);
  for (const [ladder, levels] of LADDERS.entries()) {
    for (const [step, pattern] of levels.entries()) {
      const match = value.match(pattern);
      if (match) {
        return {
          ladder,
          step,
          last: step === levels.length - 1,
          /** What tells classes of a level apart: "C", "Science", "2"… */
          stream: value.slice(match[0].length).trim(),
        };
      }
    }
  }
  return null;
}

/** The name says the stream; the level alone is used when the name is free. */
const place = (c: ClassRef) => {
  const byName = locate(c.name);
  if (byName) return byName;
  const byLevel = locate(c.level);
  return byLevel && { ...byLevel, stream: plain(c.name) };
};

/** True for the last year of the school: those who pass it leave. */
export const isLastLevel = (c: ClassRef) => place(c)?.last ?? false;

/** The one class of the next level that can be meant, or null to let people choose. */
export function nextClass(from: ClassRef, targets: ClassRef[]): string | null {
  const here = place(from);
  if (!here || here.last) return null;
  const above = targets
    .map((target) => ({ id: target.id, at: place(target) }))
    .filter(
      ({ at }) => at && at.ladder === here.ladder && at.step === here.step + 1
    );
  if (above.length === 1) return above[0].id;
  return above.find(({ at }) => at!.stream === here.stream)?.id ?? null;
}

/** The same class a year later, for those who repeat it. */
export function sameClass(from: ClassRef, targets: ClassRef[]): string | null {
  const named = targets.find((target) => plain(target.name) === plain(from.name));
  if (named) return named.id;
  const level = targets.filter(
    (target) => plain(target.level) === plain(from.level)
  );
  return level.length === 1 ? level[0].id : null;
}
