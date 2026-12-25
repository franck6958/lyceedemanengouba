/** Amounts written out in full, as a receipt must show them. */

const FR_UNITS = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit",
  "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "dix-sept", "dix-huit", "dix-neuf",
];
const FR_TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** `last`: nothing follows, so "cent" and "quatre-vingt" take their plural s. */
function frBelow1000(n: number, last: boolean): string {
  if (n >= 100) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    const head = hundreds === 1 ? "cent" : `${FR_UNITS[hundreds]} cent`;
    if (rest === 0) return hundreds > 1 && last ? `${head}s` : head;
    return `${head} ${frBelow1000(rest, last)}`;
  }
  if (n < 20) return FR_UNITS[n];
  if (n >= 80) {
    if (n === 80) return last ? "quatre-vingts" : "quatre-vingt";
    return `quatre-vingt-${FR_UNITS[n - 80]}`;
  }
  const ten = n >= 70 ? 6 : Math.floor(n / 10);
  const rest = n - ten * 10;
  if (rest === 0) return FR_TENS[ten];
  return rest === 1 || rest === 11
    ? `${FR_TENS[ten]} et ${FR_UNITS[rest]}`
    : `${FR_TENS[ten]}-${FR_UNITS[rest]}`;
}

function french(n: number): string {
  if (n === 0) return "zéro";
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor(n / 1000) % 1000;
  const rest = n % 1000;
  return [
    millions > 0 &&
      `${french(millions)} million${millions > 1 ? "s" : ""}`,
    // "Mille" is a number, not a noun: what precedes it stays singular.
    thousands > 0 &&
      (thousands === 1 ? "mille" : `${frBelow1000(thousands, false)} mille`),
    rest > 0 && frBelow1000(rest, true),
  ]
    .filter(Boolean)
    .join(" ");
}

const EN_UNITS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
  "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
  "sixteen", "seventeen", "eighteen", "nineteen",
];
const EN_TENS = [
  "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty",
  "ninety",
];

function english(n: number): string {
  if (n >= 1_000_000) return enGroup(n, 1_000_000, "million");
  if (n >= 1000) return enGroup(n, 1000, "thousand");
  if (n >= 100) {
    const rest = n % 100;
    const head = `${EN_UNITS[Math.floor(n / 100)]} hundred`;
    return rest ? `${head} and ${english(rest)}` : head;
  }
  if (n < 20) return EN_UNITS[n];
  const rest = n % 10;
  const ten = EN_TENS[Math.floor(n / 10)];
  return rest ? `${ten}-${EN_UNITS[rest]}` : ten;
}

function enGroup(n: number, size: number, name: string) {
  const rest = n % size;
  const head = `${english(Math.floor(n / size))} ${name}`;
  if (!rest) return head;
  return `${head} ${rest < 100 ? "and " : ""}${english(rest)}`;
}

export function amountInWords(amount: number, lang: "fr" | "en") {
  const n = Math.round(Math.abs(amount));
  const words = lang === "en" ? english(n) : french(n);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
