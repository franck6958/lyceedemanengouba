export type NotificationLocale = "fr" | "en";

export type NotificationContent = { subject: string; body: string };

export function absenceTemplate(
  locale: NotificationLocale,
  p: { studentName: string; date: string; justified: boolean }
): NotificationContent {
  if (locale === "en") {
    return {
      subject: `Absence recorded — ${p.studentName}`,
      body: `Dear parent,\n\nAn absence was recorded for ${p.studentName} on ${p.date} (${p.justified ? "justified" : "unjustified"}).\n\n— EDUBINKONGSAMBA`,
    };
  }
  return {
    subject: `Absence enregistrée — ${p.studentName}`,
    body: `Bonjour,\n\nUne absence a été enregistrée pour ${p.studentName} le ${p.date} (${p.justified ? "justifiée" : "non justifiée"}).\n\n— EDUBINKONGSAMBA`,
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
      body: `Dear parent,\n\nThe report card for ${p.studentName} — ${p.termName} is now available.\nAverage: ${average}/20 — Rank: ${rank}.\n\n— EDUBINKONGSAMBA`,
    };
  }
  return {
    subject: `Bulletin disponible — ${p.studentName} (${p.termName})`,
    body: `Bonjour,\n\nLe bulletin de ${p.studentName} — ${p.termName} est disponible.\nMoyenne : ${average}/20 — Rang : ${rank}.\n\n— EDUBINKONGSAMBA`,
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
      body: `Dear parent,\n\nWe confirm receipt of ${amount} for ${p.studentName} (receipt ${p.receiptNumber}).\n\n— EDUBINKONGSAMBA`,
    };
  }
  return {
    subject: `Paiement enregistré — ${p.studentName}`,
    body: `Bonjour,\n\nNous confirmons la réception de ${amount} pour ${p.studentName} (reçu ${p.receiptNumber}).\n\n— EDUBINKONGSAMBA`,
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
      body: `Dear parent,\n\nThe fees for ${p.studentName} show an overdue balance of ${amount}. Please contact the bursar's office to regularise the situation.\n\n— EDUBINKONGSAMBA`,
    };
  }
  return {
    subject: `Frais en retard — ${p.studentName}`,
    body: `Bonjour,\n\nLes frais de ${p.studentName} présentent un solde en retard de ${amount}. Merci de vous rapprocher de l'intendance pour régulariser la situation.\n\n— EDUBINKONGSAMBA`,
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
