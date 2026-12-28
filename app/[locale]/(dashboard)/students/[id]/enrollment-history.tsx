"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAttempt } from "@/components/use-attempt";
import type { EnrollmentStatusValues } from "@/lib/validation/students";
import { updateEnrollmentStatus } from "../actions";
import { Panel, PanelEmpty } from "./panel";

const STATUSES = ["active", "transferred", "withdrawn", "repeating"] as const;

export type EnrollmentItem = {
  id: string;
  className: string;
  year: string;
  status: EnrollmentStatusValues["status"];
};

export function EnrollmentHistory({
  enrollments,
  canManage,
}: {
  enrollments: EnrollmentItem[];
  canManage: boolean;
}) {
  const t = useTranslations("students");
  const tRecord = useTranslations("studentRecord");
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const change = (id: string, status: string) =>
    startTransition(async () => {
      const result = await attempt(updateEnrollmentStatus({
        enrollment_id: id,
        status: status as EnrollmentItem["status"],
      }));
      if (result === null) return;
      if (result?.error) toast.error(t("actionError"));
      else toast.success(tRecord("statusSaved"));
    });

  return (
    <Panel title={tRecord("schooling")}>
      {enrollments.length === 0 ? (
        <PanelEmpty>{tRecord("noSchooling")}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y">
          {enrollments.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="font-semibold wrap-break-word">{e.className}</p>
                <p className="text-sm text-muted-foreground">{e.year}</p>
              </div>
              {canManage ? (
                <Select
                  value={e.status}
                  disabled={isPending}
                  onValueChange={(value) => change(e.id, value)}
                >
                  <SelectTrigger
                    className="w-36"
                    aria-label={`${t("enrollmentStatus")} : ${e.className}, ${e.year}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {t(`status.${status}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant="secondary" className="px-3 py-1">
                  {t(`status.${e.status}`)}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
