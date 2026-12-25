import type { ReactNode } from "react";
import { CircleCheck, CircleX, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

/** What anyone sees after scanning a QR code printed by the school. */
export function CheckPage({
  school,
  title,
  valid,
  heading,
  text,
  note,
  children,
}: {
  school: string;
  title: string;
  valid: boolean;
  heading: string;
  text: string;
  note: string;
  children?: ReactNode;
}) {
  const Icon = valid ? CircleCheck : CircleX;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-3">
        <BrandMark className="h-12" />
        <div className="min-w-0">
          <p className="font-bold tracking-tight">{school}</p>
          <p className="text-sm text-muted-foreground">{title}</p>
        </div>
      </header>

      <section
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-2xl p-5 text-white shadow-sm",
          valid ? "bg-[#0b7a5c]" : "bg-[#b91c1c]"
        )}
      >
        <Icon aria-hidden className="mt-0.5 size-7 shrink-0" />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">{heading}</h1>
          <p className="mt-1 text-sm">{text}</p>
        </div>
      </section>

      {children}

      <p className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {note}
      </p>
    </main>
  );
}
