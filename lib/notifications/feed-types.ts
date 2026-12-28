import type {
  NotificationEvent,
  StudentAlertKind,
  UserRole,
} from "@/lib/generated/prisma/client";

export type FeedItem = {
  /** Changes with each arrival: a new message in a known thread rings again. */
  key: string;
  kind:
    | NotificationEvent
    | "message"
    | "account_request"
    | "student_alert"
    | "absence_excuse"
    | "lesson_returned"
    | "lesson_correction_accepted"
    | "lesson_correction_refused"
    | "lesson_correction"
    | "expense_accepted"
    | "expense_refused"
    | "cancellation_accepted"
    | "cancellation_refused"
    | "expense_threshold";
  title: string;
  text: string;
  /** Role asked for, on account requests. */
  role?: UserRole;
  /** What a student in difficulty is signalled for. */
  alert?: {
    kind: StudentAlertKind;
    before: number | null;
    after: number | null;
    days: number | null;
  };
  /** New limit of what the bursar may spend alone; null when there is none. */
  threshold?: number | null;
  at: string;
  href: string;
  unread: boolean;
};

export type Feed = { unread: number; items: FeedItem[] };
