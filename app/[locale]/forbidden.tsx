import { ShieldX } from "lucide-react";
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { FORBIDDEN_TEXT } from "@/lib/forbidden-text";

/** Shown by forbidden(), with a 403. */
export default async function Forbidden() {
  const { title, text, back } = FORBIDDEN_TEXT[toLocale(await getLocale())];
  return (
    <main className="grid min-h-[70svh] place-items-center p-6">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <span
          aria-hidden
          className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive"
        >
          <ShieldX className="size-7" />
        </span>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{text}</p>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
        >
          {back}
        </Link>
      </div>
    </main>
  );
}
