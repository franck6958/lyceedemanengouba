import type { UserRole } from "@/lib/generated/prisma/client";
import type { AppLocale } from "@/i18n/routing";
import type { HonourChange } from "@/lib/honour-rules";
import { localName, periodName } from "@/lib/names";
import { PHRASES, dayIn, isOther } from "./other-languages";

export type NotificationLocale = AppLocale;

export type NotificationContent = { subject: string; body: string };

/** A message in one of the languages of other-languages.ts. */
const letter = (
  subject: string,
  hello: string,
  text: string,
  details?: string
): NotificationContent => ({
  subject,
  body: [hello, text, details, "— LYMANKONG"].filter(Boolean).join("\n\n"),
});

/** Joined to the e-mails only. */
export type NotificationFile = { filename: string; content: Buffer };

type RollCallContext = {
  studentName: string;
  className: string;
  date: string;
  takenBy: {
    /** Null when the account is not linked to a staff record. */
    name: string | null;
    role: UserRole;
    position: string | null;
    subject: { nameFr: string; nameEn: string } | null;
  };
  /** At the school: "2026-12-24" and "08:15". */
  takenOn: string;
  takenAt: string;
  /** Left out when the roll call is for the whole day. */
  lesson?: {
    startTime: string;
    endTime: string;
    subject: { nameFr: string; nameEn: string } | null;
  };
};

const STAFF_ROLES: Partial<Record<UserRole, { fr: string; en: string }>> = {
  super_admin: { fr: "Administration", en: "Administration" },
  direction: { fr: "Direction", en: "Principal's office" },
  censeur: { fr: "Censeur / Surveillant général", en: "Discipline office" },
  secretariat: { fr: "Secrétariat", en: "Secretary's office" },
  enseignant: { fr: "Enseignant", en: "Teacher" },
};

