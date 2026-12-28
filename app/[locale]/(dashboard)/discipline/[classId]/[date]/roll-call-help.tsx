import { useTranslations } from "next-intl";
import { HelpDialog } from "@/components/help-dialog";

/** How to take the roll call of a class. */
export function RollCallHelp() {
  const t = useTranslations("discipline");
  return (
    <HelpDialog
      namespace="discipline.help"
      about={t("rollCall")}
      content={{
        warning: true,
        steps: ["lesson", "mark", "reason", "save"],
        sections: [
          {
            key: "signs",
            items: ["gate", "missed", "before", "parent"],
            terms: true,
          },
          { key: "notes", items: ["parents", "fix", "colleague", "offline"] },
          { key: "refused", items: ["changed", "subject"], terms: true },
        ],
      }}
    />
  );
}
