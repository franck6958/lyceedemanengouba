"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChevronRight, Plus, Users } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { Pager, SearchField, usePaged } from "@/components/pager";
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
import { staffSchema, type StaffValues } from "@/lib/validation/staff";
import { createStaff } from "./actions";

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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = staff.filter((s) => {
    const text = fold(
      [s.lastName, s.firstName, s.position, s.phone, s.email].join(" ")
    );
    return words.every((w) => text.includes(w));
  });
  const { rows, toFirstPage, pager } = usePaged(matches);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StaffValues>({ resolver: zodResolver(staffSchema) });

  const onSubmit = (values: StaffValues) => {
    startTransition(async () => {
      const result = await createStaff(values);
      if (result?.error) {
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
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="h-11 md:ml-auto">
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
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="first_name">Prénom</Label>
                    <Input id="first_name" {...register("first_name")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="last_name">Nom</Label>
                    <Input id="last_name" {...register("last_name")} />
                  </div>
                </div>
                {(errors.first_name || errors.last_name) && (
                  <p className="text-sm text-destructive">
                    {tCommon("requiredField")}
                  </p>
                )}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="position">{t("position")}</Label>
                  <Input
                    id="position"
                    placeholder="Enseignant, Censeur, Secrétaire..."
                    {...register("position")}
                  />
                  {errors.position && (
                    <p className="text-sm text-destructive">
                      {tCommon("requiredField")}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="phone">{t("phone")}</Label>
                    <Input id="phone" {...register("phone")} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="email">{t("email")}</Label>
                    <Input id="email" type="email" {...register("email")} />
                  </div>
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
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="max-md:rounded-r-[0.875rem] md:w-[34%]">
              {t("name")}
            </TableHead>
            <TableHead className="max-md:hidden">{t("position")}</TableHead>
            <TableHead className="max-lg:rounded-r-[0.875rem] max-md:hidden">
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
                {member.phone || "—"}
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
