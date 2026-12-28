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

type Section = {
  key: string;
  items: readonly string[];
  /** Each item is a name and what it means, rather than one sentence. */
  terms?: boolean;
};

/** What each panel of the settings explains, in the order it is read. */
const TOPICS = {
  rules: {
    warning: true,
    steps: ["state", "delays", "save"],
    sections: [
      { key: "modes", items: ["off", "trial", "live"], terms: true },
      {
        key: "times",
        items: ["early", "late", "alert", "auto", "reminder", "justify"],
        terms: true,
      },
      { key: "refused", items: ["late", "reminder"] },
    ],
  },
  followed: {
    warning: true,
    steps: ["some", "names", "save"],
    sections: [{ key: "notes", items: ["others", "past", "account", "all"] }],
  },
  ready: {
    warning: false,
    steps: ["open", "fix", "reload"],
    sections: [
      {
        key: "lines",
        items: ["account", "phone", "civility", "teacher", "room", "place", "sending", "check"],
        terms: true,
      },
    ],
  },
  rooms: {
    warning: true,
    steps: ["add", "print", "paper", "wall"],
    sections: [{ key: "notes", items: ["name", "other", "remove", "photo"] }],
  },
  place: {
    warning: true,
    steps: ["outside", "phone", "radius", "tap", "read"],
    sections: [
      { key: "checks", items: ["numbers", "map", "again"] },
      { key: "problems", items: ["vague", "failed"], terms: true },
    ],
  },
} satisfies Record<
  string,
  { warning: boolean; steps: string[]; sections: Section[] }
>;

/** How to fill in one panel of the settings, step by step. */
export function SettingsHelp({ topic }: { topic: keyof typeof TOPICS }) {
  const t = useTranslations("teacherAttendance.settings");
  const tHelp = useTranslations("teacherAttendance.settings.help");
  const { warning, steps, sections } = TOPICS[topic];
  return (
    <Dialog>
      <DialogTrigger asChild>
        {/* Several on the page: the name says which panel it explains. */}
        <Button variant="outline" aria-label={`${tHelp("open")} – ${t(topic)}`}>
          <CircleHelp />
          {tHelp("open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pe-6 text-start">
          <DialogTitle className="leading-snug">{tHelp(`${topic}.title`)}</DialogTitle>
          <DialogDescription>{tHelp(`${topic}.intro`)}</DialogDescription>
        </DialogHeader>

        {warning && (
          <p className="flex gap-3 rounded-xl bg-warning/10 p-3 text-sm">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            {tHelp(`${topic}.warning`)}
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
                <p className="font-semibold">{tHelp(`${topic}.steps.${step}.title`)}</p>
                <p className="text-sm text-muted-foreground">
                  {tHelp(`${topic}.steps.${step}.text`)}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {sections.map(({ key, items, terms }: Section) => {
          const at = `${topic}.${key}`;
          return (
            <section key={key} className="border-t pt-4">
              <h3 className="font-bold">{tHelp(`${at}.title`)}</h3>
              {terms ? (
                <dl className="mt-2 flex flex-col gap-3 text-sm">
                  {items.map((item) => (
                    <div key={item}>
                      <dt className="font-semibold">{tHelp(`${at}.${item}.title`)}</dt>
                      <dd className="text-muted-foreground">{tHelp(`${at}.${item}.text`)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <ul className="mt-2 flex list-disc flex-col gap-1.5 ps-5 text-sm">
                  {items.map((item) => (
                    <li key={item}>{tHelp(`${at}.${item}`)}</li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

        <DialogFooter>
          <DialogClose asChild>
            <Button>{tHelp("close")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