/** When the roll call was taken, by whom, and for which subject or position. */
function rollCallDetails(
  locale: NotificationLocale,
  { takenBy, takenOn, takenAt, date, lesson }: RollCallContext
): string {
  const { name, role, position, subject } = takenBy;
  // A roll call entered for another day also says which day it was entered.
  const late = takenOn !== date;
  const hours = lesson && `${lesson.startTime} - ${lesson.endTime}`;
  // The subject is already in the line of the lesson.
  const showPosition = !lesson || role !== "enseignant";
  if (isOther(locale)) {
    const { rollCall: words, roles } = PHRASES[locale];
    const roleName = role in roles ? roles[role as keyof typeof roles] : role;
    return [
      lesson &&
        `${words.lesson}: ${lesson.subject ? `${localName(lesson.subject, locale)} (${hours})` : hours}`,
      `${words.takenAt}: ${takenAt}${late ? words.enteredOn(dayIn(locale, takenOn)) : ""}`,
      name && `${words.takenBy}: ${name}`,
      showPosition &&
        (subject
          ? `${words.subject}: ${localName(subject, locale)}`
          : `${words.position}: ${(role !== "enseignant" && position) || roleName}`),
    ]
      .filter(Boolean)
      .join("\n");
  }
  const held =
    (role !== "enseignant" && position) || STAFF_ROLES[role]?.[locale] || role;
  if (locale === "en") {
    return [
      lesson &&
        `Lesson: ${lesson.subject ? `${lesson.subject.nameEn} (${hours})` : hours}`,
      `Roll call taken at: ${takenAt}${late ? ` on ${shortDate(takenOn)}` : ""}`,
      name && `Taken by: ${name}`,
      showPosition &&
        (subject ? `Subject: ${subject.nameEn}` : `Position: ${held}`),
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    lesson &&
      `Cours : ${lesson.subject ? `${lesson.subject.nameFr} (${hours})` : hours}`,
    `Heure de l'appel : ${takenAt}${late ? ` (le ${shortDate(takenOn)})` : ""}`,
    name && `Appel fait par : ${name}`,
    showPosition &&
      (subject ? `Matière : ${subject.nameFr}` : `Fonction : ${held}`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** "2026-12-24" → "24/12/2026" */
function shortDate(date: string): string {
  return date.split("-").reverse().join("/");
}

export function presenceTemplate(
  locale: NotificationLocale,
  p: RollCallContext & { corrected: "absence" | "lateness" | null }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, presence } = PHRASES[locale];
    return letter(
      `${presence.title} — ${p.studentName}`,
      hello,
      [
        presence.text({ ...p, date: dayIn(locale, p.date) }),
        p.corrected && presence.corrects[p.corrected],
      ]
        .filter(Boolean)
        .join(" "),
      rollCallDetails(locale, p)
    );
  }
  const date = shortDate(p.date);
  const details = rollCallDetails(locale, p);
  if (locale === "en") {
    return {
      subject: `Present — ${p.studentName}`,
      body: `Dear parent,\n\n${p.studentName} (${p.className}) was marked present on ${date}.${p.corrected ? ` This corrects the ${p.corrected} reported earlier.` : ""}\n\n${details}\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Présence — ${p.studentName}`,
    body: `Bonjour,\n\nPrésence confirmée pour ${p.studentName} (${p.className}) le ${date}.${p.corrected ? ` Ce message corrige ${p.corrected === "absence" ? "l'absence signalée" : "le retard signalé"} précédemment.` : ""}\n\n${details}\n\n— LYMANKONG`,
  };
}

export function latenessTemplate(
  locale: NotificationLocale,
  p: RollCallContext & { corrected: boolean }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, lateness } = PHRASES[locale];
    return letter(
      `${lateness.title} — ${p.studentName}`,
      hello,
      [
        lateness.text({ ...p, date: dayIn(locale, p.date) }),
        p.corrected && lateness.corrects,
      ]
        .filter(Boolean)
        .join(" "),
      rollCallDetails(locale, p)
    );
  }
  const date = shortDate(p.date);
  const details = rollCallDetails(locale, p);
  if (locale === "en") {
    return {
      subject: `Late — ${p.studentName}`,
      body: `Dear parent,\n\n${p.studentName} (${p.className}) arrived late on ${date}.${p.corrected ? " This corrects the absence reported earlier." : ""}\n\n${details}\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Retard — ${p.studentName}`,
    body: `Bonjour,\n\n${p.studentName} (${p.className}) est arrivé en retard le ${date}.${p.corrected ? " Ce message corrige l'absence signalée précédemment." : ""}\n\n${details}\n\n— LYMANKONG`,
  };
}

/** Sent when a student's card is scanned at the gate. */
export function arrivalTemplate(
  locale: NotificationLocale,
  p: { studentName: string; className: string; date: string; time: string }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, arrival } = PHRASES[locale];
    return letter(
      `${arrival.title} — ${p.studentName}`,
      hello,
      arrival.text({ ...p, date: dayIn(locale, p.date) })
    );
  }
  const date = shortDate(p.date);
  if (locale === "en") {
    return {
      subject: `Your child has arrived — ${p.studentName}`,
      body: `Dear parent,\n\n${p.studentName} (${p.className}) passed the school gate at ${p.time} on ${date}.\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Votre enfant est bien arrivé — ${p.studentName}`,
    body: `Bonjour,\n\n${p.studentName} (${p.className}) a passé le portail du lycée à ${p.time}, le ${date}.\n\n— LYMANKONG`,
  };
}

export function absenceTemplate(
  locale: NotificationLocale,
  p: RollCallContext & { justified: boolean }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, absence } = PHRASES[locale];
    return letter(
      `${absence.title} — ${p.studentName}`,
      hello,
      absence.text({ ...p, date: dayIn(locale, p.date) }),
      rollCallDetails(locale, p)
    );
  }
  const date = shortDate(p.date);
  const details = rollCallDetails(locale, p);
  if (locale === "en") {
    return {
      subject: `Absence recorded — ${p.studentName}`,
      body: `Dear parent,\n\nAn absence was recorded for ${p.studentName} (${p.className}) on ${date} — ${p.justified ? "justified" : "unjustified"}.\n\n${details}\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Absence enregistrée — ${p.studentName}`,
    body: `Bonjour,\n\nUne absence a été enregistrée pour ${p.studentName} (${p.className}) le ${date} — ${p.justified ? "justifiée" : "non justifiée"}.\n\n${details}\n\n— LYMANKONG`,
  };
}

