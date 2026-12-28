"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Briefcase,
  ClipboardCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  GraduationCap,
  type LucideIcon,
  Megaphone,
  NotebookText,
  RotateCcw,
  SearchX,
  Trash2,
  UserCog,
  Wallet,
} from "lucide-react";
import { RowTile, type TileTone } from "@/components/row-tile";
import { EmptyState } from "@/components/empty-state";
import { Pager, SearchField, usePaged } from "@/components/pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAttempt } from "@/components/use-attempt";
import type { listTrash } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { eraseFromTrash, restoreFromTrash } from "./actions";

type Item = Awaited<ReturnType<typeof listTrash>>[number];

const KINDS: Record<Item["kind"], { icon: LucideIcon; tone: TileTone }> = {
  student: { icon: GraduationCap, tone: "teal" },
  user: { icon: UserCog, tone: "violet" },
  announcement: { icon: Megaphone, tone: "green" },
  lesson_note: { icon: NotebookText, tone: "blue" },
  lesson: { icon: CalendarDays, tone: "teal" },
  school_event: { icon: CalendarRange, tone: "violet" },
  holiday: { icon: CalendarOff, tone: "green" },
  fee_installment: { icon: Wallet, tone: "blue" },
  course: { icon: Briefcase, tone: "teal" },
  exam: { icon: ClipboardCheck, tone: "blue" },
};
const ALL = "all";
/** From here on, the days left are shown in red. */
const SOON = 3;

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function TrashList({
  items,
  canErase,
}: {
  items: Item[];
  canErase: boolean;
}) {
  const t = useTranslations("trash");
  const tCommon = useTranslations("common");
  const tRoles = useTranslations("roles");
  const format = useFormatter();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<string>(ALL);
  const attempt = useAttempt();
  const [isPending, startTransition] = useTransition();

  const words = plain(search).split(/\s+/).filter(Boolean);
  const shown = items.filter((item) => {
    const text = plain(`${item.title} ${item.detail ?? ""} ${item.deletedByName}`);
    return (
      (kind === ALL || item.kind === kind) && words.every((w) => text.includes(w))
    );
  });
  const { rows, toFirstPage, pager } = usePaged(shown);
  const kinds = (Object.keys(KINDS) as Item["kind"][]).filter((k) =>
    items.some((item) => item.kind === k)
  );

  const run = (
    action: typeof restoreFromTrash | typeof eraseFromTrash,
    item: Item,
    done: string
  ) =>
    startTransition(async () => {
      const result = await attempt(action(item.id));
      if (result === null) return;
      if (result.error) toast.error(t(`errors.${result.error}`));
      else toast.success(done);
    });

  const restore = (item: Item) =>
    run(restoreFromTrash, item, t("restored", { title: item.title }));

  const erase = async (item: Item) => {
    const ok = await confirm({
      title: t("eraseTitle", { title: item.title }),
      description: t(`eraseText.${item.kind}`),
      confirmLabel: t("erase"),
      destructive: true,
      icon: Trash2,
    });
    if (ok) run(eraseFromTrash, item, t("erased"));
  };

  if (items.length === 0) {
    return <EmptyState icon={Trash2} title={t("empty")} text={t("emptyText")} />;
  }

  const daysLeft = (item: Item) =>
    item.daysLeft === null ? (
      <Badge variant="secondary" className="shrink whitespace-normal">
        {t("kept")}
      </Badge>
    ) : (
      <span
        className={cn(
          "tabular-nums",
          item.daysLeft <= SOON && "font-semibold text-destructive"
        )}
      >
        {t("daysLeft", { count: item.daysLeft })}
      </span>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label={tCommon("search")}
          value={search}
          onChange={(value) => {
            setSearch(value);
            toFirstPage();
          }}
          className="min-w-56"
        />
        {kinds.length > 1 && (
          <Select
            value={kind}
            onValueChange={(value) => {
              setKind(value);
              toFirstPage();
            }}
          >
            <SelectTrigger
              aria-label={t("kind")}
              className="w-52 data-[size=default]:h-11 max-sm:w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("kinds.all")}</SelectItem>
              {kinds.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`kinds.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={tCommon("noResults")}
          text={t("noMatch")}
        />
      ) : (
        <>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>{t("item")}</TableHead>
                <TableHead className="w-56 max-md:hidden">
                  {t("deletedBy")}
                </TableHead>
                <TableHead className="w-44 max-md:hidden">{t("timeLeft")}</TableHead>
                <TableHead
                  className={cn(
                    "text-end max-md:ps-0",
                    canErase ? "w-52 max-lg:w-32 max-md:w-24" : "w-40 max-lg:w-28 max-md:w-16"
                  )}
                >
                  {/* On a phone the column is only as wide as its buttons. */}
                  <span className={cn(!canErase && "max-md:sr-only")}>
                    {tCommon("actions")}
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => {
                const { icon: Icon, tone } = KINDS[item.kind];
                const when = format.dateTime(item.deletedAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Africa/Douala",
                });
                return (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <RowTile tone={tone} className="max-sm:hidden">
                          <Icon />
                        </RowTile>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold wrap-anywhere">
                            {item.title}
                          </span>
                          <span className="block text-xs wrap-anywhere text-muted-foreground">
                            {[
                              t(`one.${item.kind}`),
                              item.role && tRoles(item.role),
                              item.detail,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {/* On a phone, the other columns fold under the name. */}
                          <span className="mt-1.5 flex flex-col items-start gap-1 text-xs md:hidden">
                            <span className="text-muted-foreground">
                              <bdi className="block">{item.deletedByName}</bdi>
                              <bdi className="block">{when}</bdi>
                            </span>
                            {daysLeft(item)}
                          </span>
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal max-md:hidden">
                      <span className="block text-sm wrap-anywhere">
                        {item.deletedByName}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {when}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm whitespace-normal max-md:hidden">
                      {daysLeft(item)}
                    </TableCell>
                    <TableCell className="text-end max-md:px-1">
                      {!item.locked && (
                        <span className="inline-flex items-center gap-1.5">
                          <Button
                            variant="row"
                            className="h-9 px-3.5 max-lg:size-9 max-lg:p-0"
                            aria-label={`${t("restore")} : ${item.title}`}
                            title={t("restore")}
                            disabled={isPending}
                            onClick={() => restore(item)}
                          >
                            <RotateCcw className="size-4" />
                            <span className="max-lg:hidden">{t("restore")}</span>
                          </Button>
                          {canErase && (
                            <Button
                              variant="rowDanger"
                              size="icon"
                              aria-label={`${t("erase")} : ${item.title}`}
                              title={t("erase")}
                              disabled={isPending}
                              onClick={() => erase(item)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          )}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pager {...pager} />
        </>
      )}
    </div>
  );
}
