"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";
import { saveCourse } from "@/app/[locale]/(dashboard)/briefcase/actions";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import type { FilingOptions } from "@/lib/briefcase/types";
import type { CourseValues } from "@/lib/validation/briefcase";
import { FilingForm } from "./filing-form";
import { ScreenFrame } from "./ui";

export function EditCourse({
  id,
  initial,
  options,
}: {
  id: string;
  initial: CourseValues;
  options: FilingOptions;
}) {
  const t = useTranslations("briefcase");
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [titleMissing, setTitleMissing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const save = () => {
    setTitleMissing(!values.title.trim());
    if (!values.title.trim()) return;
    startTransition(async () => {
      const result = await saveCourse(id, values).catch(() => ({
        error: "failed" as const,
      }));
      if ("error" in result) {
        toast.error(t(`errors.${result.error}`));
        return;
      }
      toast.success(t("saved"));
      router.push("/briefcase");
    });
  };
  return (
    <ScreenFrame
      title={t("edit")}
      back="/briefcase"
      footer={
        <Button type="button" size="lg" className="w-full" disabled={isPending} onClick={save}>
          {isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
          {t("save")}
        </Button>
      }
    >
      <FilingForm
        options={options}
        values={values}
        onChange={setValues}
        titleMissing={titleMissing && !values.title.trim()}
      />
    </ScreenFrame>
  );
}
