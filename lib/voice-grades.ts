import { fold } from "./fold";

/**
 * Understands dictated grades: "Abena quatorze et demi", or just "douze" for
 * the student whose turn it is. Nothing here saves anything: the teacher sees
 * every grade in the list before saving.
 */
export type Dictated =
  | { type: "grade"; name: string; score: number }
  | { type: "skip" | "back" | "stop" };

type Lang = "fr" | "en";

const UNITS: Record<Lang, string[]> = {
  fr: [
    "zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit",
    "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  ],
  en: [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
    "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
    "sixteen", "seventeen", "eighteen", "nineteen",
  ],
};
const TENS: Record<Lang, Record<string, number>> = {
  fr: { vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 },
  en: {
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90,
  },
};
const COMMANDS: Record<string, "skip" | "back" | "stop"> = {
  suivant: "skip",
  suivante: "skip",
  absent: "skip",
  absente: "skip",
  passe: "skip",
  next: "skip",
  skip: "skip",
  precedent: "back",
  precedente: "back",
  retour: "back",
  previous: "back",
  back: "back",
  stop: "stop",
  termine: "stop",
  fini: "stop",
  finished: "stop",
};
/** Said around a name or a grade without being part of it. */
const FILLERS = new Set([
  "eleve", "note", "pour", "a", "au", "euh", "alors", "donc", "et", "obtient",
  "student", "grade", "mark", "for", "gets", "has", "and", "um",
]);

type Read = { value: number; digits: string; next: number };

/** A whole number from 0 to 99 at a position, in digits or in words. */
function readWhole(words: string[], i: number, lang: Lang): Read | null {
  const word = words[i];
  if (word === undefined) return null;
  const made = (value: number, next: number): Read => ({
    value,
    digits: String(value),
    next,
  });
  if (/^\d{1,2}$/.test(word)) {
    return { value: Number(word), digits: word, next: i + 1 };
  }
  const unit = UNITS[lang].indexOf(word);
  // "dix-sept", "dix-huit", "dix-neuf"
  if (lang === "fr" && unit === 10) {
    const more = UNITS.fr.indexOf(words[i + 1]);
    return more >= 7 && more <= 9 ? made(10 + more, i + 2) : made(10, i + 1);
  }
  if (unit >= 0) return made(unit, i + 1);
  const ten = TENS[lang][word];
  if (ten === undefined) return null;
  const rest = readWhole(words, i + 1, lang);
  const limit = lang === "fr" && ten === 60 ? 19 : 9;
  // "vingt cinq" is 25, but "20 5" was not said in words.
  return rest && rest.value > 0 && rest.value <= limit && !/^\d/.test(words[i + 1])
    ? made(ten + rest.value, rest.next)
    : made(ten, i + 1);
}

/** A grade out of 20 at a position; undefined when it cannot be one. */
function readScore(words: string[], i: number, lang: Lang) {
  const decimal = words[i]?.match(/^(\d{1,3})[.,](\d{1,2})$/);
  if (decimal) {
    return { score: Number(`${decimal[1]}.${decimal[2]}`), next: i + 1 };
  }
  if (/^\d{3,}$/.test(words[i] ?? "")) {
    return { score: Number(words[i]), next: i + 1 };
  }
  // Grades stop at 20: after "vingt", another number is another grade.
  const whole =
    words[i] === "vingt" || words[i] === "twenty"
      ? { value: 20, next: i + 1 }
      : readWhole(words, i, lang);
  if (!whole) return null;
  const after = whole.next;
  if (["virgule", "point", "comma"].includes(words[after])) {
    const zero = ["0", "zero"].includes(words[after + 1]);
    const part = readWhole(words, after + (zero ? 2 : 1), lang);
    if (part) {
      const digits = `${zero ? "0" : ""}${part.digits}`;
      return { score: Number(`${whole.value}.${digits}`), next: part.next };
    }
    if (zero) return { score: whole.value, next: after + 2 };
  }
  const said = words.slice(after, after + 3).join(" ");
  if (/^et demie?\b/.test(said)) {
    return { score: whole.value + 0.5, next: after + 2 };
  }
  if (/^and a half\b/.test(said)) {
    return { score: whole.value + 0.5, next: after + 3 };
  }
  if (/^et quart\b/.test(said)) {
    return { score: whole.value + 0.25, next: after + 2 };
  }
  return { score: whole.value, next: after };
}

/** What a sentence says, in order. */
export function parseDictation(text: string, lang: Lang): Dictated[] {
  const words = fold(text)
    .replace(/½/g, " et demi")
    .replace(/\b(sur|out of|over)\s+(20|vingt|twenty)\b/g, " ")
    .replace(/\/\s*20\b/g, " ")
    // A comma inside a number stays; any other punctuation separates words.
    .replace(/[^\p{L}\p{N}.,]+|[.,](?!\d)/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  const said: Dictated[] = [];
  let name: string[] = [];
  for (let i = 0; i < words.length; ) {
    const command = COMMANDS[words[i]];
    if (command) {
      said.push({ type: command });
      name = [];
      i++;
      continue;
    }
    const read = readScore(words, i, lang);
    if (read) {
      if (read.score <= 20) {
        said.push({ type: "grade", name: name.join(" "), score: read.score });
      }
      name = [];
      i = read.next;
      continue;
    }
    if (!FILLERS.has(words[i])) name.push(words[i]);
    i++;
  }
  return said;
}

/**
 * How a name sounds, roughly. Speech recognition does not know most
 * Cameroonian names and writes them its own way: "Tchouaméni" may come back
 * as "chouamenie".
 */
export function soundOf(text: string): string {
  return fold(text)
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f")
    .replace(/tch|sch|sh/g, "ch")
    .replace(/ch/g, "C")
    .replace(/h/g, "")
    .replace(/qu|q|c(?![eiy])/g, "k")
    .replace(/c|z/g, "s")
    .replace(/dj|j|g(?=[eiy])/g, "J")
    .replace(/gu(?=[eiy])/g, "g")
    .replace(/eau|au/g, "o")
    .replace(/ou|w/g, "u")
    .replace(/ai|ei|ey|ay/g, "e")
    .replace(/y/g, "i")
    .replace(/[ae][mn](?![aeiou])/g, "A")
    // "Mb-", "Nd-", "Ng-": the first sound is often dropped.
    .replace(/^[mn](?=[bdgksJ])/, "")
    .replace(/(.)\1+/g, "$1")
    .replace(/(?<=..)[estdx]$/, "");
}

/** From 0 (nothing alike) to 1 (the same). */
function likeness(a: string, b: string): number {
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

/** Below this, the name heard is no one's in the class. */
const ALIKE = 0.62;
/** The best match must be this much better than the next one. */
const CLEAR = 0.1;

/**
 * The student a spoken name is about: their index, or null when no one, or
 * more than one, fits. A teacher may say the last name, the first name or both.
 */
export function findStudent(spoken: string, names: string[]): number | null {
  const heard = soundOf(spoken);
  const scores = names.map((name) => {
    const parts = name.split(/[\s-]+/).filter(Boolean);
    let best = 0;
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j <= parts.length; j++) {
        best = Math.max(best, likeness(heard, soundOf(parts.slice(i, j).join(""))));
        // First name first, as people often say it.
        if (i > 0 && j === parts.length) {
          const turned = [...parts.slice(i), ...parts.slice(0, i)].join("");
          best = Math.max(best, likeness(heard, soundOf(turned)));
        }
      }
    }
    return best;
  });
  const best = Math.max(0, ...scores);
  if (best < ALIKE) return null;
  const close = scores.filter((s) => s > best - CLEAR);
  if (close.length === 1) return scores.indexOf(best);
  // Two alike: only an exact name decides.
  const exact = scores.filter((s) => s === 1);
  return exact.length === 1 ? scores.indexOf(1) : null;
}