/** The answer to a parent who explained an absence online. */
export function excuseTemplate(
  locale: NotificationLocale,
  p: {
    studentName: string;
    dates: string[];
    accepted: boolean;
    reply: string | null;
  }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, excuse } = PHRASES[locale];
    return letter(
      `${excuse.title(p.accepted)} — ${p.studentName}`,
      hello,
      excuse.text({
        ...p,
        dates: p.dates.map((date) => dayIn(locale, date)).join(", "),
      }),
      p.reply ? `${excuse.reason}: ${p.reply}` : undefined
    );
  }
  const dates = p.dates.map(shortDate).join(", ");
  if (locale === "en") {
    return {
      subject: `${p.accepted ? "Absence justified" : "Justification refused"} — ${p.studentName}`,
      body: `Dear parent,\n\nYour explanation for the absence of ${p.studentName} (${dates}) has been ${p.accepted ? "accepted. The absence is now justified" : "refused. The absence stays unjustified"}.${p.reply ? `\n\nReason: ${p.reply}` : ""}\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `${p.accepted ? "Absence justifiée" : "Justification refusée"} — ${p.studentName}`,
    body: `Bonjour,\n\nVotre justification pour l'absence de ${p.studentName} (${dates}) a été ${p.accepted ? "acceptée. L'absence est maintenant justifiée" : "refusée. L'absence reste non justifiée"}.${p.reply ? `\n\nMotif : ${p.reply}` : ""}\n\n— LYMANKONG`,
  };
}

/** Absence hours of a term, as entered on the report card. */
export function absenceHoursTemplate(
  locale: NotificationLocale,
  p: {
    studentName: string;
    termName: string;
    total: number | null;
    unjustified: number | null;
    corrected: boolean;
  }
): NotificationContent {
  if (isOther(locale)) {
    const termName = periodName(p.termName, locale);
    const { hello, hours } = PHRASES[locale];
    const written = (value: number) =>
      `${value.toLocaleString(locale)} ${hours.unit}`;
    const figures = [
      p.total !== null && `${hours.total} ${written(p.total)}`,
      p.unjustified !== null && `${hours.unjustified} ${written(p.unjustified)}`,
    ]
      .filter(Boolean)
      .join(", ");
    return letter(
      `${hours.title} — ${p.studentName} (${termName})`,
      hello,
      figures
        ? [hours.text({ ...p, termName, figures }), p.corrected && hours.replaces]
            .filter(Boolean)
            .join(" ")
        : hours.withdrawn({ ...p, termName })
    );
  }
  const hours = (value: number) =>
    `${value.toLocaleString(locale === "en" ? "en-GB" : "fr-FR")} h`;
  const cleared = p.total === null && p.unjustified === null;
  if (locale === "en") {
    const figures = [
      p.total !== null && `total ${hours(p.total)}`,
      p.unjustified !== null && `unjustified ${hours(p.unjustified)}`,
    ].filter(Boolean);
    return {
      subject: `Absence hours — ${p.studentName} (${p.termName})`,
      body: `Dear parent,\n\n${
        cleared
          ? `The absence hours reported earlier for ${p.studentName} — ${p.termName} have been withdrawn.`
          : `Absence hours for ${p.studentName} — ${p.termName}: ${figures.join(", ")}.${p.corrected ? " This replaces the hours reported earlier." : ""}`
      }\n\n— LYMANKONG`,
    };
  }
  const figures = [
    p.total !== null && `total ${hours(p.total)}`,
    p.unjustified !== null && `non justifiées ${hours(p.unjustified)}`,
  ].filter(Boolean);
  return {
    subject: `Heures d'absence — ${p.studentName} (${p.termName})`,
    body: `Bonjour,\n\n${
      cleared
        ? `Les heures d'absence signalées précédemment pour ${p.studentName} — ${p.termName} ont été annulées.`
        : `Heures d'absence de ${p.studentName} — ${p.termName} : ${figures.join(", ")}.${p.corrected ? " Ce message remplace les heures signalées précédemment." : ""}`
    }\n\n— LYMANKONG`,
  };
}

export function resultsTemplate(
  locale: NotificationLocale,
  p: {
    studentName: string;
    termName: string;
    average: number | null;
    rank: number | null;
    classSize: number;
  }
): NotificationContent {
  if (isOther(locale)) {
    const termName = periodName(p.termName, locale);
    const { hello, results } = PHRASES[locale];
    const average = p.average !== null ? p.average.toFixed(2) : "-";
    const rank = p.rank !== null ? `${p.rank}/${p.classSize}` : "-";
    return letter(
      `${results.title} — ${p.studentName} (${termName})`,
      hello,
      `${results.text({ ...p, termName })}\n${results.average}: ${average}/20 — ${results.rank}: ${rank}`
    );
  }
  const average = p.average !== null ? p.average.toFixed(2) : "-";
  const rank = p.rank !== null ? `${p.rank}/${p.classSize}` : "-";
  if (locale === "en") {
    return {
      subject: `Report card available — ${p.studentName} (${p.termName})`,
      body: `Dear parent,\n\nThe report card for ${p.studentName} — ${p.termName} is now available.\nAverage: ${average}/20 — Rank: ${rank}.\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Bulletin disponible — ${p.studentName} (${p.termName})`,
    body: `Bonjour,\n\nLe bulletin de ${p.studentName} — ${p.termName} est disponible.\nMoyenne : ${average}/20 — Rang : ${rank}.\n\n— LYMANKONG`,
  };
}

/** An evaluation sent by a teacher. The grade stays in the app. */
export function examTemplate(
  locale: NotificationLocale,
  p: { studentName: string; title: string; subject: string }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, exam } = PHRASES[locale];
    return letter(`${exam.title} — ${p.studentName} (${p.title})`, hello, exam.text(p));
  }
  if (locale === "en") {
    return {
      subject: `Evaluation available — ${p.studentName} (${p.title})`,
      body: `Dear parent,\n\n${p.subject}: the evaluation "${p.title}" taken by ${p.studentName} is available in your account.\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Épreuve disponible — ${p.studentName} (${p.title})`,
    body: `Bonjour,\n\n${p.subject} : l'épreuve « ${p.title} » passée par ${p.studentName} est disponible dans votre espace.\n\n— LYMANKONG`,
  };
}

