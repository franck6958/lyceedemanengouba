import type { ExcuseStatus } from "@/lib/generated/prisma/client";
import type { Doubt, Reason, SessionStatus } from "./rules";

/** What the device sends for a scan. */
export type Scan = {
  id: string;
  code: string;
  scannedAt: string;
  sentAt: string;
  device: string;
  position: { latitude: number; longitude: number; accuracy: number } | null;
};

export type CheckInLesson = {
  classId: string;
  /** YYYY-MM-DD */
  date: string;
  subject: { nameFr: string; nameEn: string };
  className: string;
  room: string | null;
  startTime: string;
  endTime: string;
};

export type CheckInAnswer =
  | {
      status: "present" | "late" | "already";
      lesson: CheckInLesson;
      time: string;
      lateMinutes: number | null;
      /** Somebody will have a look. */
      doubtful: boolean;
    }
  | { status: "no_lesson"; next: CheckInLesson | null }
  | {
      status: "unknown_code" | "far" | "too_old" | "off" | "no_staff";
      distance?: number;
    };

/** One lesson on a list. */
export type LessonRow = {
  key: string;
  sessionId: string | null;
  staffId: string;
  teacher: string;
  classId: string;
  className: string;
  subject: string;
  room: string | null;
  date: string;
  startTime: string;
  endTime: string;
  /** Without a session: still to come, under way without a check-in yet, over
   *  without a trace, or announced as an absence. */
  state: SessionStatus | "next" | "waiting" | "unknown" | "announced";
  lateMinutes: number | null;
  /** When the teacher is written to if nobody answers. */
  autoAt: string | null;
  messageAt: string | null;
  dueAt: string | null;
  note: string | null;
  check: { id: string; doubts: Doubt[]; distance: number | null } | null;
  /** The reader's own lesson: they can't decide on it. */
  own: boolean;
  going: boolean;
  phone: string | null;
  /** The school's letter, to send by hand on WhatsApp. */
  letter: string | null;
};

export type ExcuseRow = {
  id: string;
  staffId: string;
  teacher: string;
  announced: boolean;
  startsAt: string | null;
  endsAt: string | null;
  reason: Reason;
  comment: string | null;
  proofType: string | null;
  status: ExcuseStatus;
  reply: string | null;
  createdAt: string;
  lessons: { id: string; label: string; date: string; startTime: string; endTime: string }[];
  own: boolean;
};
