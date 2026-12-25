import { useTranslations } from "next-intl";
import { MessagesSquare } from "lucide-react";
import { PaneMessage } from "./pane-message";

/** Beside the list, until a conversation is chosen. Not shown on phones. */
export default function MessagesPage() {
  const t = useTranslations("messages");
  return (
    <PaneMessage
      icon={MessagesSquare}
      title={t("chooseTitle")}
      text={t("chooseText")}
    />
  );
}
