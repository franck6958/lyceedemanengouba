import { useTranslations } from "next-intl";
import { HelpDialog } from "@/components/help-dialog";

/** How to print the coupons of a class, and what to do when one is lost. */
export function AccessCodesHelp() {
  const t = useTranslations("accessCodes");
  return (
    <HelpDialog
      namespace="accessCodes.help"
      about={t("title")}
      content={{
        warning: true,
        steps: ["choose", "print", "hand", "follow"],
        sections: [
          { key: "use", items: ["scan", "password", "signin"] },
          { key: "notes", items: ["again", "level", "second", "siblings"] },
          {
            key: "trouble",
            items: ["lost", "wrong", "used", "closed"],
            terms: true,
          },
        ],
      }}
    />
  );
}
