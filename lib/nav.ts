import type { UserRole } from "@/lib/auth/session";

export type NavGroup =
  | "overview"
  | "portal"
  | "family"
  | "school"
  | "academic"
  | "management"
  | "admin";

export type NavItem = {
  href: string;
  labelKey: string;
  icon: string;
  group: NavGroup;
  roles: UserRole[];
  /** When it was put online or changed: announced in the menu for 48 hours. */
  updatedAt?: string;
};

const ANNOUNCED = 48 * 60 * 60 * 1000;

export function isRecentUpdate({ updatedAt }: NavItem, now = Date.now()) {
  if (!updatedAt) return false;
  const age = now - Date.parse(updatedAt);
  return age >= 0 && age < ANNOUNCED;
}

export const NAV_GROUP_ORDER: NavGroup[] = [
  "overview",
  "portal",
  "family",
  "school",
  "academic",
  "management",
  "admin",
];

const ALL_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "enseignant",
  "eleve",
  "parent",
];

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    labelKey: "dashboard",
    icon: "dashboard",
    group: "overview",
    roles: ALL_ROLES,
  },
  {
    href: "/me/results",
    labelKey: "myResults",
    icon: "grades",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/timetable",
    labelKey: "myTimetable",
    icon: "timetable",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/attendance",
    labelKey: "myAttendance",
    icon: "discipline",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/fees",
    labelKey: "myFees",
    icon: "fees",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/homework",
    labelKey: "lessonBook",
    icon: "lessonBook",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/courses",
    labelKey: "sharedCourses",
    icon: "briefcase",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/calendar",
    labelKey: "calendar",
    icon: "calendar",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/school-cards",
    labelKey: "schoolCards",
    icon: "schoolCards",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/me/announcements",
    labelKey: "myAnnouncements",
    icon: "announcements",
    group: "portal",
    roles: ["eleve"],
  },
  {
    href: "/messages",
    labelKey: "messages",
    icon: "messages",
    group: "portal",
    roles: ["eleve"],
  },
  // Parents share the pupils' pages, under labels that speak of their children.
  {
    href: "/me/children",
    labelKey: "children",
    icon: "children",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/results",
    labelKey: "childrenResults",
    icon: "grades",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/timetable",
    labelKey: "childrenTimetable",
    icon: "timetable",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/attendance",
    labelKey: "childrenAttendance",
    icon: "discipline",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/fees",
    labelKey: "childrenFees",
    icon: "fees",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/homework",
    labelKey: "lessonBook",
    icon: "lessonBook",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/courses",
    labelKey: "sharedCourses",
    icon: "briefcase",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/me/exams",
    labelKey: "childrenExams",
    icon: "exams",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/school-cards",
    labelKey: "schoolCards",
    icon: "schoolCards",
    group: "family",
    roles: ["parent"],
  },
  {
    href: "/calendar",
    labelKey: "calendar",
    icon: "calendar",
    group: "school",
    roles: ["parent"],
  },
  {
    href: "/me/notifications",
    labelKey: "myNotifications",
    icon: "notifications",
    group: "school",
    roles: ["parent"],
  },
  {
    href: "/me/announcements",
    labelKey: "schoolAnnouncements",
    icon: "announcements",
    group: "school",
    roles: ["parent"],
  },
  {
    href: "/messages",
    labelKey: "schoolMessages",
    icon: "messages",
    group: "school",
    roles: ["parent"],
  },
  {
    href: "/students",
    labelKey: "students",
    icon: "students",
    group: "academic",
    roles: ["super_admin", "direction", "censeur"],
  },
  // The phone bar shows the first five entries: the briefcase takes the place
  // of the pupils there, who come after the timetable.
  {
    href: "/briefcase",
    labelKey: "briefcase",
    icon: "briefcase",
    group: "academic",
    roles: ["enseignant"],
  },
  {
    href: "/classes",
    labelKey: "classes",
    icon: "classes",
    group: "academic",
    roles: ["super_admin", "direction", "enseignant", "censeur"],
  },
  {
    href: "/grades",
    labelKey: "grades",
    icon: "grades",
    group: "academic",
    roles: ["super_admin", "direction", "enseignant"],
  },
  {
    href: "/timetable",
    labelKey: "timetable",
    icon: "timetable",
    group: "academic",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
  },
  {
    href: "/students",
    labelKey: "students",
    icon: "students",
    group: "academic",
    roles: ["enseignant"],
  },
  {
    href: "/discipline",
    labelKey: "discipline",
    icon: "discipline",
    group: "academic",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
  },
  {
    href: "/teacher-attendance",
    labelKey: "teacherAttendance",
    icon: "teacherAttendance",
    group: "academic",
    roles: ["super_admin", "direction", "censeur", "enseignant"],
  },
  {
    href: "/lesson-book",
    labelKey: "lessonBook",
    icon: "lessonBook",
    group: "academic",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
      "inspecteur",
    ],
  },
  {
    href: "/calendar",
    labelKey: "calendar",
    icon: "calendar",
    group: "academic",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
  },
  {
    href: "/school-cards",
    labelKey: "schoolCards",
    icon: "schoolCards",
    group: "academic",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
  },
  {
    href: "/access-codes",
    labelKey: "accessCodes",
    icon: "accessCodes",
    group: "academic",
    roles: ["super_admin", "direction", "censeur", "enseignant"],
  },
  {
    href: "/staff",
    labelKey: "staff",
    icon: "staff",
    group: "management",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/fees",
    labelKey: "fees",
    icon: "fees",
    group: "management",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/intendance",
    labelKey: "intendance",
    icon: "intendance",
    group: "management",
    roles: ["super_admin", "direction", "intendant"],
  },
  {
    href: "/announcements",
    labelKey: "announcements",
    icon: "announcements",
    group: "management",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
  },
  {
    href: "/me/announcements",
    labelKey: "schoolAnnouncements",
    icon: "announcements",
    group: "management",
    roles: ["intendant"],
  },
  {
    href: "/messages",
    labelKey: "messages",
    icon: "messages",
    group: "management",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
      "intendant",
    ],
  },
  {
    href: "/stats",
    labelKey: "stats",
    icon: "stats",
    group: "management",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/trash",
    labelKey: "trash",
    icon: "trash",
    group: "management",
    roles: [
      "super_admin",
      "direction",
      "censeur",
      "enseignant",
    ],
    updatedAt: "2026-12-27T22:41:00Z",
  },
  {
    href: "/settings/establishment",
    labelKey: "settingsEstablishment",
    icon: "settingsEstablishment",
    group: "admin",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/settings/users",
    labelKey: "settingsUsers",
    icon: "settingsUsers",
    group: "admin",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/settings/import",
    labelKey: "settingsImport",
    icon: "settingsImport",
    group: "admin",
    roles: ["super_admin", "direction"],
  },
  {
    href: "/settings/audit",
    labelKey: "settingsAudit",
    icon: "settingsAudit",
    group: "admin",
    roles: ["super_admin", "direction"],
  },
];
