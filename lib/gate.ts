import "server-only";
import { after } from "next/server";
import { schoolDay, schoolTime, schoolToday } from "@/lib/attendance";
import type { SessionProfile, UserRole } from "@/lib/auth/session";
import { readCardToken } from "@/lib/card-token";
import type { GateAnswer, GatePassage, GateStudent } from "@/lib/gate-types";
import { arrivalTemplate, notifyStudentGuardians } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { studentPhotoUrl } from "@/lib/student-photo";
import { toLocale, type AppLocale } from "@/i18n/routing";

/** Who stands at the gate: those who may see every student's photo. */
export const GATE_ROLES: UserRole[] = [
  "super_admin",
  "direction",
  "censeur",
  "secretariat",
];

/** Scans kept by a phone without network are accepted for this long. */
const MAX_DELAY_MS = 12 * 3_600_000;

const ENROLLED = ["active", "repeating"];

const studentFields = {
  id: true,
  firstName: true,
  lastName: true,
  matricule: true,
  gender: true,
  photo: { select: { updatedAt: true } },
} as const;

function toGateStudent(
  s: {
    id: string;
    firstName: string;
    lastName: string;
    matricule: string;
    gender: string | null;
    photo: { updatedAt: Date } | null;
  },
  className: string
): GateStudent {
  return {
    id: s.id,
    name: `${s.lastName} ${s.firstName}`,
    matricule: s.matricule,
    className,
    photoUrl: studentPhotoUrl({
      id: s.id,
      gender: s.gender,
      photoVersion: s.photo?.updatedAt.getTime() ?? null,
    }),
  };
}

/** When the first lesson of a class starts on that day, as "07:30". */
export async function firstLesson(classId: string, date: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { classId, dayOfWeek: new Date(date).getUTCDay() },
    select: { startTime: true },
    orderBy: { startTime: "asc" },
  });
  return lesson?.startTime ?? null;
}

export const isLate = (time: string, start: string | null) =>
  start !== null && time > start;

export type GateRequest = {
  /** From the QR code. */
  token?: string;
  /** Typed when the card was forgotten. */
  matricule?: string;
  confirmed?: boolean;
  /** When the card was scanned, if the network was down. */
  at?: Date;
};

/**
 * A student passes the gate. The first passage of the day is kept, and the
 * parents are told once. This is not the roll call: a student seen at the gate
 * may still be absent from the lesson.
 */
export async function passGate(
  profile: SessionProfile,
  request: GateRequest
): Promise<GateAnswer> {
  const { establishmentId } = profile;
  const card = request.token ? readCardToken(request.token) : null;
  if (!card && !request.matricule) return { status: "unknown" };

  const student = await prisma.student.findFirst({
    where: {
      establishmentId,
      ...(card
        ? { id: card.studentId }
        : { matricule: { equals: request.matricule, mode: "insensitive" } }),
    },
    select: {
      ...studentFields,
      enrollments: {
        select: {
          status: true,
          classId: true,
          class: { select: { name: true } },
          schoolYear: { select: { id: true, isCurrent: true } },
        },
      },
      guardians: {
        select: {
          guardianId: true,
          guardian: {
            select: { userLink: { select: { preferredLocale: true } } },
          },
        },
      },
    },
  });
  if (!student) return { status: "unknown" };

  // A card is signed for one school year.
  if (card) {
    const signed = student.enrollments.find((e) => card.isFor(e.schoolYear.id));
    if (!signed) return { status: "unknown" };
    if (!signed.schoolYear.isCurrent) return { status: "expired" };
  }
  const enrollment = student.enrollments.find(
    (e) => e.schoolYear.isCurrent && ENROLLED.includes(e.status)
  );
  if (!enrollment) return { status: "left" };
  const className = enrollment.class.name;
  const person = toGateStudent(student, className);
  if (!card && !request.confirmed) return { status: "check", student: person };

  const now = new Date();
  const delay = request.at ? now.getTime() - request.at.getTime() : 0;
  const arrivedAt =
    request.at && delay > 0 && delay < MAX_DELAY_MS ? request.at : now;
  const day = schoolDay(arrivedAt);
  const date = new Date(day);
  const content = (locale: AppLocale) =>
    arrivalTemplate(locale, {
      studentName: person.name,
      className,
      date: day,
      time: schoolTime(arrivedAt),
    });

  let status: "arrived" | "already" = "arrived";
  try {
    await prisma.$transaction([
      // One per student and day: the second passage stops here.
      prisma.gateArrival.create({
        data: {
          studentId: student.id,
          date,
          arrivedAt,
          byCard: card !== null,
          recordedById: profile.id,
        },
      }),
      prisma.notification.createMany({
        data: student.guardians.map(({ guardianId, guardian }) => {
          const { subject, body } = content(
            toLocale(guardian.userLink?.preferredLocale)
          );
          return {
            establishmentId,
            event: "presence_recorded" as const,
            channel: "app" as const,
            guardianId,
            studentId: student.id,
            subject,
            body,
            status: "sent" as const,
            sentAt: now,
          };
        }),
      }),
    ]);
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    status = "already";
  }

  if (status === "arrived") {
    // Only on phones: an e-mail or an SMS per student per day would be costly.
    after(() =>
      notifyStudentGuardians(
        establishmentId,
        student.id,
        "presence_recorded",
        content,
        { pushOnly: true, inBell: true }
      )
    );
  }

  const [kept, start, total] = await Promise.all([
    status === "already"
      ? prisma.gateArrival.findUnique({
          where: { studentId_date: { studentId: student.id, date } },
          select: { arrivedAt: true },
        })
      : null,
    firstLesson(enrollment.classId, day),
    countArrivals(establishmentId, day),
  ]);
  const time = schoolTime(kept?.arrivedAt ?? arrivedAt);
  return { status, student: person, time, late: isLate(time, start), total };
}

export function countArrivals(establishmentId: string, date: string) {
  return prisma.gateArrival.count({
    where: { date: new Date(date), student: { establishmentId } },
  });
}

/** What the screen of the gate starts with. */
export async function getGateDay(establishmentId: string, take: number) {
  const today = schoolToday();
  const thisYear = {
    schoolYear: { isCurrent: true },
    status: { in: ["active" as const, "repeating" as const] },
  };
  const [total, expected, latest] = await Promise.all([
    countArrivals(establishmentId, today),
    prisma.enrollment.count({
      where: { ...thisYear, student: { establishmentId } },
    }),
    prisma.gateArrival.findMany({
      where: { date: new Date(today), student: { establishmentId } },
      select: {
        arrivedAt: true,
        student: {
          select: {
            ...studentFields,
            enrollments: {
              where: thisYear,
              select: { classId: true, class: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { arrivedAt: "desc" },
      take,
    }),
  ]);
  const passages = await Promise.all(
    latest.map(async ({ arrivedAt, student }): Promise<GatePassage> => {
      const enrollment = student.enrollments[0];
      const time = schoolTime(arrivedAt);
      return {
        student: toGateStudent(student, enrollment?.class.name ?? ""),
        time,
        late: isLate(
          time,
          enrollment ? await firstLesson(enrollment.classId, today) : null
        ),
      };
    })
  );
  return { total, expected, passages };
}
