import { cn } from "@/lib/utils";

/** Bar fixed to the bottom of phone screens, after Material 3. */
export const PHONE_NAV =
  "fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col bg-phone-nav px-1 pb-[env(safe-area-inset-bottom)]";

export const phoneNavLink = (active: boolean) =>
  cn(
    "flex h-20 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-xs font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring",
    active ? "text-foreground" : "text-muted-foreground"
  );

/** Icon in its pill, with its label under it. */
export function PhoneNavItem({
  active,
  label,
  children,
}: {
  active: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <span
        className={cn(
          "grid h-8 w-14 place-items-center rounded-full transition-colors [&_svg]:size-6",
          active && "bg-primary/35 text-foreground"
        )}
      >
        {children}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
}
