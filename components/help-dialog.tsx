"use client";

import { CircleHelp, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type HelpContent = {
  warning?: boolean;
  steps: readonly string[];
  sections: readonly HelpSection[];
};

type HelpSection = {
  key: string;
  items: readonly string[];
  /** Each item is a name and what it means, rather than one sentence. */
  terms?: boolean;
};

/** "How do I do this?": the steps of a page or panel, whose texts are under
 *  `namespace`. */
export function HelpDialog({
  namespace,
  about,
  content: { warning, steps, sections },
}: {
  namespace: string;
  /** What it explains, for those who hear the button rather than see it. */
  about: string;
  content: HelpContent;
}) {
  const t = useTranslations(namespace);
  const tHelp = useTranslations("help");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={`${tHelp("open")} – ${about}`}>
          <CircleHelp />
          {tHelp("open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pe-6 text-start">
          <DialogTitle className="leading-snug">{t("title")}</DialogTitle>
          <DialogDescription>{t("intro")}</DialogDescription>
        </DialogHeader>

        {warning && (
          <p className="flex gap-3 rounded-xl bg-warning/10 p-3 text-sm">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            {t("warning")}
          </p>
        )}

        <ol className="flex flex-col gap-3">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-brand-ink"
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{t(`steps.${step}.title`)}</p>
                <p className="text-sm text-muted-foreground">
                  {t(`steps.${step}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {sections.map(({ key: at, items, terms }) => (
          <section key={at} className="border-t pt-4">
            <h3 className="font-bold">{t(`${at}.title`)}</h3>
            {terms ? (
              <dl className="mt-2 flex flex-col gap-3 text-sm">
                {items.map((item) => (
                  <div key={item}>
                    <dt className="font-semibold">{t(`${at}.${item}.title`)}</dt>
                    <dd className="text-muted-foreground">{t(`${at}.${item}.text`)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <ul className="mt-2 flex list-disc flex-col gap-1.5 ps-5 text-sm">
                {items.map((item) => (
                  <li key={item}>{t(`${at}.${item}`)}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <DialogFooter>
          <DialogClose asChild>
            <Button>{tHelp("close")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
