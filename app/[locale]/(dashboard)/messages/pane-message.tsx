import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Fills a part of the messaging screen that has nothing else to show. */
export function PaneMessage({
  icon: Icon,
  tone = "chip-lavender",
  title,
  text,
  back = false,
  children,
}: {
  icon: LucideIcon;
  tone?: string;
  title: string;
  text: string;
  /** On phones, a way back to the list. */
  back?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("messages");
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 px-6 py-14 text-center animate-in fade-in zoom-in-95 duration-300">
      <span aria-hidden className="relative grid size-24 place-items-center">
        <span className="absolute inset-0 rounded-full bg-grad-soft" />
        <span
          className={cn(
            "relative grid size-16 place-items-center rounded-2xl shadow-sm",
            tone
          )}
        >
          <Icon className="size-8" />
        </span>
      </span>
      <div className="max-w-xs">
        <p className="text-lg font-bold tracking-tight">{title}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          {text}
        </p>
      </div>
      {children}
      {back && (
        <Button asChild variant="ghost" className="md:hidden">
          <Link href="/messages">
            <ArrowLeft />
            {t("back")}
          </Link>
        </Button>
      )}
    </div>
  );
}
