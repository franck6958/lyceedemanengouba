"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  Class as ClassRow,
  SchoolYear as SchoolYearRow,
  Enrollment,
} from "@/lib/generated/prisma/client";
import { updateEnrollmentStatus } from "../actions";

type EnrollmentRow = Enrollment & {
  class: ClassRow;
  schoolYear: SchoolYearRow;
};

const STATUSES = ["active", "transferred", "withdrawn", "repeating"] as const;

export function EnrollmentHistory({
  enrollments,
  canManage,
}: {
  enrollments: EnrollmentRow[];
  canManage: boolean;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const [isPending, startTransition] = useTransition();

  const handleChange = (enrollmentId: string, status: string) => {
    startTransition(async () => {
      const result = await updateEnrollmentStatus({
        enrollment_id: enrollmentId,
        status: status as (typeof STATUSES)[number],
      });
      if (result?.error) toast.error(result.error);
    });
  };

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("class")}</TableHead>
          <TableHead>Année</TableHead>
          <TableHead>{t("enrollmentStatus")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {enrollments.length === 0 && (
          <TableRow>
            <TableCell colSpan={3} className="text-center text-muted-foreground">
              {tCommon("noResults")}
            </TableCell>
          </TableRow>
        )}
        {enrollments.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="font-medium">{e.class.name}</TableCell>
            <TableCell>{e.schoolYear.label}</TableCell>
            <TableCell>
              {canManage ? (
                <Select
                  defaultValue={e.status}
                  disabled={isPending}
                  onValueChange={(value) => handleChange(e.id, value)}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {t(`status.${status}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                t(`status.${e.status}`)
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
