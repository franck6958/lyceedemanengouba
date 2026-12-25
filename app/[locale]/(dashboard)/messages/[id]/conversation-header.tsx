"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Link } from "@/i18n/navigation";
import { type Contact, isOnline } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";
import { ContactAvatar } from "../contact-avatar";

function PresenceText({ contact }: { contact: Contact }) {
  const t = useTranslations("messages");
  const format = useFormatter();
  const now = useNow({ updateInterval: 15_000 });
  if (isOnline(contact, now)) {
    return <span className="font-semibold text-success">{t("online")}</span>;
  }
  return (
    <span suppressHydrationWarning>
      {contact.lastSeenAt
        ? t("lastSeen", { ago: format.relativeTime(contact.lastSeenAt, now) })
        : t("offline")}
    </span>
  );
}

export function ConversationHeader({
  subject,
  participants,
}: {
  subject: string;
  participants: Contact[];
}) {
  const t = useTranslations("messages");
  const tRoles = useTranslations("roles");
  const now = useNow({ updateInterval: 15_000 });
  const isGroup = participants.length > 1;
  const [contact] = participants;

  return (
    <header className="z-10 shrink-0 border-b bg-card">
      <div className="flex items-center gap-2 px-2 py-2.5 sm:gap-3 sm:px-4">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-full md:hidden"
        >
          <Link href="/messages" aria-label={t("back")}>
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <ContactAvatar
          contacts={participants}
          online={!isGroup && !!contact && isOnline(contact, now)}
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold tracking-tight">
            {participants.map((p) => p.name).join(", ") || "—"}
          </h2>
          {isGroup ? (
            <Popover>
              <PopoverTrigger className="inline-flex items-center gap-1 rounded-md text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
                {t("participants", { count: participants.length })}
                <ChevronDown aria-hidden className="size-3.5" />
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 max-w-[90vw] p-2">
                <ul className="max-h-80 overflow-y-auto">
                  {participants.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 p-2">
                      <ContactAvatar
                        contacts={[p]}
                        online={isOnline(p, now)}
                        className="size-9 text-xs"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{p.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {tRoles(p.role)} · <PresenceText contact={p} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          ) : (
            contact && (
              <p className="truncate text-xs text-muted-foreground">
                <PresenceText contact={contact} /> · {tRoles(contact.role)}
              </p>
            )
          )}
        </div>
      </div>
      <p
        className={cn(
          "truncate border-t px-4 py-1.5 text-xs text-muted-foreground"
        )}
        title={subject}
      >
        {t("subject")} :{" "}
        <span className="font-semibold text-foreground">{subject}</span>
      </p>
    </header>
  );
}
