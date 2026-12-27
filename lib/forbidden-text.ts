import type { AppLocale } from "@/i18n/routing";

/** Read by the proxy too, which cannot load the whole of messages/. */
export const FORBIDDEN_TEXT: Record<
  AppLocale,
  { title: string; text: string; back: string }
> = {
  fr: {
    title: "Accès refusé",
    text: "Votre compte ne donne pas accès à cette page.",
    back: "Retour à mon espace",
  },
  en: {
    title: "Access denied",
    text: "Your account does not give access to this page.",
    back: "Back to my space",
  },
  es: {
    title: "Acceso denegado",
    text: "Su cuenta no da acceso a esta página.",
    back: "Volver a mi espacio",
  },
  zh: {
    title: "拒绝访问",
    text: "您的账户无权访问此页面。",
    back: "返回我的空间",
  },
  de: {
    title: "Zugriff verweigert",
    text: "Ihr Konto hat keinen Zugriff auf diese Seite.",
    back: "Zurück zu meinem Bereich",
  },
  ar: {
    title: "تم رفض الوصول",
    text: "حسابك لا يتيح الوصول إلى هذه الصفحة.",
    back: "العودة إلى مساحتي",
  },
};
