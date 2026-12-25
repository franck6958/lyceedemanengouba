import { UsersRound } from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";
import type { DirectoryEntry } from "@/lib/messaging-types";
import { cn } from "@/lib/utils";

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
}

/** The contact's photo or initials; a group has its own icon. Decorative: the
 *  names are always written nearby. */
export function ContactAvatar({
  contacts,
  online = false,
  className,
}: {
  contacts: DirectoryEntry[];
  online?: boolean;
  className?: string;
}) {
  const [contact] = contacts;
  return (
    <span aria-hidden className="relative shrink-0">
      {contacts.length > 1 ? (
        <span
          className={cn(
            "chip-periwinkle grid size-11 place-items-center rounded-full",
            className
          )}
        >
          <UsersRound className="size-[45%]" />
        </span>
      ) : (
        <UserAvatar
          photoUrl={contact?.photoUrl ?? null}
          initials={initials(contact?.name ?? "?")}
          className={cn("size-11 rounded-full text-sm", className)}
        />
      )}
      {online && (
        <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-card bg-success" />
      )}
    </span>
  );
}
