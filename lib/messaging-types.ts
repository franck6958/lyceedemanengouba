import type { UserRole } from "@/lib/generated/prisma/client";

/** Messages are dated at the school's time, wherever the server runs. */
export const TIME_ZONE = "Africa/Douala";

export type DirectoryEntry = {
  id: string;
  name: string;
  role: UserRole;
  photoUrl: string | null;
};

/** What the others have received and read, by the time they last did. */
export type Presence = {
  id: string;
  lastReadAt: Date | null;
  lastSeenAt: Date | null;
};
export type Contact = DirectoryEntry & Presence;

export type MessageStatus = "sent" | "received" | "read";

export type AttachmentItem = {
  id: string;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
};

export type ThreadListItem = {
  id: string;
  subject: string;
  lastMessageAt: Date;
  preview: string;
  /** The preview is the name of a file sent without a text. */
  previewIsFile: boolean;
  lastIsMine: boolean;
  /** Only for the reader's own latest message. */
  lastStatus: MessageStatus | null;
  participants: Contact[];
  unread: boolean;
  unreadCount: number;
};

export type MessageItem = {
  id: string;
  body: string;
  createdAt: Date;
  authorId: string;
  authorName: string;
  isMine: boolean;
  attachments: AttachmentItem[];
};

export type ThreadDetail = {
  id: string;
  subject: string;
  unread: boolean;
  participants: Contact[];
  messages: MessageItem[];
};

const reached = (time: Date | null, date: Date) => !!time && time >= date;

/** Read or received once it is by everyone. Reading implies receiving. */
export function messageStatus(date: Date, others: Presence[]): MessageStatus {
  if (others.length === 0) return "sent";
  if (others.every((p) => reached(p.lastReadAt, date))) return "read";
  return others.every(
    (p) => reached(p.lastReadAt, date) || reached(p.lastSeenAt, date)
  )
    ? "received"
    : "sent";
}

/** The app calls the server at least once a minute while it is open. */
const ONLINE_MS = 90_000;
export const isOnline = (p: Presence, now: Date) =>
  !!p.lastSeenAt && now.getTime() - p.lastSeenAt.getTime() < ONLINE_MS;
