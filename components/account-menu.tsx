"use client";

import { ChevronDown, LoaderCircle, LogOut, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogout } from "@/components/use-logout";
import { UserAvatar } from "@/components/user-avatar";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type AccountUser = {
  name: string;
  email: string;
  initials: string;
  photoUrl: string | null;
};

const ROOM = 18;

/** The first words of a long name, never cut in the middle of one. The whole
 *  name is in the menu. */
function shortName(name: string): string {
  const [first = "", ...others] = name.split(/\s+/).filter(Boolean);
  let short = first;
  for (const word of others) {
    if (short.length + word.length + 1 > ROOM) break;
    short += ` ${word}`;
  }
  return short;
}

/** The photo in a ring of the school's colours. */
function RingedAvatar({
  user,
  className,
}: {
  user: AccountUser;
  className: string;
}) {
  return (
    <span className="shrink-0 rounded-full bg-grad-tri p-[2px]">
      <UserAvatar
        photoUrl={user.photoUrl}
        initials={user.initials}
        className={cn("rounded-full border-2 border-card", className)}
      />
    </span>
  );
}

/** Who is signed in, at the end of the top bar: opens the profile and the way
 *  out. */
export function AccountMenu({
  user,
  roleLabel,
}: {
  user: AccountUser;
  roleLabel: string;
}) {
  const t = useTranslations();
  const { leave, isPending } = useLogout();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t("account.title")} : ${user.name}`}
        disabled={isPending}
        className="group flex shrink-0 items-center gap-2.5 rounded-full border bg-card p-1 shadow-xs outline-none transition-[border-color,box-shadow,background-color] duration-200 hover:border-primary/50 hover:shadow-md hover:shadow-primary/15 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-primary/50 data-[state=open]:bg-brand-soft xl:pe-3"
      >
        <RingedAvatar user={user} className="size-9 text-xs" />
        <span className="hidden text-start leading-tight xl:block">
          <span className="block text-sm font-bold tracking-tight whitespace-nowrap">
            {shortName(user.name)}
          </span>
          <span className="block text-xs font-medium whitespace-nowrap text-brand-ink">
            {roleLabel}
          </span>
        </span>
        {isPending ? (
          <LoaderCircle
            aria-hidden
            className="size-4 animate-spin text-muted-foreground max-xl:hidden"
          />
        ) : (
          <ChevronDown
            aria-hidden
            className="size-4 text-muted-foreground transition-transform duration-300 group-data-[state=open]:rotate-180 max-xl:hidden motion-reduce:transition-none"
          />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl p-2 shadow-xl shadow-primary/15"
      >
        <DropdownMenuLabel className="flex items-center gap-3 rounded-xl bg-grad-soft p-3 font-normal">
          <RingedAvatar user={user} className="size-12 text-sm" />
          <span className="min-w-0">
            <span className="block leading-snug font-bold wrap-anywhere">
              {user.name}
            </span>
            <span className="block text-xs wrap-anywhere text-muted-foreground">
              {user.email}
            </span>
            <Badge className="mt-1.5 max-w-full bg-card whitespace-normal">
              {roleLabel}
            </Badge>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuItem
          asChild
          className="mt-2 cursor-pointer gap-3 rounded-xl px-2 py-2 font-semibold"
        >
          <Link href="/account">
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-[0.7rem] bg-brand-soft"
            >
              <UserRound className="size-4 text-brand-ink" />
            </span>
            {t("account.title")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="mx-1" />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => void leave()}
          className="cursor-pointer gap-3 rounded-xl px-2 py-2 font-semibold"
        >
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-[0.7rem] bg-destructive/10"
          >
            <LogOut className="size-4 text-destructive" />
          </span>
          {t("auth.logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
