import Image from "next/image";
import { cn } from "@/lib/utils";

/** The user's photo, or their initials. Decorative: the name is always nearby. */
export function UserAvatar({
  photoUrl,
  initials,
  className,
}: {
  photoUrl: string | null;
  initials: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden bg-grad-nav font-bold text-white dark:text-[#140f22]",
        className
      )}
    >
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt=""
          fill
          // Already the right size, and private to this user.
          unoptimized
          className="object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
