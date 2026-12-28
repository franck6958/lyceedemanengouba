"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TimetableGrid, type GridLesson } from "@/components/timetable-grid";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useAttempt } from "@/components/use-attempt";
import { createLesson, deleteLesson } from "../../actions";

type Option = { id: string; name: string };
type Teacher = Option & {
  position: string;
  /** Subjects taught in this class, then in the whole school. */
  here: string[];
  subjects: string[];
};
const NO_TEACHER = "none";

export function ClassTimetableManager({
  classId,
  lessons,
  subjects,
  teachers,
  rooms,
  holidays,
  canManage,
}: {
  classId: string;
  lessons: GridLesson[];
  subjects: Option[];
  teachers: Teacher[];
  /** The rooms with a code on the wall, proposed as one types. */
  rooms: string[];
  holidays: { start: string; end: string }[];
  canManage: boolean;
}) {
  const t = useTranslations("timetable");
  const confirm = useConfirm();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const [day, setDay] = useState("1");
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("09:00");
  const [subjectId, setSubjectId] = useState("");
  const [staffId, setStaffId] = useState(NO_TEACHER);
  const [room, setRoom] = useState("");

  const dayLabels = [
    t("days.mon"),
    t("days.tue"),
    t("days.wed"),
    t("days.thu"),
    t("days.fri"),
    t("days.sat"),
  ];

  // The most likely ones first: of this class, then of this subject.
  const ofClass = teachers.filter((s) => s.here.includes(subjectId));
  const ofSubject = teachers.filter(
    (s) => !ofClass.includes(s) && s.subjects.includes(subjectId)
  );
  const groups = [
    { label: t("teachersOfClass"), list: ofClass },
    { label: t("teachersOfSubject"), list: ofSubject },
    {
      label: t("otherStaff"),
      list: teachers.filter((s) => !ofClass.includes(s) && !ofSubject.includes(s)),
    },
  ].filter(({ list }) => list.length > 0);
  const chosen = teachers.find((s) => s.id === staffId);
  const subject = subjects.find((s) => s.id === subjectId);

  const chooseSubject = (id: string) => {
    setSubjectId(id);
    // Only one teacher has it in this class: no need to look for them.
    const own = teachers.filter((s) => s.here.includes(id));
    setStaffId(own.length === 1 ? own[0].id : NO_TEACHER);
  };

  const submit = () => {
    startTransition(async () => {
      const res = await attempt(createLesson({
        class_id: classId,
        subject_id: subjectId,
        staff_id: staffId === NO_TEACHER ? undefined : staffId,
        day_of_week: Number(day),
        start_time: start,
        end_time: end,
        room: room.trim() || undefined,
      }));
      if (res === null) return;
      if (res?.error === "conflict" && res.conflict) {
        toast.error(t(`conflict.${res.conflict}`));
        return;
      }
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("added"));
      setOpen(false);
      setSubjectId("");
      setStaffId(NO_TEACHER);
      setRoom("");
      router.refresh();
    });
  };

  const remove = async (id: string) => {
    const ok = await confirm({
      title: t("confirmDelete"),
      description: t("deleteText"),
      confirmLabel: t("delete"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await attempt(deleteLesson(id));
      if (res === null) return;
      if (res?.error) {
        toast.error(t("error"));
        return;
      }
      toast.success(t("deleted"));
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div className="flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={subjects.length === 0}>
                <Plus className="size-4" />
                {t("addLesson")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("addLesson")}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label>{t("day")}</Label>
                  <Select value={day} onValueChange={setDay}>
                    <SelectTrigger aria-label={t("day")} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {dayLabels.map((label, i) => (
                        <SelectItem key={i} value={String(i + 1)}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-3">
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Label htmlFor="start">{t("start")}</Label>
                    <Input
                      id="start"
                      type="time"
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Label htmlFor="end">{t("end")}</Label>
                    <Input
                      id="end"
                      type="time"
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t("subject")}</Label>
                  <Select value={subjectId} onValueChange={chooseSubject}>
                    <SelectTrigger aria-label={t("subject")} className="w-full">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {subjects.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t("teacher")}</Label>
                  <Select value={staffId} onValueChange={setStaffId}>
                    <SelectTrigger aria-label={t("teacher")} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_TEACHER}>{t("noTeacher")}</SelectItem>
                      {groups.map(({ label, list }) => (
                        <SelectGroup key={label}>
                          <SelectLabel>{label}</SelectLabel>
                          {list.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.position ? `${s.name} · ${s.position}` : s.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                  {chosen && subject && !chosen.here.includes(subject.id) && (
                    <p className="text-xs text-muted-foreground">
                      {t("willAssign", { name: chosen.name, subject: subject.name })}
                    </p>
                  )}
                  {teachers.length === 0 && (
                    <p className="text-xs text-muted-foreground">{t("noTeachers")}</p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="room">{t("room")}</Label>
                  <Input
                    id="room"
                    list="rooms"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                  />
                  <datalist id="rooms">
                    {rooms.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={isPending || !subjectId || start >= end}
                  onClick={submit}
                >
                  {t("add")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}

      <TimetableGrid
        lessons={lessons}
        dayLabels={dayLabels}
        emptyLabel={t("empty")}
        holidays={holidays}
        onDelete={canManage ? remove : undefined}
      />
    </div>
  );
}
