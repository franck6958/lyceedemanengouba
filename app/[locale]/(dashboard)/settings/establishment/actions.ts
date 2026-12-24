"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  establishmentSchema,
  holidaySchema,
  schoolYearSchema,
  sectionSchema,
  type EstablishmentValues,
  type HolidayValues,
  type SchoolYearValues,
  type SectionValues,
} from "@/lib/validation/settings";

export async function updateEstablishment(values: EstablishmentValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = establishmentSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  await prisma.establishment.update({
    where: { id: profile.establishmentId },
    data: {
      name: parsed.data.name,
      address: parsed.data.address || null,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      bulletinHeader: parsed.data.bulletinHeader || null,
      bulletinFooter: parsed.data.bulletinFooter || null,
    },
  });

  await logAudit(profile, "update", "establishment", profile.establishmentId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Creates a school year, or changes it when an id is given. */
export async function saveSchoolYear(
  id: string | null,
  values: SchoolYearValues
) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = schoolYearSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { establishmentId } = profile;
  const data = {
    label: parsed.data.label,
    startDate: new Date(parsed.data.start_date),
    endDate: new Date(parsed.data.end_date),
  };
  let entityId = id;
  if (id) {
    const { count } = await prisma.schoolYear.updateMany({
      where: { id, establishmentId },
      data,
    });
    if (count === 0) return { error: "not_found" as const };
  } else {
    const schoolYear = await prisma.schoolYear.create({
      data: { ...data, establishmentId },
    });
    entityId = schoolYear.id;
  }

  await logAudit(
    profile,
    id ? "update" : "create",
    "school_year",
    entityId!,
    id ? parsed.data : undefined
  );
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function setCurrentSchoolYear(schoolYearId: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);

  try {
    await prisma.$transaction([
      prisma.schoolYear.updateMany({
        where: { establishmentId: profile.establishmentId, isCurrent: true },
        data: { isCurrent: false },
      }),
      prisma.schoolYear.updateMany({
        where: { id: schoolYearId, establishmentId: profile.establishmentId },
        data: { isCurrent: true },
      }),
    ]);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "unknown" };
  }

  await logAudit(profile, "set_current", "school_year", schoolYearId);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Creates a holiday, or changes it when an id is given. */
export async function saveHoliday(id: string | null, values: HolidayValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = holidaySchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { establishmentId } = profile;
  const data = {
    name: parsed.data.name,
    nameEn: parsed.data.name_en || null,
    startDate: new Date(parsed.data.start_date),
    endDate: new Date(parsed.data.end_date),
  };
  let entityId = id;
  if (id) {
    const { count } = await prisma.holiday.updateMany({
      where: { id, establishmentId },
      data,
    });
    if (count === 0) return { error: "not_found" as const };
  } else {
    const holiday = await prisma.holiday.create({
      data: { ...data, establishmentId },
    });
    entityId = holiday.id;
  }

  await logAudit(profile, id ? "update" : "create", "holiday", entityId!);
  revalidatePath("/", "layout");
  return { success: true as const };
}

/** Adds several holidays at once, skipping the days already covered. */
export async function addHolidays(values: HolidayValues[]) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = holidaySchema.array().min(1).max(30).safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const { establishmentId } = profile;
  const existing = await prisma.holiday.findMany({
    where: { establishmentId },
    select: { startDate: true, endDate: true },
  });
  const data = parsed.data
    .map((h) => ({
      establishmentId,
      name: h.name,
      nameEn: h.name_en || null,
      startDate: new Date(h.start_date),
      endDate: new Date(h.end_date),
    }))
    .filter(
      (h) =>
        !existing.some(
          (e) => e.startDate <= h.startDate && e.endDate >= h.endDate
        )
    );
  const { count } = await prisma.holiday.createMany({ data });

  await logAudit(profile, "create", "holiday", undefined, { count });
  revalidatePath("/", "layout");
  return { success: true as const, count };
}

export async function deleteHoliday(id: string) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const { count } = await prisma.holiday.deleteMany({
    where: { id, establishmentId: profile.establishmentId },
  });
  if (count === 0) return { error: "not_found" as const };

  await logAudit(profile, "delete", "holiday", id);
  revalidatePath("/", "layout");
  return { success: true as const };
}

export async function createSection(values: SectionValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = sectionSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const section = await prisma.section.create({
    data: {
      establishmentId: profile.establishmentId,
      code: parsed.data.code,
      nameFr: parsed.data.name_fr,
      nameEn: parsed.data.name_en,
    },
  });

  await logAudit(profile, "create", "section", section.id);
  revalidatePath("/", "layout");
  return { success: true as const };
}
