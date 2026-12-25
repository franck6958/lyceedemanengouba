/** Months as "2027-01" and days as "2027-01-31", without time zones. */

const DAY_MS = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);

export const isMonth = (value: string | undefined): value is string =>
  !!value && /^20\d\d-(0[1-9]|1[0-2])$/.test(value);

export function addMonths(month: string, count: number): string {
  const date = new Date(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return iso(date).slice(0, 7);
}

/** The whole weeks, from Monday, that show a month. */
export function monthDays(month: string): string[] {
  const first = new Date(`${month}-01`);
  const last = new Date(`${addMonths(month, 1)}-01`).getTime() - DAY_MS;
  const start = first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = Math.ceil(((last - start) / DAY_MS + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) =>
    iso(new Date(start + i * DAY_MS))
  );
}
