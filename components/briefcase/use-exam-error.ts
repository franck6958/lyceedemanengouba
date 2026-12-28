import { useTranslations } from "next-intl";
import type { SendingProblem } from "@/lib/briefcase/exam-service";
import type { SendCode } from "./send";

const OWN = [
  "gone",
  "invalid",
  "offline",
  "too_many_pages",
  "too_early",
  "nothing_to_send",
  "no_parent",
] as const;
type Own = (typeof OWN)[number];

/** What went wrong with an exam, in words. */
export function useExamError() {
  const t = useTranslations("exams.errors");
  const tFiles = useTranslations("briefcase.errors");
  return (code: SendCode | SendingProblem) =>
    (OWN as readonly string[]).includes(code)
      ? t(code as Own)
      : tFiles(code as Exclude<typeof code, Own>);
}
