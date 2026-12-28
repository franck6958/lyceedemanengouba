import type { AppLocale } from "@/i18n/routing";
import type { HonourChange } from "@/lib/honour-rules";

/*
 * What templates.ts writes in French and in English, in the other languages of
 * the site. Two things are read back from these texts and must stay: the title
 * ends with the term in brackets, and the report card message reads
 * "…: 12.50/20 — Rank: 3/40" with one word before the rank.
 */

export type OtherLocale = Exclude<AppLocale, "fr" | "en">;

export const isOther = (locale: AppLocale): locale is OtherLocale =>
  locale !== "fr" && locale !== "en";

/** "2026-12-24" as it is written in each language. */
export const dayIn = (locale: OtherLocale, date: string) =>
  locale === "zh"
    ? date
    : date
        .split("-")
        .reverse()
        .join(locale === "de" ? "." : "/");

type Child = { studentName: string; className: string };
type OnDay = Child & { date: string };
type InTerm = { studentName: string; termName: string };

export type Phrases = {
  hello: string;
  roles: {
    super_admin: string;
    direction: string;
    censeur: string;
    secretariat: string;
    enseignant: string;
  };
  rollCall: {
    lesson: string;
    takenAt: string;
    takenBy: string;
    subject: string;
    position: string;
    enteredOn: (date: string) => string;
  };
  presence: {
    title: string;
    text: (p: OnDay) => string;
    corrects: { absence: string; lateness: string };
  };
  lateness: { title: string; text: (p: OnDay) => string; corrects: string };
  arrival: { title: string; text: (p: OnDay & { time: string }) => string };
  absence: {
    title: string;
    text: (p: OnDay & { justified: boolean }) => string;
  };
  excuse: {
    title: (accepted: boolean) => string;
    text: (p: {
      studentName: string;
      dates: string;
      accepted: boolean;
    }) => string;
    reason: string;
  };
  hours: {
    title: string;
    unit: string;
    total: string;
    unjustified: string;
    text: (p: InTerm & { figures: string }) => string;
    withdrawn: (p: InTerm) => string;
    replaces: string;
  };
  results: {
    title: string;
    text: (p: InTerm) => string;
    average: string;
    rank: string;
  };
  exam: {
    title: string;
    text: (p: { studentName: string; title: string; subject: string }) => string;
  };
  honour: Record<
    HonourChange,
    { title: string; text: (p: InTerm & { average: string }) => string }
  >;
  payment: {
    title: string;
    text: (p: { studentName: string; amount: string; receipt: string }) => string;
  };
  overdue: {
    title: string;
    text: (p: { studentName: string; amount: string }) => string;
  };
  upcoming: {
    title: string;
    text: (p: {
      studentName: string;
      amount: string;
      label: string;
      date: string;
    }) => string;
  };
  announcement: string;
};

