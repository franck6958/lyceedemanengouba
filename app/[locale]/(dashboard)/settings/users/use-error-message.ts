import { useTranslations } from "next-intl";

/** Explains the error code an account action gave back. */
export function useErrorMessage() {
  const t = useTranslations("settings.users");
  return (code: string) => {
    switch (code) {
      case "email_taken":
        return t("errors.email_taken");
      case "staff_linked":
        return t("errors.staff_linked");
      case "student_linked":
        return t("errors.student_linked");
      case "guardian_linked":
        return t("errors.guardian_linked");
      case "weak_password":
        return t("errors.weak_password");
      case "self_delete":
        return t("errors.self_delete");
      case "self_disable":
        return t("errors.self_disable");
      case "retired_role":
        return t("errors.retired_role");
      case "self_role":
        return t("errors.self_role");
      case "last_admin":
        return t("errors.last_admin");
      case "forbidden":
        return t("errors.forbidden");
      case "not_found":
        return t("errors.not_found");
      case "invalid":
        return t("errors.invalid");
      default:
        return t("errors.unknown");
    }
  };
}
