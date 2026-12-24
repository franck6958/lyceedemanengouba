import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";

export function ChildAvatar({
  child,
  tone,
}: {
  child: { firstName: string; lastName: string };
  tone: number;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-full text-sm font-bold",
        chipTone(tone)
      )}
    >
      {`${child.firstName.charAt(0)}${child.lastName.charAt(0)}`.toUpperCase()}
    </span>
  );
}
