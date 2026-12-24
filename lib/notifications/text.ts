import type { NotificationEvent } from "@/lib/generated/prisma/client";

/** Greeting and signature suit an e-mail; lists only show the message. */
export function mainText({
  event,
  body,
}: {
  event: NotificationEvent;
  body: string;
}): string {
  // Announcements are sent as written, with nothing around them.
  if (event === "announcement_published") return body;
  const paragraphs = body.split("\n\n");
  return paragraphs.length > 2 ? paragraphs.slice(1, -1).join("\n\n") : body;
}
