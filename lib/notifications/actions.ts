"use server";

import { getSessionProfile } from "@/lib/auth/session";
import { markFeedSeen } from "./feed";
import { markInboxRead } from "./inbox";

/** Everything received up to the newest item on screen has been seen. */
export async function markNotificationsSeen(upTo: string) {
  const profile = await getSessionProfile();
  const date = new Date(upTo);
  if (!profile || Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
    return;
  }
  await Promise.all([markFeedSeen(profile, date), markInboxRead(profile, date)]);
}
