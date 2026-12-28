"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireActionProfile } from "@/lib/auth/session";
import {
  createCourse,
  finishCourse,
  ownsBriefcase,
  pickCourse,
  updateCourse,
} from "@/lib/briefcase/service";
import { trashCourse } from "@/lib/trash";
import {
  courseKindSchema,
  type CourseValues,
  courseValuesSchema,
  type PickValues,
  pickSchema,
} from "@/lib/validation/briefcase";

async function teacher() {
  const profile = await requireActionProfile("enseignant");
  return ownsBriefcase(profile) ? profile : null;
}
const INVALID = { error: "invalid" as const };

/** Opens a course; the device then sends its pages one by one. */
export async function openCourse(kind: unknown, values: CourseValues) {
  const profile = await teacher();
  const parsedKind = courseKindSchema.safeParse(kind);
  const parsed = courseValuesSchema.safeParse(values);
  if (!profile || !parsedKind.success || !parsed.success) return INVALID;
  return createCourse(profile, parsedKind.data, parsed.data);
}

export async function closeCourse(id: string, pages: number) {
  const profile = await teacher();
  if (!profile) return INVALID;
  const result = await finishCourse(profile, String(id), Number(pages));
  if ("ok" in result) {
    await logAudit(profile, "create", "course", String(id), {});
    revalidatePath("/", "layout");
  }
  return result;
}

export async function saveCourse(id: string, values: CourseValues) {
  const profile = await teacher();
  const parsed = courseValuesSchema.safeParse(values);
  if (!profile || !parsed.success) return INVALID;
  const result = await updateCourse(profile, String(id), parsed.data);
  if ("ok" in result) revalidatePath("/", "layout");
  return result;
}

export async function chooseCourse(values: PickValues) {
  const profile = await teacher();
  const parsed = pickSchema.safeParse(values);
  if (!profile || !parsed.success) return INVALID;
  const result = await pickCourse(profile, parsed.data);
  if ("ok" in result) revalidatePath("/", "layout");
  return result;
}

/** To the trash: it can come back for 30 days. */
export async function deleteCourse(id: string) {
  const profile = await teacher();
  if (!profile || !(await trashCourse(profile, String(id)))) {
    return { error: "gone" as const };
  }
  await logAudit(profile, "delete", "course", String(id), {});
  revalidatePath("/", "layout");
  return { ok: true as const };
}
