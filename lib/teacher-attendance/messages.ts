import type { AppLocale } from "@/i18n/routing";
import { localName } from "@/lib/names";
import {
  dayIn,
  isOther,
  type OtherLocale,
} from "@/lib/notifications/other-languages";
import { TEXTS } from "./other-languages";

/*
 * What is written to teachers and to the administration. Kept free of the
 * database, like the rules.
 */
export type Locale = AppLocale;
export type Text = { subject: string; body: string; sms?: string };

export type LessonInfo = {
  /** Last name first, as in the school's lists. */
  teacher: string;
  /** "M.", "Mme", or null when it is not known. */
  civility: string | null;
  subject: { nameFr: string; nameEn: string };
  className: string;
  room: string | null;
  /** YYYY-MM-DD */
  date: string;
  startTime: string;
  endTime: string;
};

const GSM =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";

/** A single character outside this alphabet ("ç", "ê", "—") makes an SMS more
 *  than twice as short, hence twice as expensive. */
export const gsmText = (text: string) =>
  [
    ...text
      .replace(/«\s?|\s?»|[“”]/g, '"')
      .replace(/[’‘]/g, "'")
      .replace(/[—–]/g, "-")
      .replace(/\u00a0|\u202f/g, " "),
  ]
    .map((c) =>
      GSM.includes(c) ? c : c.normalize("NFD").replace(/\p{Diacritic}/gu, "")
    )
    .filter((c) => GSM.includes(c))
    .join("");

/** "2027-01-04" → "04/01/2027" */
const shortDay = (date: string) => date.split("-").reverse().join("/");

const subjectOf = (l: LessonInfo, locale: Locale) =>
  localName(l.subject, locale);

const nameOf = (l: LessonInfo, locale: Locale) =>
  locale === "en"
    ? `${l.civility === "M." ? "Mr" : l.civility === "Mme" ? "Mrs" : "Mr/Mrs"} ${l.teacher}`
    : `${l.civility ?? "M./Mme"} ${l.teacher}`;

/** Lesson, class, day and time on one line. */
const details = (l: LessonInfo, locale: Locale) =>
  [
    subjectOf(l, locale),
    l.className,
    l.room,
    `${shortDay(l.date)}, ${l.startTime} – ${l.endTime}`,
  ]
    .filter(Boolean)
    .join(" · ");

/** What the texts of the other languages are written from. */
const lessonIn = (l: LessonInfo, locale: OtherLocale) => ({
  details: [
    subjectOf(l, locale),
    l.className,
    l.room,
    `${dayIn(locale, l.date)}, ${l.startTime} – ${l.endTime}`,
  ]
    .filter(Boolean)
    .join(" · "),
  teacher: l.teacher,
  name: TEXTS[locale].name(
    l.civility === "M." || l.civility === "Mme" ? l.civility : null,
    l.teacher
  ),
  subject: subjectOf(l, locale),
  className: l.className,
  day: dayIn(locale, l.date),
  startTime: l.startTime,
  endTime: l.endTime,
});

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}.` : text;

/** To the administration and the discipline office, as soon as it is known. */
export function alertText(
  locale: Locale,
  l: LessonInfo,
  p: { announced: boolean }
): Text {
  if (isOther(locale)) return TEXTS[locale].alert(lessonIn(l, locale), p);
  return locale === "en"
    ? {
        subject: `Teacher absent: ${l.teacher}`,
        body: `${details(l, locale)}\n${p.announced ? "Announced beforehand: to be examined." : "No check-in. To be confirmed on site."}`,
      }
    : {
        subject: `Enseignant absent : ${l.teacher}`,
        body: `${details(l, locale)}\n${p.announced ? "Absence annoncée à l'avance : à examiner." : "Aucun pointage. À confirmer sur place."}`,
      };
}

/**
 * The school's letter. When nobody went to see, it only says that no check-in
 * was recorded: the teacher may have been there.
 */
export function noticeText(
  locale: Locale,
  l: LessonInfo,
  p: { seen: boolean; due: { day: string; time: string }; school: string }
): Text {
  if (isOther(locale)) {
    return {
      ...TEXTS[locale].notice(lessonIn(l, locale), {
        ...p,
        due: { ...p.due, day: dayIn(locale, p.due.day) },
      }),
      sms: noticeText("fr", l, p).sms,
    };
  }
  const day = shortDay(l.date);
  const due = shortDay(p.due.day);
  if (locale === "en") {
    return {
      subject: `Absence from the lesson of ${day}`,
      body: `${nameOf(l, locale)}, ${
        p.seen
          ? `your absence from the ${subjectOf(l, locale)} lesson, class ${l.className}, on ${day} from ${l.startTime} to ${l.endTime}, has been noted. No explanation has been received to date.`
          : `no check-in was recorded for your ${subjectOf(l, locale)} lesson, class ${l.className}, on ${day} from ${l.startTime} to ${l.endTime}. If you were there, please tell the discipline office.`
      } Please send your explanation to the administration before ${due} at ${p.due.time}.\n\nThe Administration, ${p.school}`,
      sms: gsmText(
        `${clip(nameOf(l, locale), 30)}, ${p.seen ? "absence noted" : "no check-in recorded"}: ${clip(subjectOf(l, locale), 20)}, ${l.className}, ${day} ${l.startTime}-${l.endTime}. Please explain before ${due} ${p.due.time}. The Administration, ${p.school}`
      ),
    };
  }
  return {
    subject: `Absence au cours du ${day}`,
    body: `${nameOf(l, locale)}, ${
      p.seen
        ? `votre absence au cours de ${subjectOf(l, locale)}, classe de ${l.className}, le ${day} de ${l.startTime} à ${l.endTime}, a été constatée. Aucune justification n'a été reçue à ce jour. Merci de la transmettre à l'administration avant le ${due} à ${p.due.time}.`
        : `aucun pointage n'a été enregistré pour votre cours de ${subjectOf(l, locale)}, classe de ${l.className}, le ${day} de ${l.startTime} à ${l.endTime}. Si vous étiez présent(e), signalez-le à la surveillance. Sinon, merci de transmettre votre justification à l'administration avant le ${due} à ${p.due.time}.`
    }\n\nL'Administration, ${p.school}`,
    sms: gsmText(
      `${clip(nameOf(l, locale), 30)}, ${p.seen ? "absence constatée" : "aucun pointage"} : ${clip(subjectOf(l, locale), 20)}, ${l.className}, le ${day} de ${l.startTime} à ${l.endTime}. Merci de vous justifier avant le ${due} à ${p.due.time}. L'Administration, ${p.school}`
    ),
  };
}

