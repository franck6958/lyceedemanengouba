/**
 * What an action answers when the database fails. The browser only learns that
 * it failed: the message names tables, columns and values, and goes to the log.
 */
export function actionFailed(error: unknown) {
  console.error("[action]", error);
  return { error: "unknown" as const };
}
