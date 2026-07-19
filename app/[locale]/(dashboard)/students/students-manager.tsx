"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Search, Users } from "lucide-react";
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
import { Link } from "@/i18n/navigation";
import type {
  Student,
  Class as ClassRow,
  Section,
} from "@/lib/generated/prisma/client";
import { formatDate } from "@/lib/format";
import { studentSchema, type StudentValues } from "@/lib/validation/students";
import { createStudent } from "./actions";

type StudentRow = Student & { classId: string | null };
type ClassWithSection = ClassRow & { section: Pick<Section, "code"> };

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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [isPending, startTransition] = useTransition();

  const countByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      if (!s.classId) continue;
      map.set(s.classId, (map.get(s.classId) ?? 0) + 1);
    }
    return map;
  }, [students]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classes) map.set(c.id, c.name);
    return map;
  }, [classes]);

  const frClasses = useMemo(
    () => classes.filter((c) => c.section.code === "FR"),
    [classes]
  );
  const enClasses = useMemo(
    () => classes.filter((c) => c.section.code === "EN"),
    [classes]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== "all" && s.classId !== classFilter) return false;
      if (!q) return true;
      return (
        s.matricule.toLowerCase().includes(q) ||
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q)
      );
    });
  }, [students, query, classFilter]);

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

  return (
    <div className="flex flex-col gap-4">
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
        {tCommon("results", { count: filtered.length })}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("matricule")}</TableHead>
            <TableHead>{t("lastName")}</TableHead>
            <TableHead>{t("firstName")}</TableHead>
            <TableHead>{t("class")}</TableHead>
            <TableHead>{t("dob")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 && (
            <TableEmpty colSpan={5} icon={<Users />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {filtered.map((student) => (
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
              <TableCell>
                {student.classId ? (
                  <Badge variant="outline">
                    {classNameById.get(student.classId) ?? "—"}
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>{formatDate(student.dob)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
