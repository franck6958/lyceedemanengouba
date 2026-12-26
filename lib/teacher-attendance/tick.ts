import "server-only";
import { deliver } from "./outbox";
import { runDue } from "./service";

const EVERY_MS = 30_000;
/** Of this server only; the database has the last word. */
const lastRun = new Map<string, number>();

/** Does what is due, at most twice a minute. Never throws. */
export async function tick(establishmentId: string): Promise<void> {
  const now = Date.now();
  if (now - (lastRun.get(establishmentId) ?? 0) < EVERY_MS) return;
  lastRun.set(establishmentId, now);
  try {
    await deliver(await runDue(establishmentId));
  } catch (error) {
    console.error("teacher_attendance_run_failed", error);
  }
}
