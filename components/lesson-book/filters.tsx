"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Field, Select } from "./ui";

type Choice = { id: string; name: string };

/** Filters kept in the address: a view can be shared or printed. */
export function BookFilters({
  classes,
  subjects,
  teachers,
  pairs,
  sequences,
  needsClass = false,
}: {
  classes?: Choice[];
  subjects?: Choice[];
  teachers?: Choice[];
  /** Subjects taught in each class. */
  pairs?: { classId: string; subjectId: string }[];
  /** How many sequences the year has. */
  sequences?: number;
  /** A whole school at once would be unreadable. */
  needsClass?: boolean;
}) {
  const t = useTranslations("lessonBook");
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const inClass = (subjectId: string, classId: string | null) =>
    !classId ||
    !pairs ||
    pairs.some((p) => p.classId === classId && p.subjectId === subjectId);
  const shown = subjects?.filter((s) => inClass(s.id, params.get("class")));

  const lists: [string, string, Choice[] | undefined, string][] = [
    ["class", t("class"), classes, t("allClasses")],
    ["subject", t("subject"), shown, t("allSubjects")],
    ["teacher", t("teacher"), teachers, t("allTeachers")],
    [
      "sequence",
      t("fields.sequenceId"),
      sequences
        ? Array.from({ length: sequences }, (_, i) => ({
            id: String(i + 1),
            name: t("sequenceN", { n: i + 1 }),
          }))
        : undefined,
      t("wholeYear"),
    ],
  ];
  return (
    <div
      aria-busy={isPending}
      className="grid grid-cols-1 gap-3 rounded-2xl border bg-card p-4 shadow-sm min-[380px]:grid-cols-2 lg:grid-cols-4"
    >
      {lists.map(
        ([key, label, list, all]) =>
          list && (
            <Field key={key} label={label}>
              <Select
                value={params.get(key) ?? ""}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  if (e.target.value) next.set(key, e.target.value);
                  else next.delete(key);
                  // A subject the new class does not have would empty the page.
                  const subject = next.get("subject");
                  if (subject && !inClass(subject, next.get("class"))) {
                    next.delete("subject");
                  }
                  startTransition(() => router.push(`${pathname}?${next}`));
                }}
              >
                <option value="">
                  {key === "class" && needsClass ? t("choose") : all}
                </option>
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )
      )}
    </div>
  );
}
