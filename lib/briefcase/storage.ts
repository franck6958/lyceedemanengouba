import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/*
 * Where the content of the courses and exams is kept. Nothing else reads or writes
 * StoredFile.data: to move the files out of the database, change this file.
 */

type Db = Prisma.TransactionClient;

export async function storeFile(
  db: Db,
  file: { establishmentId: string; mime: string; data: Uint8Array<ArrayBuffer> }
): Promise<string> {
  const { id } = await db.storedFile.create({
    data: { ...file, size: file.data.length },
    select: { id: true },
  });
  return id;
}

/** Bytes of all the files kept, those of the trash included. */
export async function storedBytes() {
  const { _sum } = await prisma.storedFile.aggregate({ _sum: { size: true } });
  return _sum.size ?? 0;
}

export async function readFile(id: string) {
  return prisma.storedFile.findUnique({
    where: { id },
    select: { mime: true, data: true },
  });
}

/**
 * Erases the files nothing refers to any more, not even the trash. A day old at
 * least: a course being sent is never in the way.
 */
export async function sweepFiles() {
  return prisma.$executeRaw`
    DELETE FROM "StoredFile" f
    WHERE f."createdAt" < (now() AT TIME ZONE 'UTC') - interval '1 day'
      AND NOT EXISTS (SELECT 1 FROM "CoursePage" p WHERE p."fileId" = f."id")
      AND NOT EXISTS (SELECT 1 FROM "Course" c WHERE c."fileId" = f."id")
      AND NOT EXISTS (SELECT 1 FROM "ExamPage" e WHERE e."fileId" = f."id")
      AND NOT EXISTS (
        SELECT 1 FROM "TrashRow" r
        WHERE r."table" IN ('CoursePage', 'Course', 'ExamPage') AND r."data" ->> 'fileId' = f."id"
      )`;
}
