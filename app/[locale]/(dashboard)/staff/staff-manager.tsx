"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, Plus, Users } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { fold } from "@/lib/fold";
import { StaffDialog } from "./staff-dialog";

export type StaffRow = {
  id: string;
  firstName: string;
  lastName: string;
  position: string | null;
  phone: string | null;
  email: string | null;
};

export function StaffManager({
  staff,
  canManage,
}: {
  staff: StaffRow[];
  canManage: boolean;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const [query, setQuery] = useState("");
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = staff.filter((s) => {
    const text = fold(
      [s.lastName, s.firstName, s.position, s.phone, s.email].join(" ")
    );
    return words.every((w) => text.includes(w));
  });
  const { rows, toFirstPage, pager } = usePaged(matches);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchField
          label={t("search")}
          value={query}
          onChange={(value) => {
            setQuery(value);
            toFirstPage();
          }}
        />
        {canManage && (
          <StaffDialog
            trigger={
              <Button className="h-11 md:ms-auto">
                <Plus className="size-4" />
                {t("new")}
              </Button>
            }
          />
        )}
      </div>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="max-md:rounded-e-[0.875rem] md:w-[34%]">
              {t("name")}
            </TableHead>
            <TableHead className="max-md:hidden">{t("position")}</TableHead>
            <TableHead className="max-lg:rounded-e-[0.875rem] max-md:hidden">
              {t("phone")}
            </TableHead>
            <TableHead className="max-lg:hidden md:w-[28%]">
              {t("email")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableEmpty colSpan={4} icon={<Users />}>
              {tCommon("noResults")}
            </TableEmpty>
          )}
          {rows.map((member) => (
            <TableRow key={member.id}>
              <TableCell className="p-0 whitespace-normal">
                <Link
                  href={`/staff/${member.id}`}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 outline-none hover:text-brand-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span
                    aria-hidden
                    className="chip-aqua grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold"
                  >
                    {`${member.lastName.charAt(0)}${member.firstName.charAt(0)}`.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold wrap-break-word">
                      {member.lastName} {member.firstName}
                    </span>
                    {/* On a phone, the other columns fold under the name. */}
                    <span className="block text-xs wrap-anywhere text-muted-foreground md:hidden">
                      {[member.position, member.phone, member.email]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="text-muted-foreground">
                    <LinkPending>
                      <ChevronRight aria-hidden className="size-4" />
                    </LinkPending>
                  </span>
                </Link>
              </TableCell>
              <TableCell className="whitespace-normal max-md:hidden">
                {member.position ? (
                  <Badge className="shrink whitespace-normal">
                    {member.position}
                  </Badge>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="tabular-nums max-md:hidden">
                <bdi dir="ltr">{member.phone || "—"}</bdi>
              </TableCell>
              <TableCell className="whitespace-normal wrap-anywhere max-lg:hidden">
                {member.email || "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {matches.length > 0 && <Pager {...pager} />}
    </div>
  );
}