export const PHRASES: Record<OtherLocale, Phrases> = {
  es: {
    hello: "Estimada familia:",
    roles: {
      super_admin: "Administración",
      direction: "Dirección",
      censeur: "Jefatura de disciplina",
      secretariat: "Secretaría",
      enseignant: "Docente",
    },
    rollCall: {
      lesson: "Clase",
      takenAt: "Hora del control de asistencia",
      takenBy: "Realizado por",
      subject: "Asignatura",
      position: "Cargo",
      enteredOn: (date) => ` (el ${date})`,
    },
    presence: {
      title: "Presencia",
      text: (p) =>
        `Se confirma la presencia de ${p.studentName} (${p.className}) el ${p.date}.`,
      corrects: {
        absence: "Este mensaje corrige la ausencia comunicada anteriormente.",
        lateness: "Este mensaje corrige el retraso comunicado anteriormente.",
      },
    },
    lateness: {
      title: "Retraso",
      text: (p) =>
        `${p.studentName} (${p.className}) llegó con retraso el ${p.date}.`,
      corrects: "Este mensaje corrige la ausencia comunicada anteriormente.",
    },
    arrival: {
      title: "Su hijo o hija ha llegado",
      text: (p) =>
        `${p.studentName} (${p.className}) pasó por la entrada del instituto a las ${p.time} del ${p.date}.`,
    },
    absence: {
      title: "Ausencia registrada",
      text: (p) =>
        `Se ha registrado una ausencia de ${p.studentName} (${p.className}) el ${p.date} — ${p.justified ? "justificada" : "sin justificar"}.`,
    },
    excuse: {
      title: (accepted) =>
        accepted ? "Ausencia justificada" : "Justificación rechazada",
      text: (p) =>
        `Su justificación de la ausencia de ${p.studentName} (${p.dates}) ha sido ${p.accepted ? "aceptada. La ausencia queda justificada" : "rechazada. La ausencia sigue sin justificar"}.`,
      reason: "Motivo",
    },
    hours: {
      title: "Horas de ausencia",
      unit: "h",
      total: "total",
      unjustified: "sin justificar",
      text: (p) =>
        `Horas de ausencia de ${p.studentName} — ${p.termName}: ${p.figures}.`,
      withdrawn: (p) =>
        `Las horas de ausencia comunicadas anteriormente de ${p.studentName} — ${p.termName} han sido anuladas.`,
      replaces: "Este mensaje sustituye las horas comunicadas anteriormente.",
    },
    results: {
      title: "Boletín disponible",
      text: (p) =>
        `El boletín de ${p.studentName} — ${p.termName} ya está disponible.`,
      average: "Media",
      rank: "Puesto",
    },
    exam: {
      title: "Evaluación disponible",
      text: (p) =>
        `${p.subject}: la evaluación «${p.title}» de ${p.studentName} está disponible en su espacio.`,
    },
    honour: {
      issued: {
        title: "Cuadro de honor",
        text: (p) =>
          `¡Enhorabuena! ${p.studentName} figura en el cuadro de honor — ${p.termName}, con una media de ${p.average}/20.\nPuede consultar e imprimir el documento desde su espacio familiar.`,
      },
      corrected: {
        title: "Cuadro de honor actualizado",
        text: (p) =>
          `La media de ${p.studentName} — ${p.termName} ha sido corregida: ahora es de ${p.average}/20.\nEl nuevo cuadro de honor, en su espacio familiar, sustituye al anterior.`,
      },
      withdrawn: {
        title: "Cuadro de honor retirado",
        text: (p) =>
          `Tras una corrección de notas, la media de ${p.studentName} — ${p.termName} es inferior a 12/20.\nEl cuadro de honor ya enviado deja de ser válido. El instituto queda a su disposición para cualquier pregunta.`,
      },
    },
    payment: {
      title: "Pago registrado",
      text: (p) =>
        `Confirmamos la recepción de ${p.amount} para ${p.studentName} (recibo ${p.receipt}).`,
    },
    overdue: {
      title: "Pago atrasado",
      text: (p) =>
        `Los gastos escolares de ${p.studentName} presentan un saldo atrasado de ${p.amount}. Le rogamos que se ponga en contacto con la intendencia para regularizar la situación.`,
    },
    upcoming: {
      title: "Próximo vencimiento",
      text: (p) =>
        `El pago «${p.label}» de ${p.studentName}, por un importe de ${p.amount}, vence el ${p.date}. Si ya lo ha realizado, no tenga en cuenta este mensaje.`,
    },
    announcement: "Anuncio",
  },
  de: {
    hello: "Liebe Eltern,",
    roles: {
      super_admin: "Verwaltung",
      direction: "Schulleitung",
      censeur: "Schulaufsicht",
      secretariat: "Sekretariat",
      enseignant: "Lehrkraft",
    },
    rollCall: {
      lesson: "Unterricht",
      takenAt: "Anwesenheit erfasst um",
      takenBy: "Erfasst von",
      subject: "Fach",
      position: "Funktion",
      enteredOn: (date) => ` (am ${date})`,
    },
    presence: {
      title: "Anwesend",
      text: (p) =>
        `Die Anwesenheit von ${p.studentName} (${p.className}) am ${p.date} wurde bestätigt.`,
      corrects: {
        absence: "Diese Nachricht berichtigt die zuvor gemeldete Abwesenheit.",
        lateness: "Diese Nachricht berichtigt die zuvor gemeldete Verspätung.",
      },
    },
    lateness: {
      title: "Verspätung",
      text: (p) =>
        `${p.studentName} (${p.className}) ist am ${p.date} zu spät gekommen.`,
      corrects: "Diese Nachricht berichtigt die zuvor gemeldete Abwesenheit.",
    },
    arrival: {
      title: "Ihr Kind ist angekommen",
      text: (p) =>
        `${p.studentName} (${p.className}) hat das Schultor am ${p.date} um ${p.time} Uhr passiert.`,
    },
    absence: {
      title: "Abwesenheit erfasst",
      text: (p) =>
        `Für ${p.studentName} (${p.className}) wurde am ${p.date} eine Abwesenheit erfasst — ${p.justified ? "entschuldigt" : "unentschuldigt"}.`,
    },
    excuse: {
      title: (accepted) =>
        accepted ? "Abwesenheit entschuldigt" : "Entschuldigung abgelehnt",
      text: (p) =>
        `Ihre Entschuldigung für die Abwesenheit von ${p.studentName} (${p.dates}) wurde ${p.accepted ? "angenommen. Die Abwesenheit gilt nun als entschuldigt" : "abgelehnt. Die Abwesenheit bleibt unentschuldigt"}.`,
      reason: "Grund",
    },
    hours: {
      title: "Fehlstunden",
      unit: "Std.",
      total: "insgesamt",
      unjustified: "unentschuldigt",
      text: (p) =>
        `Fehlstunden von ${p.studentName} — ${p.termName}: ${p.figures}.`,
      withdrawn: (p) =>
        `Die zuvor gemeldeten Fehlstunden von ${p.studentName} — ${p.termName} wurden zurückgezogen.`,
      replaces: "Diese Nachricht ersetzt die zuvor gemeldeten Stunden.",
    },
    results: {
      title: "Zeugnis verfügbar",
      text: (p) =>
        `Das Zeugnis von ${p.studentName} — ${p.termName} ist jetzt verfügbar.`,
      average: "Durchschnitt",
      rank: "Rang",
    },
    exam: {
      title: "Klassenarbeit verfügbar",
      text: (p) =>
        `${p.subject}: Die Arbeit „${p.title}“ von ${p.studentName} ist in Ihrem Konto verfügbar.`,
    },
    honour: {
      issued: {
        title: "Ehrentafel",
        text: (p) =>
          `Herzlichen Glückwunsch! ${p.studentName} steht auf der Ehrentafel — ${p.termName}, mit einem Durchschnitt von ${p.average}/20.\nDas Dokument können Sie in Ihrem Elternbereich ansehen und ausdrucken.`,
      },
      corrected: {
        title: "Ehrentafel aktualisiert",
        text: (p) =>
          `Der Durchschnitt von ${p.studentName} — ${p.termName} wurde berichtigt: Er beträgt nun ${p.average}/20.\nDie neue Ehrentafel in Ihrem Elternbereich ersetzt die bisherige.`,
      },
      withdrawn: {
        title: "Ehrentafel zurückgezogen",
        text: (p) =>
          `Nach einer Notenkorrektur liegt der Durchschnitt von ${p.studentName} — ${p.termName} unter 12/20.\nDie bereits gesendete Ehrentafel ist nicht mehr gültig. Bei Fragen steht Ihnen die Schule gerne zur Verfügung.`,
      },
    },
    payment: {
      title: "Zahlung eingegangen",
      text: (p) =>
        `Wir bestätigen den Eingang von ${p.amount} für ${p.studentName} (Quittung ${p.receipt}).`,
    },
    overdue: {
      title: "Zahlung überfällig",
      text: (p) =>
        `Bei den Schulgebühren von ${p.studentName} ist ein Betrag von ${p.amount} überfällig. Bitte wenden Sie sich an die Zahlstelle der Schule, um dies zu regeln.`,
    },
    upcoming: {
      title: "Zahlung bald fällig",
      text: (p) =>
        `Die Zahlung „${p.label}“ für ${p.studentName} in Höhe von ${p.amount} ist am ${p.date} fällig. Wenn Sie bereits bezahlt haben, können Sie diese Nachricht ignorieren.`,
    },
    announcement: "Mitteilung",
  },
  zh: {
    hello: "尊敬的家长：",
    roles: {
      super_admin: "行政处",
      direction: "校长室",
      censeur: "教务与纪律处",
      secretariat: "秘书处",
      enseignant: "教师",
    },
    rollCall: {
      lesson: "课程",
      takenAt: "点名时间",
      takenBy: "点名人",
      subject: "科目",
      position: "职务",
      enteredOn: (date) => `（${date}）`,
    },
    presence: {
      title: "已到校",
      text: (p) => `${p.studentName}（${p.className}）于 ${p.date} 已确认出勤。`,
      corrects: {
        absence: "本消息更正此前通知的缺勤。",
        lateness: "本消息更正此前通知的迟到。",
      },
    },
    lateness: {
      title: "迟到",
      text: (p) => `${p.studentName}（${p.className}）于 ${p.date} 迟到。`,
      corrects: "本消息更正此前通知的缺勤。",
    },
    arrival: {
      title: "您的孩子已到校",
      text: (p) =>
        `${p.studentName}（${p.className}）于 ${p.date} ${p.time} 进入校门。`,
    },
    absence: {
      title: "缺勤记录",
      text: (p) =>
        `${p.studentName}（${p.className}）于 ${p.date} 被记为缺勤 — ${p.justified ? "已说明理由" : "未说明理由"}。`,
    },
    excuse: {
      title: (accepted) => (accepted ? "缺勤理由已接受" : "缺勤理由未接受"),
      text: (p) =>
        `您为 ${p.studentName} 的缺勤（${p.dates}）提交的说明${p.accepted ? "已被接受，该缺勤现已视为有正当理由" : "未被接受，该缺勤仍视为无正当理由"}。`,
      reason: "原因",
    },
    hours: {
      title: "缺勤课时",
      unit: "小时",
      total: "共计",
      unjustified: "无正当理由",
      text: (p) =>
        `${p.studentName} 的缺勤课时 — ${p.termName}：${p.figures}。`,
      withdrawn: (p) =>
        `此前通知的 ${p.studentName} — ${p.termName} 的缺勤课时已撤销。`,
      replaces: "本消息取代此前通知的课时。",
    },
    results: {
      title: "成绩单已发布",
      text: (p) => `${p.studentName} — ${p.termName} 的成绩单现已可以查看。`,
      average: "平均分",
      rank: "名次",
    },
    exam: {
      title: "试卷已发布",
      text: (p) =>
        `${p.subject}：${p.studentName} 参加的测验“${p.title}”现可在您的账户中查看。`,
    },
    honour: {
      issued: {
        title: "光荣榜",
        text: (p) =>
          `恭喜！${p.studentName} 以平均分 ${p.average}/20 登上光荣榜 — ${p.termName}。\n您可以在家长空间查看并打印该文件。`,
      },
      corrected: {
        title: "光荣榜已更新",
        text: (p) =>
          `${p.studentName} — ${p.termName} 的平均分已更正，现为 ${p.average}/20。\n家长空间中的新光荣榜文件取代之前的文件。`,
      },
      withdrawn: {
        title: "光荣榜已撤回",
        text: (p) =>
          `成绩更正后，${p.studentName} — ${p.termName} 的平均分低于 12/20。\n此前发送的光荣榜文件不再有效。如有疑问，欢迎联系学校。`,
      },
    },
    payment: {
      title: "已收到付款",
      text: (p) =>
        `我们确认已收到 ${p.studentName} 的付款 ${p.amount}（收据 ${p.receipt}）。`,
    },
    overdue: {
      title: "费用逾期",
      text: (p) =>
        `${p.studentName} 的学费有 ${p.amount} 逾期未付。请联系学校财务处办理。`,
    },
    upcoming: {
      title: "付款即将到期",
      text: (p) =>
        `${p.studentName} 的款项“${p.label}”，金额 ${p.amount}，将于 ${p.date} 到期。如已付款，请忽略本消息。`,
    },
    announcement: "公告",
  },
  ar: {
    hello: "السادة أولياء الأمور،",
    roles: {
      super_admin: "الإدارة",
      direction: "مكتب المدير",
      censeur: "مكتب النظام والمراقبة",
      secretariat: "الأمانة",
      enseignant: "أستاذ",
    },
    rollCall: {
      lesson: "الحصة",
      takenAt: "وقت تسجيل الحضور",
      takenBy: "سجّله",
      subject: "المادة",
      position: "الوظيفة",
      enteredOn: (date) => ` (بتاريخ ${date})`,
    },
    presence: {
      title: "حضور",
      text: (p) =>
        `تم تأكيد حضور ${p.studentName} (${p.className}) بتاريخ ${p.date}.`,
      corrects: {
        absence: "هذه الرسالة تصحح الغياب المبلَّغ عنه سابقًا.",
        lateness: "هذه الرسالة تصحح التأخر المبلَّغ عنه سابقًا.",
      },
    },
    lateness: {
      title: "تأخر",
      text: (p) =>
        `تم تسجيل تأخر ${p.studentName} (${p.className}) بتاريخ ${p.date}.`,
      corrects: "هذه الرسالة تصحح الغياب المبلَّغ عنه سابقًا.",
    },
    arrival: {
      title: "وصول التلميذ إلى المدرسة",
      text: (p) =>
        `تم تسجيل دخول ${p.studentName} (${p.className}) من بوابة الثانوية على الساعة ${p.time} بتاريخ ${p.date}.`,
    },
    absence: {
      title: "تسجيل غياب",
      text: (p) =>
        `تم تسجيل غياب ${p.studentName} (${p.className}) بتاريخ ${p.date} — ${p.justified ? "مبرَّر" : "غير مبرَّر"}.`,
    },
    excuse: {
      title: (accepted) => (accepted ? "تم تبرير الغياب" : "رُفض التبرير"),
      text: (p) =>
        `تبريركم لغياب ${p.studentName} (${p.dates}) ${p.accepted ? "تم قبوله. أصبح الغياب مبرَّرًا" : "تم رفضه. يبقى الغياب غير مبرَّر"}.`,
      reason: "السبب",
    },
    hours: {
      title: "ساعات الغياب",
      unit: "س",
      total: "المجموع",
      unjustified: "غير مبرَّرة",
      text: (p) =>
        `ساعات غياب ${p.studentName} — ${p.termName}: ${p.figures}.`,
      withdrawn: (p) =>
        `أُلغيت ساعات الغياب المبلَّغ عنها سابقًا بخصوص ${p.studentName} — ${p.termName}.`,
      replaces: "هذه الرسالة تحل محل الساعات المبلَّغ عنها سابقًا.",
    },
    results: {
      title: "كشف النقاط متاح",
      text: (p) => `كشف نقاط ${p.studentName} — ${p.termName} متاح الآن.`,
      average: "المعدل",
      rank: "الرتبة",
    },
    exam: {
      title: "الاختبار متاح",
      text: (p) =>
        `${p.subject}: اختبار "${p.title}" الذي اجتازه ${p.studentName} متاح الآن في حسابك.`,
    },
    honour: {
      issued: {
        title: "لوحة الشرف",
        text: (p) =>
          `تهانينا! ${p.studentName} في لوحة الشرف — ${p.termName}، بمعدل ${p.average}/20.\nيمكنكم الاطلاع على الوثيقة وطباعتها من فضاء الأولياء.`,
      },
      corrected: {
        title: "تحديث لوحة الشرف",
        text: (p) =>
          `تم تصحيح معدل ${p.studentName} — ${p.termName}: أصبح الآن ${p.average}/20.\nلوحة الشرف الجديدة في فضاء الأولياء تحل محل السابقة.`,
      },
      withdrawn: {
        title: "سحب لوحة الشرف",
        text: (p) =>
          `بعد تصحيح النقاط، أصبح معدل ${p.studentName} — ${p.termName} أقل من 12/20.\nلوحة الشرف المرسلة سابقًا لم تعد صالحة. تبقى الثانوية رهن إشارتكم لأي سؤال.`,
      },
    },
    payment: {
      title: "تم تسجيل الدفع",
      text: (p) =>
        `نؤكد استلام ${p.amount} لفائدة ${p.studentName} (الإيصال ${p.receipt}).`,
    },
    overdue: {
      title: "رسوم متأخرة",
      text: (p) =>
        `يوجد مبلغ متأخر قدره ${p.amount} من رسوم ${p.studentName}. يرجى الاتصال بالمصلحة المالية للثانوية لتسوية الوضعية.`,
    },
    upcoming: {
      title: "اقتراب موعد الدفع",
      text: (p) =>
        `الدفعة «${p.label}» الخاصة بـ ${p.studentName}، وقدرها ${p.amount}، مستحقة يوم ${p.date}. إذا سبق لكم دفعها فلا تأخذوا هذه الرسالة بعين الاعتبار.`,
    },
    announcement: "إعلان",
  },
};
