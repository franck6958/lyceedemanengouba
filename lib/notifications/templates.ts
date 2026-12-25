import type { UserRole } from "@/lib/generated/prisma/client";
import type { HonourChange } from "@/lib/honour-rules";

export type NotificationLocale = "fr" | "en";

export type NotificationContent = { subject: string; body: string };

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
  const held =
    (role !== "enseignant" && position) || STAFF_ROLES[role]?.[locale] || role;
  const hours = lesson && `${lesson.startTime} - ${lesson.endTime}`;
  // The subject is already in the line of the lesson.
  const showPosition = !lesson || role !== "enseignant";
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

export function honourTemplate(
  locale: NotificationLocale,
  change: HonourChange,
  p: { studentName: string; termName: string; average: number }
): NotificationContent {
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

export function announcementTemplate(
  locale: NotificationLocale,
  p: { title: string; body: string }
): NotificationContent {
  return locale === "en"
    ? { subject: `Announcement: ${p.title}`, body: p.body }
    : { subject: `Annonce : ${p.title}`, body: p.body };
}
