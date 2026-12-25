/** Term average from which a student gets a roll of honour. */
export const HONOUR_AVERAGE = 12;

/** As printed on the report card: 11.995 reads 12.00 and counts as 12. */
export const printedAverage = (average: number) =>
  Math.round((average + 1e-9) * 100) / 100;

export type HonourChange = "issued" | "corrected" | "withdrawn";

/**
 * What an average, new or corrected, changes for a student's roll of honour;
 * null when nothing does. A withdrawn one counts as none.
 */
export function honourChange(
  current: { average: number; revoked: boolean } | null,
  average: number | null
): HonourChange | null {
  const held = current && !current.revoked ? current : null;
  const printed = average === null ? null : printedAverage(average);
  if (printed === null || printed < HONOUR_AVERAGE) {
    return held ? "withdrawn" : null;
  }
  if (!held) return "issued";
  return held.average === printed ? null : "corrected";
}
