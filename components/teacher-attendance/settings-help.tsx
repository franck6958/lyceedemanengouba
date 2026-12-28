"use client";

import { useTranslations } from "next-intl";
import { HelpDialog, type HelpContent } from "@/components/help-dialog";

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
} satisfies Record<string, HelpContent>;

/** How to fill in one panel of the settings, step by step. */
export function SettingsHelp({ topic }: { topic: keyof typeof TOPICS }) {
  const t = useTranslations("teacherAttendance.settings");
  return (
    <HelpDialog
      namespace={`teacherAttendance.settings.help.${topic}`}
      about={t(topic)}
      content={TOPICS[topic]}
    />
  );
}
