"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudentDialog } from "../student-dialog";
import type { ClassOption, StudentRow } from "../students-browser";

export function EditStudentButton({
  student,
  classes,
}: {
  student: StudentRow;
  classes: ClassOption[];
}) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="max-sm:flex-1" onClick={() => setOpen(true)}>
        <Pencil className="size-4" />
        {tCommon("edit")}
      </Button>
      {open && (
        <StudentDialog
          student={student}
          classes={classes}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
