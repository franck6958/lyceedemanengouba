import { useTranslations } from "next-intl";
import { SearchX } from "lucide-react";
import { PaneMessage } from "../pane-message";

export default function ConversationNotFound() {
  const t = useTranslations("messages");
  return (
    <PaneMessage
      icon={SearchX}
      tone="chip-periwinkle"
      title={t("notFoundTitle")}
      text={t("notFoundText")}
      back
    />
  );
}
