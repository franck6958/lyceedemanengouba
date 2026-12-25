import { chipTone } from "@/lib/chip-tone";
import { cn } from "@/lib/utils";

/** Decorative: the name is always nearby. */
export function StudentPhoto({
  src,
  className,
}: {
  src: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      // Faces are near the top of an identity photo.
      className={cn("shrink-0 bg-white object-cover object-[50%_15%]", className)}
    />
  );
}

export function ChildAvatar({
  child,
  tone,
}: {
  child: { firstName: string; lastName: string; photoUrl: string | null };
  tone: number;
}) {
  if (child.photoUrl) {
    return <StudentPhoto src={child.photoUrl} className="size-12 rounded-full" />;
  }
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
