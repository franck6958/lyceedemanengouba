export type PublicHolidayKey =
  | "newYear"
  | "youth"
  | "labour"
  | "national"
  | "assumption"
  | "christmas"
  | "goodFriday"
  | "ascension"
  | "eidAlFitr"
  | "eidAlAdha";

export type PublicHoliday = {
  key: PublicHolidayKey;
  /** YYYY-MM-DD */
  date: string;
  /** Set by the sighting of the moon and announced shortly before. */
  estimated: boolean;
};

const FIXED: [PublicHolidayKey, string][] = [
  ["newYear", "01-01"],
  ["youth", "02-11"],
  ["labour", "05-01"],
  ["national", "05-20"],
  ["assumption", "08-15"],
  ["christmas", "12-25"],
];

const DAY = 24 * 60 * 60 * 1000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Easter Sunday in the Gregorian calendar (Meeus/Jones/Butcher). */
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Month and day in the Islamic calendar, as "month/day". */
const islamicDay = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
});

/** Cameroon's public holidays between two dates (YYYY-MM-DD), both included. */
export function getPublicHolidays(start: string, end: string) {
  const holidays: PublicHoliday[] = [];
  const add = (key: PublicHolidayKey, date: string, estimated = false) => {
    if (date >= start && date <= end) holidays.push({ key, date, estimated });
  };

  const lastYear = Number(end.slice(0, 4));
  for (let year = Number(start.slice(0, 4)); year <= lastYear; year++) {
    for (const [key, day] of FIXED) add(key, `${year}-${day}`);
    add("goodFriday", iso(easter(year) - 2 * DAY));
    add("ascension", iso(easter(year) + 39 * DAY));
  }
  for (let time = Date.parse(start); time <= Date.parse(end); time += DAY) {
    const day = islamicDay.format(time).split(" ")[0];
    if (day === "10/1") add("eidAlFitr", iso(time), true);
    if (day === "12/10") add("eidAlAdha", iso(time), true);
  }
  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}
