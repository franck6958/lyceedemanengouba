import { useTranslations } from "next-intl";
import { HelpDialog } from "@/components/help-dialog";

/** How to prepare the report cards of a class and send them to the parents. */
export function ReportCardsHelp({
  className,
  canDeliberate,
}: {
  className: string;
  /** Holds the class council; the others only write the remark. */
  canDeliberate: boolean;
}) {
  const t = useTranslations("classReportCards");
  return (
    <HelpDialog
      namespace="classReportCards.help"
      about={t("title", { name: className })}
      content={{
        warning: true,
        steps: ["grades", canDeliberate ? "council" : "remark", "pdf", "send"],
        sections: [
          { key: "notes", items: ["before", "fix", "again", "one"] },
          {
            key: "trouble",
            items: ["term", "parent", "seal", "error"],
            terms: true,
          },
        ],
      }}
    />
  );
}
