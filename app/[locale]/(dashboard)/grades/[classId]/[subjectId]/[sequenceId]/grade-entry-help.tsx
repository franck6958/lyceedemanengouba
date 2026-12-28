import { useTranslations } from "next-intl";
import { HelpDialog } from "@/components/help-dialog";

/** How to enter the grades of a class. */
export function GradeEntryHelp() {
  const t = useTranslations("gradeEntry");
  return (
    <HelpDialog
      namespace="gradeEntry.help"
      about={t("title")}
      content={{
        warning: true,
        steps: ["check", "type", "review", "save"],
        sections: [
          {
            key: "voice",
            items: ["start", "name", "move", "unsaved", "browser"],
          },
          { key: "notes", items: ["empty", "fix", "later"] },
          { key: "refused", items: ["invalid", "error"], terms: true },
        ],
      }}
    />
  );
}
