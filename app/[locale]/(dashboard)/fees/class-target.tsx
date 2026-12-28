"use client";

import { useTranslations } from "next-intl";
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
import type { ClassTarget } from "@/lib/validation/fees";

export const EVERY_CLASS = "all";

/** What the choice below stands for, as the actions expect it. */
export const toTarget = (choice: string): ClassTarget => {
  const [kind, value] = [choice.slice(0, 2), choice.slice(2)];
  if (kind === "s:") return { series: value };
  if (kind === "c:") return { class_id: value };
  return {};
};

/** All the classes, those of a series, or one. */
export function ClassTargetField({
  id,
  classes,
  series,
  value,
  onChange,
}: {
  id: string;
  classes: { id: string; name: string }[];
  series: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("fees");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t("target")}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EVERY_CLASS}>{t("allClasses")}</SelectItem>
          {series.length > 0 && (
            <SelectGroup>
              <SelectLabel>{t("bySeries")}</SelectLabel>
              {series.map((name) => (
                <SelectItem key={name} value={`s:${name}`}>
                  {t("series", { name })}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          <SelectGroup>
            <SelectLabel>{t("classFees")}</SelectLabel>
            {classes.map((c) => (
              <SelectItem key={c.id} value={`c:${c.id}`}>
                {c.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
