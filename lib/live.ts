import "server-only";
import { schoolTime, schoolToday } from "@/lib/attendance";
import {
  ADMIN_ROLES,
  type SessionProfile,
} from "@/lib/auth/session";
import { getEvents } from "@/lib/events";
import { computeOverdueAmounts } from "@/lib/fees";
import { countArrivals } from "@/lib/gate";
import { IN_CLASS } from "@/lib/next-year";
import { prisma } from "@/lib/prisma";
import { getRollCallsOfTheDay } from "@/lib/school-day";
import { computeEstablishmentStats } from "@/lib/stats";

/** A roll call is late this long after the first lesson of the class. */
const GRACE_MINUTES = 15;
/** Unjustified absences within two weeks that deserve a call to the parents. */
const MANY_ABSENCES = 3;

const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const daysBefore = (day: string, count: number) => {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() - count);
  return date;
};

/** Everything the screen of the principal's office shows, as of now. */
export async function getLiveSchool(profile: SessionProfile) {
  const { establishmentId } = profile;
  const seesFees = ADMIN_ROLES.includes(profile.role);
  const isAdmin = ADMIN_ROLES.includes(profile.role);
  const now = new Date();
  const today = schoolToday();
  const time = schoolTime(now);
  // The school is one hour ahead of UTC all year round.
  const midnight = new Date(`${today}T00:00:00+01:00`);
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+01:00`);
  const paid = (from: Date) =>
    seesFees
      ? prisma.payment.aggregate({
          where: { student: { establishmentId }, paidAt: { gte: from } },
          _sum: { amount: true },
        })
      : null;

  const standing = (from: Date) =>
    prisma.payment.count({
      where: {
        student: { establishmentId },
        paidAt: { gte: from },
        reversesId: null,
        reversedBy: null,
      },
    });

  const [
    paymentsToday,
    rollCalls,
    enrolled,
    arrivals,
    paidToday,
    paidThisMonth,
    stats,
    year,
    requests,
    absent,
    sanctions,
    events,
  ] = await Promise.all([
    seesFees ? standing(midnight) : 0,
    getRollCallsOfTheDay(establishmentId),
    prisma.enrollment.count({
      where: {
        ...IN_CLASS,
        class: { establishmentId },
        schoolYear: { isCurrent: true },
      },
    }),
    countArrivals(establishmentId, today),
    paid(midnight),
    paid(monthStart),
    seesFees ? computeEstablishmentStats(establishmentId) : null,
    prisma.schoolYear.findFirst({
      where: { establishmentId, isCurrent: true },
      select: { id: true },
    }),
    isAdmin ? prisma.accountRequest.count({ where: { establishmentId } }) : 0,
    prisma.absence.groupBy({
      by: ["studentId"],
      where: {
        justified: false,
        date: { gte: daysBefore(today, 13), lte: new Date(today) },
        class: { establishmentId, schoolYear: { isCurrent: true } },
      },
      _count: true,
    }),
    prisma.sanction.count({
      where: { date: new Date(today), student: { establishmentId } },
    }),
    getEvents(profile, today, today, 4),
  ]);
  const overdue =
    seesFees && year ? (await computeOverdueAmounts(year.id)).size : 0;

  const missing = rollCalls.classes
    .filter((c) => !c.done)
    .map((c) => ({
      id: c.id,
      name: c.name,
      start: c.start,
      late: c.start !== null && minutes(time) > minutes(c.start) + GRACE_MINUTES,
    }))
    .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));

  return {
    /** When these figures were read. */
    readAt: now.getTime(),
    today,
    holiday: rollCalls.holiday?.name ?? null,
    enrolled,
    present: rollCalls.present,
    absent: rollCalls.absent,
    arrivals,
    planned: rollCalls.classes.length,
    done: rollCalls.done,
    missing,
    fees: stats && {
      today: paidToday?._sum.amount ?? 0,
      payments: paymentsToday,
      month: paidThisMonth?._sum.amount ?? 0,
      year: "feesPaid" in stats ? stats.feesPaid : 0,
      due: "feesDue" in stats ? stats.feesDue : 0,
    },
    events: events.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      className: e.className,
      startTime: e.startTime,
      room: e.room,
    })),
    alerts: {
      late: missing.filter((c) => c.late).length,
      absences: absent.filter((a) => a._count >= MANY_ABSENCES).length,
      requests,
      overdue,
      sanctions,
    },
  };
}

export type LiveSchool = Awaited<ReturnType<typeof getLiveSchool>>;
