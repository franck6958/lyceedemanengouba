"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Link } from "@/i18n/navigation";
import type {
  Student,
  Class as ClassRow,
  Section,
} from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import {
  studentSchema,
  updateStudentSchema,
  type StudentValues,
  type UpdateStudentValues,
} from "@/lib/validation/students";
import { createStudent, deleteStudent, updateStudent } from "./actions";

type StudentRow = Student & { classId: string | null };
type ClassWithSection = ClassRow & { section: Pick<Section, "code"> };

const PAGE_SIZE = 10;

function ClassRoster({
  classInfo,
  sectionLabel,
  roster,
  canManage,
  onEdit,
  onDelete,
}: {
  classInfo: ClassWithSection;
  sectionLabel: string;
  roster: StudentRow[];
  canManage: boolean;
  onEdit: (student: StudentRow) => void;
  onDelete: (studentId: string) => void;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(roster.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = roster.slice(start, start + PAGE_SIZE);
  const colSpan = canManage ? 5 : 4;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{classInfo.name}</h3>
          <Badge variant="outline">{sectionLabel}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {tCommon("results", { count: roster.length })}
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("matricule")}</TableHead>
            <TableHead>{t("lastName")}</TableHead>
            <TableHead>{t("firstName")}</TableHead>
            <TableHead>{t("dob")}</TableHead>
            {canManage && (
              <TableHead className="text-right">
                {tCommon("actions")}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageItems.length === 0 && (
            <TableEmpty colSpan={colSpan} icon={<Users />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {pageItems.map((student) => (
            <TableRow key={student.id}>
              <TableCell className="font-medium">
                <Link
                  href={`/students/${student.id}`}
                  className="hover:underline"
                >
                  {student.matricule}
                </Link>
              </TableCell>
              <TableCell>{student.lastName}</TableCell>
              <TableCell>{student.firstName}</TableCell>
              <TableCell>{formatDate(student.dob)}</TableCell>
              {canManage && (
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={tCommon("edit")}
                      onClick={() => onEdit(student)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={tCommon("delete")}
                      onClick={() => onDelete(student.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {tCommon("pageOf", { page: safePage, total: totalPages })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              <ChevronLeft className="size-4" />
              {tCommon("previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
            >
              {tCommon("next")}
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function EditStudentDialog({
  student,
  frClasses,
  enClasses,
  onClose,
}: {
  student: StudentRow;
  frClasses: ClassWithSection[];
  enClasses: ClassWithSection[];
  onClose: () => void;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const [isPending, startTransition] = useTransition();

  const initialGender =
    student.gender === "M" || student.gender === "F"
      ? student.gender
      : undefined;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<UpdateStudentValues>({
    resolver: zodResolver(updateStudentSchema),
    defaultValues: {
      id: student.id,
      matricule: student.matricule,
      first_name: student.firstName,
      last_name: student.lastName,
      dob: student.dob
        ? new Date(student.dob).toISOString().slice(0, 10)
        : undefined,
      pob: student.pob ?? undefined,
      gender: initialGender,
      address: student.address ?? undefined,
      class_id: student.classId ?? "",
    },
  });

  const onSubmit = (values: UpdateStudentValues) => {
    startTransition(async () => {
      const result = await updateStudent(values);
      if (result?.error) {
        toast.error(t("actionError"));
      } else {
        toast.success(tCommon("save"));
        onClose();
      }
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tCommon("edit")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-matricule">{t("matricule")}</Label>
            <Input id="edit-matricule" {...register("matricule")} />
            {errors.matricule && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-first_name">{t("firstName")}</Label>
              <Input id="edit-first_name" {...register("first_name")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-last_name">{t("lastName")}</Label>
              <Input id="edit-last_name" {...register("last_name")} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-dob">{t("dob")}</Label>
              <Input id="edit-dob" type="date" {...register("dob")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-pob">{t("pob")}</Label>
              <Input id="edit-pob" {...register("pob")} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{t("gender")}</Label>
            <Select
              defaultValue={initialGender}
              onValueChange={(value) =>
                setValue("gender", value as "M" | "F")
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="M">{t("genderM")}</SelectItem>
                <SelectItem value="F">{t("genderF")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{t("class")}</Label>
            <Select
              defaultValue={student.classId ?? undefined}
              onValueChange={(value) => setValue("class_id", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {frClasses.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>{tSections("FR")}</SelectLabel>
                    {frClasses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
                {enClasses.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>{tSections("EN")}</SelectLabel>
                    {enClasses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
            {errors.class_id && (
              <p className="text-sm text-destructive">
                {tCommon("requiredField")}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StudentsManager({
  students,
  classes,
  canManage,
  hasCurrentSchoolYear,
}: {
  students: StudentRow[];
  classes: ClassWithSection[];
  canManage: boolean;
  hasCurrentSchoolYear: boolean;
}) {
  const t = useTranslations("students");
  const tCommon = useTranslations("common");
  const tSections = useTranslations("sections");
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const countByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      if (!s.classId) continue;
      map.set(s.classId, (map.get(s.classId) ?? 0) + 1);
    }
    return map;
  }, [students]);

  const frClasses = useMemo(
    () => classes.filter((c) => c.section.code === "FR"),
    [classes]
  );
  const enClasses = useMemo(
    () => classes.filter((c) => c.section.code === "EN"),
    [classes]
  );

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.matricule.toLowerCase().includes(q) ||
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q)
    );
  }, [students, query]);

  const rosters = useMemo(() => {
    const classesToShow =
      classFilter === "all"
        ? [...frClasses, ...enClasses]
        : classes.filter((c) => c.id === classFilter);
    const isSearching = query.trim() !== "";
    return classesToShow
      .map((classInfo) => ({
        classInfo,
        roster: searched.filter((s) => s.classId === classInfo.id),
      }))
      .filter(({ roster }) => !isSearching || roster.length > 0);
  }, [classFilter, frClasses, enClasses, classes, searched, query]);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StudentValues>({ resolver: zodResolver(studentSchema) });

  const onSubmit = (values: StudentValues) => {
    startTransition(async () => {
      const result = await createStudent(values);
      if (result?.error === "no_current_school_year") {
        toast.error("Définissez une année scolaire courante d'abord.");
      } else if (result?.error) {
        toast.error(tCommon("requiredField"));
      } else {
        toast.success(tCommon("save"));
        reset();
        setOpen(false);
      }
    });
  };

  const handleDelete = async (studentId: string) => {
    const ok = await confirm({
      title: tCommon("deleteTitle"),
      description: tCommon("deleteDescription"),
      confirmLabel: tCommon("delete"),
      destructive: true,
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deleteStudent(studentId);
      if (result?.error) {
        toast.error(t("actionError"));
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder={tCommon("search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder={t("class")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {t("allClasses")} ({students.length})
              </SelectItem>
              {frClasses.length > 0 && (
                <SelectGroup>
                  <SelectLabel>{tSections("FR")}</SelectLabel>
                  {frClasses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({countByClass.get(c.id) ?? 0})
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
              {enClasses.length > 0 && (
                <SelectGroup>
                  <SelectLabel>{tSections("EN")}</SelectLabel>
                  {enClasses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({countByClass.get(c.id) ?? 0})
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </div>
        {canManage && hasCurrentSchoolYear && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="size-4" />
                {t("new")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("new")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="matricule">{t("matricule")}</Label>
                  <Input id="matricule" {...register("matricule")} />
                  {errors.matricule && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="first_name">{t("firstName")}</Label>
                    <Input id="first_name" {...register("first_name")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="last_name">{t("lastName")}</Label>
                    <Input id="last_name" {...register("last_name")} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="dob">{t("dob")}</Label>
                    <Input id="dob" type="date" {...register("dob")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="pob">{t("pob")}</Label>
                    <Input id="pob" {...register("pob")} />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t("gender")}</Label>
                  <Select
                    onValueChange={(value) =>
                      setValue("gender", value as "M" | "F")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="M">{t("genderM")}</SelectItem>
                      <SelectItem value="F">{t("genderF")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{t("class")}</Label>
                  <Select
                    onValueChange={(value) => setValue("class_id", value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {frClasses.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>{tSections("FR")}</SelectLabel>
                          {frClasses.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                      {enClasses.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>{tSections("EN")}</SelectLabel>
                          {enClasses.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>
                  {errors.class_id && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isPending}>
                    {tCommon("save")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      {!hasCurrentSchoolYear && (
        <p className="text-sm text-muted-foreground">
          Définissez une année scolaire courante dans Administration &gt;
          Établissement pour inscrire des élèves.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {tCommon("results", { count: searched.length })}
      </p>

      {rosters.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card py-16 text-muted-foreground shadow-sm">
          <Users className="size-8 opacity-40" />
          <p className="text-sm">{tCommon("noResults")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {rosters.map(({ classInfo, roster }) => (
            <ClassRoster
              key={classInfo.id}
              classInfo={classInfo}
              sectionLabel={tSections(classInfo.section.code)}
              roster={roster}
              canManage={canManage}
              onEdit={setEditingStudent}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {editingStudent && (
        <EditStudentDialog
          key={editingStudent.id}
          student={editingStudent}
          frClasses={frClasses}
          enClasses={enClasses}
          onClose={() => setEditingStudent(null)}
        />
      )}
    </div>
  );
}
