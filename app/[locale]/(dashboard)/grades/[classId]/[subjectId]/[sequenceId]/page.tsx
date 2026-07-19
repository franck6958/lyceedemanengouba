import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { GradeEntryGrid } from "./grade-entry-grid";

export default async function GradeEntryPage({
  params,
}: {
  params: Promise<{ classId: string; subjectId: string; sequenceId: string }>;
}) {
  const { classId, subjectId, sequenceId } = await params;
  const profile = await requireRole("super_admin", "direction", "enseignant");

  const [klass, subject, sequence] = await Promise.all([
    prisma.class.findFirst({
      where: { id: classId, establishmentId: profile.establishmentId },
    }),
    prisma.subject.findFirst({
      where: { id: subjectId, establishmentId: profile.establishmentId },
    }),
    prisma.sequence.findUnique({
      where: { id: sequenceId },
      include: { term: true },
    }),
  ]);

  if (!klass || !subject || !sequence) notFound();

  if (profile.role === "enseignant") {
    const assignment = await prisma.staffAssignment.findFirst({
      where: { staffId: profile.staffId ?? "", classId, subjectId },
    });
    if (!assignment) notFound();
  }

  const [enrollments, grades] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, status: "active" },
      include: { student: true },
      orderBy: { student: { lastName: "asc" } },
    }),
    prisma.grade.findMany({ where: { classId, subjectId, sequenceId } }),
  ]);

  const scoreByStudent = new Map(
    grades.map((g) => [g.studentId, Number(g.score)])
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {klass.name} · {subject.nameFr}
        </CardTitle>
        <CardDescription>
          {sequence.term.name} · {sequence.name}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <GradeEntryGrid
          classId={classId}
          subjectId={subjectId}
          sequenceId={sequenceId}
          students={enrollments.map((e) => ({
            id: e.student.id,
            name: `${e.student.lastName} ${e.student.firstName}`,
            score: scoreByStudent.get(e.student.id) ?? null,
          }))}
        />
      </CardContent>
    </Card>
  );
}
