import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  Camera,
  FileText,
  Images,
  type LucideIcon,
  Presentation,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CourseKind } from "@/lib/briefcase/types";
import { cn } from "@/lib/utils";

export const KINDS: Record<CourseKind, { icon: LucideIcon; chip: string }> = {
  photo: { icon: Camera, chip: "chip-mint" },
  pdf: { icon: FileText, chip: "chip-lavender" },
  images: { icon: Images, chip: "chip-aqua" },
  office: { icon: Presentation, chip: "chip-periwinkle" },
};

export function KindIcon({
  kind,
  className,
}: {
  kind: CourseKind;
  className?: string;
}) {
  const { icon: Icon, chip } = KINDS[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl",
        chip,
        className
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

/** "12 pages" or "Word ou PowerPoint". */
export function useExtent() {
  const t = useTranslations("briefcase");
  return (c: { kind: CourseKind; pages: number }) =>
    c.kind === "office" ? t("officeFile") : t("pages", { count: c.pages });
}

/** A page of its own, with the way back: no menu around it. */
export function ScreenFrame({
  title,
  back,
  onBack,
  footer,
  wide = false,
  children,
}: {
  title: string;
  /** Where the arrow goes, unless `onBack` takes it over. */
  back: string;
  onBack?: () => void;
  footer?: ReactNode;
  /** Room for two columns on a computer. */
  wide?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("briefcase");
  const arrow = <ArrowLeft className="size-5" />;
  const width = wide ? "max-w-5xl" : "max-w-3xl";
  return (
    <div className="flex min-h-dvh flex-col text-sm">
      <div aria-hidden className="h-1 shrink-0 bg-grad-tri" />
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className={cn("mx-auto flex h-16 w-full items-center gap-3 px-3 sm:px-4", width)}>
          {onBack ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={t("back")}
              onClick={onBack}
            >
              {arrow}
            </Button>
          ) : (
            <Button asChild variant="ghost" size="icon" className="size-11">
              <Link href={back} aria-label={t("back")}>
                {arrow}
              </Link>
            </Button>
          )}
          <h1 className="min-w-0 truncate text-lg font-bold">{title}</h1>
        </div>
      </header>
      <main className={cn("mx-auto flex w-full flex-1 flex-col gap-5 px-4 py-6", width)}>
        {children}
      </main>
      {footer && (
        <footer className="sticky bottom-0 z-20 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          <div className={cn("mx-auto w-full px-4 py-3", width)}>{footer}</div>
        </footer>
      )}
    </div>
  );
}
