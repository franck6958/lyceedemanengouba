import type { UserRole } from "@/lib/generated/prisma/client";

/** Messages are dated at the school's time, wherever the server runs. */
export const TIME_ZONE = "Africa/Douala";

export type DirectoryEntry = { id: string; name: string; role: UserRole };

export type ThreadListItem = {
  id: string;
  subject: string;
  lastMessageAt: Date;
  preview: string;
  lastIsMine: boolean;
  participants: DirectoryEntry[];
  unread: boolean;
};

export type ThreadDetail = {
  id: string;
  subject: string;
  unread: boolean;
  participants: DirectoryEntry[];
  messages: {
    id: string;
    body: string;
    createdAt: Date;
    authorId: string;
    authorName: string;
    isMine: boolean;
  }[];
};