export function reminderText(
  locale: Locale,
  l: LessonInfo,
  p: { due: { day: string; time: string }; school: string }
): Text {
  if (isOther(locale)) {
    return {
      ...TEXTS[locale].reminder(lessonIn(l, locale), {
        ...p,
        due: { ...p.due, day: dayIn(locale, p.due.day) },
      }),
      sms: reminderText("fr", l, p).sms,
    };
  }
  const due = shortDay(p.due.day);
  return locale === "en"
    ? {
        subject: `Reminder: absence of ${shortDay(l.date)} to be explained`,
        body: `${nameOf(l, locale)}, no explanation has been received for your absence: ${details(l, locale)}. After ${due} at ${p.due.time}, it will be recorded as unjustified.\n\nThe Administration, ${p.school}`,
        sms: gsmText(
          `Reminder: ${clip(nameOf(l, locale), 30)}, your absence of ${shortDay(l.date)} ${l.startTime} (${l.className}) is to be explained before ${due} ${p.due.time}. The Administration, ${p.school}`
        ),
      }
    : {
        subject: `Rappel : absence du ${shortDay(l.date)} à justifier`,
        body: `${nameOf(l, locale)}, aucun justificatif n'a été reçu pour votre absence : ${details(l, locale)}. Après le ${due} à ${p.due.time}, elle sera enregistrée comme non justifiée.\n\nL'Administration, ${p.school}`,
        sms: gsmText(
          `Rappel : ${clip(nameOf(l, locale), 30)}, votre absence du ${shortDay(l.date)} à ${l.startTime} (${l.className}) est à justifier avant le ${due} à ${p.due.time}. L'Administration, ${p.school}`
        ),
      };
}

export type Correction = {
  status: "present" | "late" | "cancelled";
  lateMinutes: number | null;
  /** By the teacher's own check-in, received after the alert. */
  byCheckIn: boolean;
};

