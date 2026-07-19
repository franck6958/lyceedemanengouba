"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Option = { id: string; name: string };

export function TimetablePicker({
  classes,
  teachers,
}: {
  classes: Option[];
  teachers: Option[];
}) {
  const t = useTranslations("timetable");
  const router = useRouter();
  const [classId, setClassId] = useState("");
  const [staffId, setStaffId] = useState("");

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("byClass")}</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          disabled={!classId}
          onClick={() => router.push(`/timetable/class/${classId}`)}
        >
          {t("open")}
        </Button>
      </div>

      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>{t("byTeacher")}</Label>
          <Select value={staffId} onValueChange={setStaffId}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {teachers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          disabled={!staffId}
          onClick={() => router.push(`/timetable/teacher/${staffId}`)}
        >
          {t("open")}
        </Button>
      </div>
    </div>
  );
}
