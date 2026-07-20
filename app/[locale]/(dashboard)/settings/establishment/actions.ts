"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionProfile, ADMIN_ROLES } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import {
  establishmentSchema,
  schoolYearSchema,
  sectionSchema,
  type EstablishmentValues,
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

export async function createSchoolYear(values: SchoolYearValues) {
  const profile = await requireActionProfile(...ADMIN_ROLES);
  const parsed = schoolYearSchema.safeParse(values);
  if (!parsed.success) return { error: "invalid" as const };

  const schoolYear = await prisma.schoolYear.create({
    data: {
      establishmentId: profile.establishmentId,
      label: parsed.data.label,
      startDate: new Date(parsed.data.start_date),
      endDate: new Date(parsed.data.end_date),
    },
  });

  await logAudit(profile, "create", "school_year", schoolYear.id);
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