/** Said to everyone who had been told of the absence. */
export function correctionText(
  locale: Locale,
  l: LessonInfo,
  c: Correction,
  p: { toTeacher: boolean; school: string }
): Text {
  if (isOther(locale)) {
    return {
      ...TEXTS[locale].correction(lessonIn(l, locale), c, p),
      sms: correctionText("fr", l, c, p).sms,
    };
  }
  if (locale === "en") {
    const now = {
      present: "present",
      late: `late by ${c.lateMinutes ?? 0} min`,
      cancelled: "alert cancelled",
    }[c.status];
    return {
      subject: p.toTeacher
        ? `Correction: absence of ${shortDay(l.date)} withdrawn`
        : `Correction: ${l.teacher}, ${now}`,
      body: `${details(l, locale)}\n${c.byCheckIn ? "The check-in arrived after the alert. " : ""}New status: ${now}. ${p.toTeacher ? "You have nothing to send." : "The absence reported earlier no longer stands."}`,
      sms: gsmText(
        `Correction: your absence of ${shortDay(l.date)} ${l.startTime} (${l.className}) is withdrawn. Nothing to send. The Administration, ${p.school}`
      ),
    };
  }
  const now = {
    present: "présent",
    late: `en retard de ${c.lateMinutes ?? 0} min`,
    cancelled: "alerte annulée",
  }[c.status];
  return {
    subject: p.toTeacher
      ? `Correction : absence du ${shortDay(l.date)} annulée`
      : `Correction : ${l.teacher}, ${now}`,
    body: `${details(l, locale)}\n${c.byCheckIn ? "Le pointage est arrivé après l'alerte. " : ""}Nouveau statut : ${now}. ${p.toTeacher ? "Vous n'avez rien à envoyer." : "L'absence signalée plus tôt ne compte plus."}`,
    sms: gsmText(
      `Correction : votre absence du ${shortDay(l.date)} à ${l.startTime} (${l.className}) est annulée. Rien à envoyer. L'Administration, ${p.school}`
    ),
  };
}

/** The deadline has passed. */
export function unjustifiedText(
  locale: Locale,
  l: LessonInfo,
  p: { toTeacher: boolean }
): Text {
  if (isOther(locale)) return TEXTS[locale].unjustified(lessonIn(l, locale), p);
  return locale === "en"
    ? {
        subject: p.toTeacher
          ? `Absence of ${shortDay(l.date)}: unjustified`
          : `Unjustified absence: ${l.teacher}`,
        body: `${details(l, locale)}\nNo explanation was received in time.${p.toTeacher ? " You can still send one." : ""}`,
      }
    : {
        subject: p.toTeacher
          ? `Absence du ${shortDay(l.date)} : non justifiée`
          : `Absence non justifiée : ${l.teacher}`,
        body: `${details(l, locale)}\nAucun justificatif n'a été reçu dans le délai.${p.toTeacher ? " Vous pouvez encore en envoyer un." : ""}`,
      };
}

/** The reason may be medical: it is not shown on a locked screen. */
export const receivedText = (
  locale: Locale,
  p: { teacher: string; announced: boolean }
): Text =>
  isOther(locale)
    ? TEXTS[locale].received(p)
    : locale === "en"
    ? {
        subject: `${p.announced ? "Absence announced" : "Explanation to examine"}: ${p.teacher}`,
        body: "Open the application to accept or refuse it.",
      }
    : {
        subject: `${p.announced ? "Absence annoncée" : "Justificatif à examiner"} : ${p.teacher}`,
        body: "Ouvrez l'application pour l'accepter ou le refuser.",
      };

export function answerText(
  locale: Locale,
  p: {
    accepted: boolean;
    announced: boolean;
    reply: string | null;
    /** Of the lesson, or first of the period. */
    date: string;
    school: string;
  }
): Text {
  if (isOther(locale)) {
    return {
      ...TEXTS[locale].answer({ ...p, day: dayIn(locale, p.date) }),
      sms: answerText("fr", p).sms,
    };
  }
  const day = shortDay(p.date);
  if (locale === "en") {
    const what = p.announced ? "absence request" : "explanation";
    const done = p.accepted ? "accepted" : "refused";
    return {
      subject: `Your ${what} (${day}) was ${done}`,
      body: [
        p.reply && `The administration writes: ${p.reply}`,
        !p.accepted &&
          (p.announced
            ? "You are expected at your lessons."
            : "The absence is recorded as unjustified. You can send another explanation."),
      ]
        .filter(Boolean)
        .join("\n") || "You have nothing else to do.",
      sms: gsmText(`Your ${what} (${day}) was ${done}. The Administration, ${p.school}`),
    };
  }
  const what = p.announced ? "demande d'absence" : "justification";
  const done = p.accepted ? "acceptée" : "refusée";
  return {
    subject: `Votre ${what} (${day}) est ${done}`,
    body: [
      p.reply && `L'administration écrit : ${p.reply}`,
      !p.accepted &&
        (p.announced
          ? "Vous êtes attendu(e) à vos cours."
          : "L'absence est enregistrée comme non justifiée. Vous pouvez envoyer un autre justificatif."),
    ]
      .filter(Boolean)
      .join("\n") || "Vous n'avez rien d'autre à faire.",
    sms: gsmText(`Votre ${what} (${day}) est ${done}. L'Administration, ${p.school}`),
  };
}
