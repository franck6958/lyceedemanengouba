"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { saveGrades } from "../../../actions";

type StudentRow = { id: string; name: string; score: number | null };

export function GradeEntryGrid({
  classId,
  subjectId,
  sequenceId,
  students,
}: {
  classId: string;
  subjectId: string;
  sequenceId: string;
  students: StudentRow[];
}) {
  const [scores, setScores] = useState<Record<string, string>>(
    Object.fromEntries(students.map((s) => [s.id, s.score?.toString() ?? ""]))
  );
  const [isPending, startTransition] = useTransition();

  const handleSave = () => {
    startTransition(async () => {
      const grades = students.map((s) => {
        const raw = scores[s.id];
        const score = raw === "" || raw === undefined ? null : Number(raw);
        return {
          student_id: s.id,
          score: score === null || Number.isNaN(score) ? null : score,
        };
      });
      const result = await saveGrades({
        class_id: classId,
        subject_id: subjectId,
        sequence_id: sequenceId,
        grades,
      });
      if (result?.error) toast.error(result.error);
      else toast.success("Notes enregistrées.");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Élève</TableHead>
            <TableHead className="w-32">Note /20</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.length === 0 && (
            <TableRow>
              <TableCell colSpan={2} className="text-center text-muted-foreground">
                Aucun élève inscrit dans cette classe.
              </TableCell>
            </TableRow>
          )}
          {students.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-medium">{s.name}</TableCell>
              <TableCell>
                <Input
                  type="number"
                  min={0}
                  max={20}
                  step="0.25"
                  value={scores[s.id] ?? ""}
                  onChange={(e) =>
                    setScores((prev) => ({ ...prev, [s.id]: e.target.value }))
                  }
                  className="w-24"
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div>
        <Button onClick={handleSave} disabled={isPending || students.length === 0}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}