export function honourTemplate(
  locale: NotificationLocale,
  change: HonourChange,
  p: { studentName: string; termName: string; average: number }
): NotificationContent {
  if (isOther(locale)) {
    const termName = periodName(p.termName, locale);
    const { hello, honour } = PHRASES[locale];
    const average = p.average.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return letter(
      `${honour[change].title} — ${p.studentName} (${termName})`,
      hello,
      honour[change].text({ ...p, termName, average })
    );
  }
  const about = `${p.studentName} (${p.termName})`;
  if (locale === "en") {
    const average = p.average.toFixed(2);
    const [title, text] = {
      issued: [
        "Roll of honour",
        `Congratulations! ${p.studentName} is on the roll of honour for ${p.termName}, with an average of ${average}/20.\nThe document can be viewed and printed from your parent space.`,
      ],
      corrected: [
        "Roll of honour updated",
        `The average of ${p.studentName} for ${p.termName} was corrected: it is now ${average}/20.\nThe new roll of honour in your parent space replaces the previous one.`,
      ],
      withdrawn: [
        "Roll of honour withdrawn",
        `After a correction of grades, the average of ${p.studentName} for ${p.termName} is below 12/20.\nThe roll of honour already sent is no longer valid. The school remains available for any question.`,
      ],
    }[change];
    return {
      subject: `${title} — ${about}`,
      body: `Dear parent,\n\n${text}\n\n— LYMANKONG`,
    };
  }
  const average = p.average.toFixed(2).replace(".", ",");
  const [title, text] = {
    issued: [
      "Tableau d'honneur",
      `Félicitations ! ${p.studentName} est au tableau d'honneur — ${p.termName}, avec une moyenne de ${average}/20.\nLe document est à consulter et à imprimer depuis votre espace parent.`,
    ],
    corrected: [
      "Tableau d'honneur mis à jour",
      `La moyenne de ${p.studentName} — ${p.termName} a été corrigée : elle est maintenant de ${average}/20.\nLe nouveau tableau d'honneur, dans votre espace parent, remplace le précédent.`,
    ],
    withdrawn: [
      "Tableau d'honneur retiré",
      `Après une correction de notes, la moyenne de ${p.studentName} — ${p.termName} est inférieure à 12/20.\nLe tableau d'honneur déjà envoyé n'est plus valable. Le lycée reste à votre disposition pour toute question.`,
    ],
  }[change];
  return {
    subject: `${title} — ${about}`,
    body: `Bonjour,\n\n${text}\n\n— LYMANKONG`,
  };
}

