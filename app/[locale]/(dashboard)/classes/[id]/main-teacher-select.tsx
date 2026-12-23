"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { setMainTeacher } from "../actions";

const NONE = "none";

export function MainTeacherSelect({
  classId,
  mainTeacherId,
  staff,
}: {
  classId: string;
  mainTeacherId: string | null;
  staff: { id: string; name: string }[];
}) {
  const t = useTranslations("classes");
  const [isPending, startTransition] = useTransition();

  const save = (value: string) =>
    startTransition(async () => {
      const result = await setMainTeacher(
        classId,
        value === NONE ? null : value
      );
      if (result?.error) toast.error(t("mainTeacherError"));
      else toast.success(t("mainTeacherSaved"));
    });

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="main-teacher">{t("mainTeacher")}</Label>
      <Select
        value={mainTeacherId ?? NONE}
        onValueChange={save}
        disabled={isPending}
      >
        <SelectTrigger id="main-teacher" className="w-64 max-w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t("noMainTeacher")}</SelectItem>
          {staff.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
