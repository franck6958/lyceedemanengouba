import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { tick } from "@/lib/teacher-attendance/tick";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * To be called every minute by a scheduler, with the header
 * "Authorization: Bearer CRON_SECRET". It only does what is due, once.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 401 });
  }
  const schools = await prisma.teacherAttendanceSettings.findMany({
    where: { mode: { not: "off" } },
    select: { establishmentId: true },
  });
  for (const { establishmentId } of schools) await tick(establishmentId);
  return NextResponse.json({ ok: true });
}