export function paymentTemplate(
  locale: NotificationLocale,
  p: { studentName: string; amount: number; receiptNumber: string }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, payment } = PHRASES[locale];
    return letter(
      `${payment.title} — ${p.studentName}`,
      hello,
      payment.text({
        studentName: p.studentName,
        amount: `${p.amount.toLocaleString("fr-FR")} FCFA`,
        receipt: p.receiptNumber,
      })
    );
  }
  const amount = `${p.amount.toLocaleString("fr-FR")} FCFA`;
  if (locale === "en") {
    return {
      subject: `Payment received — ${p.studentName}`,
      body: `Dear parent,\n\nWe confirm receipt of ${amount} for ${p.studentName} (receipt ${p.receiptNumber}).\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Paiement enregistré — ${p.studentName}`,
    body: `Bonjour,\n\nNous confirmons la réception de ${amount} pour ${p.studentName} (reçu ${p.receiptNumber}).\n\n— LYMANKONG`,
  };
}

export function feeReminderTemplate(
  locale: NotificationLocale,
  p: { studentName: string; overdueAmount: number }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, overdue } = PHRASES[locale];
    return letter(
      `${overdue.title} — ${p.studentName}`,
      hello,
      overdue.text({
        studentName: p.studentName,
        amount: `${p.overdueAmount.toLocaleString("fr-FR")} FCFA`,
      })
    );
  }
  const amount = `${p.overdueAmount.toLocaleString("fr-FR")} FCFA`;
  if (locale === "en") {
    return {
      subject: `Overdue fees — ${p.studentName}`,
      body: `Dear parent,\n\nThe fees for ${p.studentName} show an overdue balance of ${amount}. Please contact the bursar's office to regularise the situation.\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Frais en retard — ${p.studentName}`,
    body: `Bonjour,\n\nLes frais de ${p.studentName} présentent un solde en retard de ${amount}. Merci de vous rapprocher de l'intendance pour régulariser la situation.\n\n— LYMANKONG`,
  };
}

export function feeUpcomingTemplate(
  locale: NotificationLocale,
  p: { studentName: string; amount: number; label: string; dueDate: Date }
): NotificationContent {
  if (isOther(locale)) {
    const { hello, upcoming } = PHRASES[locale];
    return letter(
      `${upcoming.title} — ${p.studentName}`,
      hello,
      upcoming.text({
        studentName: p.studentName,
        amount: `${p.amount.toLocaleString("fr-FR")} FCFA`,
        label: p.label,
        date: new Intl.DateTimeFormat(locale, {
          dateStyle: "long",
          timeZone: "UTC",
        }).format(p.dueDate),
      })
    );
  }
  const amount = `${p.amount.toLocaleString("fr-FR")} FCFA`;
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(p.dueDate);
  if (locale === "en") {
    return {
      subject: `Payment due soon — ${p.studentName}`,
      body: `Dear parent,\n\nThe payment "${p.label}" for ${p.studentName}, ${amount}, is due on ${date}. If you have already paid, please ignore this message.\n\n— LYMANKONG`,
    };
  }
  return {
    subject: `Échéance proche — ${p.studentName}`,
    body: `Bonjour,\n\nLe versement « ${p.label} » de ${p.studentName}, soit ${amount}, est attendu le ${date}. Si vous l'avez déjà réglé, ne tenez pas compte de ce message.\n\n— LYMANKONG`,
  };
}

const ABOUT: Record<NotificationLocale, string> = {
  fr: "Concerne\u00a0: ",
  en: "About: ",
  es: "Sobre: ",
  de: "Betrifft: ",
  zh: "学生：",
  ar: "بخصوص: ",
};

/** Written by the bursar's office, in its own words. */
export function familyNoticeTemplate(
  locale: NotificationLocale,
  p: { studentName: string; subject: string; message: string }
): NotificationContent {
  return {
    subject: `${p.subject} — ${p.studentName}`,
    body: `${ABOUT[locale]}${p.studentName}\n\n${p.message}\n\n— LYMANKONG`,
  };
}

export function announcementTemplate(
  locale: NotificationLocale,
  p: { title: string; body: string }
): NotificationContent {
  if (isOther(locale)) {
    return {
      subject: `${PHRASES[locale].announcement}: ${p.title}`,
      body: p.body,
    };
  }
  return locale === "en"
    ? { subject: `Announcement: ${p.title}`, body: p.body }
    : { subject: `Annonce : ${p.title}`, body: p.body };
}
