import { useTranslations } from "next-intl";
import { ReceiptText } from "lucide-react";

/** Opens the printable receipt of a payment. */
export function ReceiptLink({
  paymentId,
  number,
}: {
  paymentId: string;
  number: string;
}) {
  const t = useTranslations("receipts");
  return (
    <a
      href={`/receipts/${paymentId}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`${t("open")} ${number}`}
      className="relative inline-flex items-center gap-1.5 rounded-full border border-primary/65 px-3 py-1 text-xs font-semibold text-brand-ink transition-colors after:absolute after:-inset-2 hover:bg-brand-soft"
    >
      <ReceiptText aria-hidden className="size-3.5" />
      {t("open")}
    </a>
  );
}
