"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { schoolToday } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { fillCivilities } from "@/lib/staff-civility";
import { deliver } from "@/lib/teacher-attendance/outbox";
import { getSettings } from "@/lib/teacher-attendance/planned";
import { DECIDERS, FOLLOWERS, sameRoom } from "@/lib/teacher-attendance/rules";
import {
  answer,
  approveCheckIn,
  changeLesson,
  decide,
  restoreLesson,
  withdraw,
} from "@/lib/teacher-attendance/service";
import {
  answerSchema,
  changeSchema,
  decisionSchema,
  followedSchema,
  lessonRefSchema,
  placeSchema,
  roomNameSchema,
  settingsSchema,
  type ChangeValues,
  type DecisionValues,
  type LessonRefValues,
  type PlaceValues,
  type SettingsValues,
} from "@/lib/validation/teacher-attendance";
import { civilitiesSchema, type CivilityValues } from "@/lib/validation/staff";

const INVALID = { error: "invalid" as const };
const OK = { ok: true as const };
const STAFF = [...FOLLOWERS, "enseignant" as const];

/** Sends the messages once the answer is given, and draws the pages again. */
function finish<T>({ answer, messages }: { answer: T; messages: string[] }): T {
  if (messages.length > 0) after(() => deliver(messages));
  revalidatePath("/", "layout");
  return answer;
}

export async function decideLesson(ref: LessonRefValues, values: DecisionValues) {
  const profile = await requireActionProfile(...FOLLOWERS);
  const lesson = lessonRefSchema.safeParse(ref);
  const decision = decisionSchema.safeParse(values);
  if (!lesson.success || !decision.success) return INVALID;
  return finish(await decide(profile, lesson.data, decision.data));
}

export async function approve(id: string) {
  const profile = await requireActionProfile(...FOLLOWERS);
  return finish({ answer: await approveCheckIn(profile, String(id)), messages: [] });
}

export async function changeOne(ref: LessonRefValues, values: ChangeValues) {
  const profile = await requireActionProfile(...FOLLOWERS);
  const lesson = lessonRefSchema.safeParse(ref);
  const change = changeSchema.safeParse(values);
  if (!lesson.success || !change.success) return INVALID;
  return finish(await changeLesson(profile, lesson.data, change.data));
}

export async function restoreOne(id: string) {
  const profile = await requireActionProfile(...FOLLOWERS);
  return finish({ answer: await restoreLesson(profile, String(id)), messages: [] });
}

export async function withdrawAnnouncement(id: string) {
  const profile = await requireActionProfile(...STAFF);
  return finish({ answer: await withdraw(profile, String(id)), messages: [] });
}

export async function answerExplanation(values: {
  id: string;
  accepted: boolean;
  reply?: string;
}) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = answerSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  return finish(await answer(profile, parsed.data.id, parsed.data));
}

// --- Settings ----------------------------------------------------------------

export async function saveRules(values: SettingsValues) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  const { establishmentId } = profile;
  const before = await getSettings(establishmentId);
  await prisma.teacherAttendanceSettings.update({
    where: { establishmentId },
    data: {
      ...parsed.data,
      // Lessons already started when it is turned on are left alone.
      ...(before.mode === "off" && parsed.data.mode !== "off"
        ? { since: new Date() }
        : {}),
    },
  });
  await logAudit(profile, "update", "teacher_attendance_settings", establishmentId, {
    ...parsed.data,
    from: before.mode,
  });
  return finish({ answer: OK, messages: [] });
}

/** Who is followed: a few teachers to try it, or everybody (empty). */
export async function saveFollowed(ids: string[]) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = followedSchema.safeParse(ids);
  if (!parsed.success) return INVALID;
  const { establishmentId } = profile;
  const wanted = [...new Set(parsed.data)];
  const known = await prisma.staff.count({
    where: { establishmentId, id: { in: wanted } },
  });
  // Never fall back on everybody because a record has gone.
  if (known !== wanted.length) return INVALID;
  await getSettings(establishmentId);
  await prisma.teacherAttendanceSettings.update({
    where: { establishmentId },
    // The lessons already missed by those just added are left alone.
    data: { followedIds: wanted, since: new Date() },
  });
  await logAudit(profile, "update", "teacher_attendance_settings", establishmentId, {
    followed: wanted.length,
  });
  return finish({ answer: OK, messages: [] });
}

/** M. or Mme, for the messages sent to the teachers. */
export async function saveCivilities(values: CivilityValues) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = civilitiesSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  await fillCivilities(profile, parsed.data);
  return finish({ answer: OK, messages: [] });
}

export async function savePlace(values: PlaceValues) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = placeSchema.safeParse(values);
  if (!parsed.success) return INVALID;
  const { establishmentId } = profile;
  await getSettings(establishmentId);
  await prisma.teacherAttendanceSettings.update({
    where: { establishmentId },
    data: parsed.data ?? { latitude: null, longitude: null },
  });
  await logAudit(profile, "update", "school_place", establishmentId, {
    ...(parsed.data ?? { latitude: null, longitude: null }),
  });
  return finish({ answer: OK, messages: [] });
}

export async function addRooms(names: string[]) {
  const profile = await requireActionProfile(...DECIDERS);
  const parsed = roomNameSchema.array().min(1).max(200).safeParse(names);
  if (!parsed.success) return INVALID;
  const { establishmentId } = profile;
  const rooms = await prisma.room.findMany({
    where: { establishmentId },
    select: { name: true },
  });
  const known = rooms.map((r) => r.name);
  const fresh = parsed.data.filter((name) => {
    if (known.some((k) => sameRoom(k, name))) return false;
    known.push(name);
    return true;
  });
  if (fresh.length === 0) return { error: "room_exists" as const };
  await prisma.room.createMany({
    data: fresh.map((name) => ({ establishmentId, name })),
    skipDuplicates: true,
  });
  await logAudit(profile, "create", "room", undefined, { names: fresh.join(", ") });
  return finish({ answer: OK, messages: [] });
}

/** The printed code no longer works: a new one has to be put on the wall. */
export async function renewRoom(id: string) {
  const profile = await requireActionProfile(...DECIDERS);
  const { count } = await prisma.room.updateMany({
    where: { id: String(id), establishmentId: profile.establishmentId },
    data: { codeVersion: { increment: 1 } },
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "renew_code", "room", id);
  return finish({ answer: OK, messages: [] });
}

export async function removeRoom(id: string) {
  const profile = await requireActionProfile(...DECIDERS);
  const { count } = await prisma.room.deleteMany({
    where: { id: String(id), establishmentId: profile.establishmentId },
  });
  if (count === 0) return { error: "not_found" as const };
  await logAudit(profile, "delete", "room", id);
  return finish({ answer: OK, messages: [] });
}

/** Phones of a teacher are forgotten: the next one used is trusted. */
export async function forgetDevices(staffId: string) {
  const profile = await requireActionProfile(...DECIDERS);
  await prisma.teacherDevice.deleteMany({
    where: { staffId, staff: { establishmentId: profile.establishmentId } },
  });
  await logAudit(profile, "forget_devices", "staff", staffId, { on: schoolToday() });
  return finish({ answer: OK, messages: [] });
}
