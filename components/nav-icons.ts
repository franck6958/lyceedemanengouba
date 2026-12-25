import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  GraduationCap,
  IdCard,
  LayoutDashboard,
  NotebookText,
  type LucideIcon,
  Megaphone,
  MonitorPlay,
  MessagesSquare,
  ScrollText,
  ShieldCheck,
  Upload,
  UserCog,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";

/** Maps a nav item's `icon` key to its Lucide component. */
export const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  students: GraduationCap,
  children: UsersRound,
  classes: BookOpen,
  grades: ClipboardList,
  live: MonitorPlay,
  lessonBook: NotebookText,
  timetable: CalendarDays,
  calendar: CalendarRange,
  discipline: ShieldCheck,
  schoolCards: IdCard,
  staff: Users,
  fees: Wallet,
  announcements: Megaphone,
  messages: MessagesSquare,
  notifications: Bell,
  stats: BarChart3,
  settingsEstablishment: Building2,
  settingsUsers: UserCog,
  settingsImport: Upload,
  settingsAudit: ScrollText,
};

export function navIcon(key: string): LucideIcon {
  return NAV_ICONS[key] ?? LayoutDashboard;
}
