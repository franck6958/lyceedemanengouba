"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";
import { useRouter, usePathname } from "@/i18n/navigation";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SwitcherStudent = { id: string; firstName: string; lastName: string };

export function ChildSwitcher({
  students,
  activeId,
}: {
  students: SwitcherStudent[];
  activeId: string;
}) {
  const t = useTranslations("portal");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  // Nothing to switch when a student sees only themselves / a single child.
  if (students.length <= 1) return null;

  return (
    <div className="flex items-center gap-2">
      {isPending && (
        <LoaderCircle aria-hidden className="size-4 animate-spin text-primary" />
      )}
      <Label className="text-muted-foreground">{t("child")}</Label>
      <Select
        value={activeId}
        disabled={isPending}
        onValueChange={(id) =>
          startTransition(() => router.replace(`${pathname}?child=${id}`))
        }
      >
        <SelectTrigger className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {students.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.lastName} {s.firstName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
