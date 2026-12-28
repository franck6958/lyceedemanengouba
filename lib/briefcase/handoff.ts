/** Files dropped on the briefcase, on their way to the page that adds them.
 *  They live in memory: both pages belong to the same visit. */
let waiting: File[] = [];

export const handOver = (files: File[]) => {
  waiting = files;
};
export function takeOver(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}
