import type { NotificationEvent, UserRole } from "@/lib/generated/prisma/client";

export type FeedItem = {
  /** Changes with each arrival: a new message in a known thread rings again. */
  key: string;
  kind: NotificationEvent | "message" | "account_request";
  title: string;
  text: string;
  /** Role asked for, on account requests. */
  role?: UserRole;
  at: string;
  href: string;
  unread: boolean;
};

export type Feed = { unread: number; items: FeedItem[] };
