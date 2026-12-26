import type { OtherLocale } from "@/lib/notifications/other-languages";
import type { Correction, Text } from "./messages";

/*
 * What messages.ts writes in French and in English, in the other languages of
 * the site. SMS are not here: most of these alphabets make them much longer,
 * so they stay in French.
 */

type Lesson = {
  /** Lesson, class, day and time on one line. */
  details: string;
  teacher: string;
  /** "Mr X", as the letter begins. */
  name: string;
  subject: string;
  className: string;
  day: string;
  startTime: string;
  endTime: string;
};
type Due = { day: string; time: string };

type Texts = {
  name: (civility: "M." | "Mme" | null, teacher: string) => string;
  alert: (l: Lesson, p: { announced: boolean }) => Text;
  notice: (l: Lesson, p: { seen: boolean; due: Due; school: string }) => Text;
  reminder: (l: Lesson, p: { due: Due; school: string }) => Text;
  correction: (l: Lesson, c: Correction, p: { toTeacher: boolean }) => Text;
  unjustified: (l: Lesson, p: { toTeacher: boolean }) => Text;
  received: (p: { teacher: string; announced: boolean }) => Text;
  answer: (p: {
    accepted: boolean;
    announced: boolean;
    reply: string | null;
    day: string;
  }) => Text;
};

const lines = (...parts: (string | null | false)[]) =>
  parts.filter(Boolean).join("\n");

export const TEXTS: Record<OtherLocale, Texts> = {
  es: {
    name: (c, teacher) =>
      `${c === "M." ? "Sr." : c === "Mme" ? "Sra." : "Sr./Sra."} ${teacher}`,
    alert: (l, p) => ({
      subject: `Docente ausente: ${l.teacher}`,
      body: `${l.details}\n${p.announced ? "Ausencia anunciada con antelación: por examinar." : "Sin registro de llegada. Por confirmar en el lugar."}`,
    }),
    notice: (l, p) => {
      const lesson = `clase de ${l.subject}, grupo ${l.className}, del ${l.day} de ${l.startTime} a ${l.endTime}`;
      return {
        subject: `Ausencia en la clase del ${l.day}`,
        body: `${l.name}, ${
          p.seen
            ? `se ha constatado su ausencia en la ${lesson}. Hasta la fecha no se ha recibido ninguna justificación.`
            : `no se ha registrado su llegada a la ${lesson}. Si estuvo presente, comuníquelo a la jefatura de disciplina.`
        } Le rogamos que envíe su justificación a la administración antes del ${p.due.day} a las ${p.due.time}.\n\nLa Administración, ${p.school}`,
      };
    },
    reminder: (l, p) => ({
      subject: `Recordatorio: ausencia del ${l.day} por justificar`,
      body: `${l.name}, no se ha recibido ninguna justificación de su ausencia: ${l.details}. Después del ${p.due.day} a las ${p.due.time}, se registrará como no justificada.\n\nLa Administración, ${p.school}`,
    }),
    correction: (l, c, p) => {
      const now = {
        present: "presente",
        late: `con ${c.lateMinutes ?? 0} min de retraso`,
        cancelled: "alerta anulada",
      }[c.status];
      return {
        subject: p.toTeacher
          ? `Corrección: ausencia del ${l.day} anulada`
          : `Corrección: ${l.teacher}, ${now}`,
        body: `${l.details}\n${c.byCheckIn ? "El registro llegó después de la alerta. " : ""}Nuevo estado: ${now}. ${p.toTeacher ? "No tiene que enviar nada." : "La ausencia comunicada antes ya no cuenta."}`,
      };
    },
    unjustified: (l, p) => ({
      subject: p.toTeacher
        ? `Ausencia del ${l.day}: no justificada`
        : `Ausencia no justificada: ${l.teacher}`,
      body: `${l.details}\nNo se recibió ninguna justificación en el plazo.${p.toTeacher ? " Todavía puede enviar una." : ""}`,
    }),
    received: (p) => ({
      subject: `${p.announced ? "Ausencia anunciada" : "Justificación por examinar"}: ${p.teacher}`,
      body: "Abra la aplicación para aceptarla o rechazarla.",
    }),
    answer: (p) => ({
      subject: `Su ${p.announced ? "solicitud de ausencia" : "justificación"} (${p.day}) ha sido ${p.accepted ? "aceptada" : "rechazada"}`,
      body:
        lines(
          p.reply && `La administración escribe: ${p.reply}`,
          !p.accepted &&
            (p.announced
              ? "Se le espera en sus clases."
              : "La ausencia queda registrada como no justificada. Puede enviar otra justificación.")
        ) || "No tiene que hacer nada más.",
    }),
  },
  de: {
    name: (c, teacher) =>
      `${c === "M." ? "Herr" : c === "Mme" ? "Frau" : "Herr/Frau"} ${teacher}`,
    alert: (l, p) => ({
      subject: `Lehrkraft abwesend: ${l.teacher}`,
      body: `${l.details}\n${p.announced ? "Vorher angekündigte Abwesenheit: zu prüfen." : "Keine Anmeldung erfasst. Vor Ort zu bestätigen."}`,
    }),
    notice: (l, p) => {
      const lesson = `${l.subject}, Klasse ${l.className}, am ${l.day} von ${l.startTime} bis ${l.endTime} Uhr`;
      return {
        subject: `Abwesenheit im Unterricht am ${l.day}`,
        body: `${l.name}, ${
          p.seen
            ? `Ihre Abwesenheit im Unterricht (${lesson}) wurde festgestellt. Bisher ist keine Begründung eingegangen.`
            : `für Ihren Unterricht (${lesson}) wurde keine Anmeldung erfasst. Falls Sie anwesend waren, melden Sie es bitte der Schulaufsicht.`
        } Bitte senden Sie der Verwaltung Ihre Begründung bis zum ${p.due.day} um ${p.due.time} Uhr.\n\nDie Verwaltung, ${p.school}`,
      };
    },
    reminder: (l, p) => ({
      subject: `Erinnerung: Abwesenheit vom ${l.day} zu begründen`,
      body: `${l.name}, für Ihre Abwesenheit ist keine Begründung eingegangen: ${l.details}. Nach dem ${p.due.day} um ${p.due.time} Uhr wird sie als unentschuldigt erfasst.\n\nDie Verwaltung, ${p.school}`,
    }),
    correction: (l, c, p) => {
      const now = {
        present: "anwesend",
        late: `${c.lateMinutes ?? 0} Min. verspätet`,
        cancelled: "Meldung aufgehoben",
      }[c.status];
      return {
        subject: p.toTeacher
          ? `Berichtigung: Abwesenheit vom ${l.day} aufgehoben`
          : `Berichtigung: ${l.teacher}, ${now}`,
        body: `${l.details}\n${c.byCheckIn ? "Die Anmeldung kam nach der Meldung an. " : ""}Neuer Stand: ${now}. ${p.toTeacher ? "Sie müssen nichts einsenden." : "Die zuvor gemeldete Abwesenheit gilt nicht mehr."}`,
      };
    },
    unjustified: (l, p) => ({
      subject: p.toTeacher
        ? `Abwesenheit vom ${l.day}: unentschuldigt`
        : `Unentschuldigte Abwesenheit: ${l.teacher}`,
      body: `${l.details}\nEs ist keine Begründung fristgerecht eingegangen.${p.toTeacher ? " Sie können noch eine senden." : ""}`,
    }),
    received: (p) => ({
      subject: `${p.announced ? "Angekündigte Abwesenheit" : "Begründung zu prüfen"}: ${p.teacher}`,
      body: "Öffnen Sie die Anwendung, um sie anzunehmen oder abzulehnen.",
    }),
    answer: (p) => ({
      subject: `${p.announced ? "Ihr Abwesenheitsantrag" : "Ihre Begründung"} (${p.day}) wurde ${p.accepted ? "angenommen" : "abgelehnt"}`,
      body:
        lines(
          p.reply && `Die Verwaltung schreibt: ${p.reply}`,
          !p.accepted &&
            (p.announced
              ? "Sie werden zu Ihrem Unterricht erwartet."
              : "Die Abwesenheit ist als unentschuldigt erfasst. Sie können eine weitere Begründung senden.")
        ) || "Sie müssen nichts weiter tun.",
    }),
  },
  zh: {
    name: (_, teacher) => `${teacher} 老师`,
    alert: (l, p) => ({
      subject: `教师缺勤: ${l.teacher}`,
      body: `${l.details}\n${p.announced ? "已提前申请缺勤，待审核。" : "没有签到记录，请到现场确认。"}`,
    }),
    notice: (l, p) => {
      const lesson = `${l.day} ${l.startTime} 至 ${l.endTime}，${l.className} 班的${l.subject}课`;
      return {
        subject: `${l.day} 课程缺勤`,
        body: `${l.name}：${
          p.seen
            ? `经确认，您缺席了${lesson}。至今未收到任何说明。`
            : `系统没有您在${lesson}的签到记录。如果您当时在场，请告知纪律处。`
        }请在 ${p.due.day} ${p.due.time} 之前向行政处提交说明。\n\n行政处，${p.school}`,
      };
    },
    reminder: (l, p) => ({
      subject: `提醒: ${l.day} 的缺勤待说明`,
      body: `${l.name}：尚未收到您对以下缺勤的说明：${l.details}。${p.due.day} ${p.due.time} 之后，将记为无正当理由缺勤。\n\n行政处，${p.school}`,
    }),
    correction: (l, c, p) => {
      const now = {
        present: "已到",
        late: `迟到 ${c.lateMinutes ?? 0} 分钟`,
        cancelled: "提醒已取消",
      }[c.status];
      return {
        subject: p.toTeacher
          ? `更正: ${l.day} 的缺勤已撤销`
          : `更正: ${l.teacher}，${now}`,
        body: `${l.details}\n${c.byCheckIn ? "签到记录在提醒之后才收到。" : ""}新状态：${now}。${p.toTeacher ? "您无需提交任何材料。" : "此前通知的缺勤不再有效。"}`,
      };
    },
    unjustified: (l, p) => ({
      subject: p.toTeacher
        ? `${l.day} 的缺勤: 无正当理由`
        : `无正当理由缺勤: ${l.teacher}`,
      body: `${l.details}\n未在期限内收到说明。${p.toTeacher ? "您仍可以提交说明。" : ""}`,
    }),
    received: (p) => ({
      subject: `${p.announced ? "缺勤申请" : "待审核的说明"}: ${p.teacher}`,
      body: "请打开应用接受或拒绝。",
    }),
    answer: (p) => ({
      subject: `您的${p.announced ? "缺勤申请" : "说明"}（${p.day}）${p.accepted ? "已被接受" : "未被接受"}`,
      body:
        lines(
          p.reply && `行政处回复：${p.reply}`,
          !p.accepted &&
            (p.announced
              ? "请您按时上课。"
              : "该缺勤已记为无正当理由。您可以提交另一份说明。")
        ) || "您无需再做任何事。",
    }),
  },
  ar: {
    name: (c, teacher) =>
      `${c === "M." ? "السيد" : c === "Mme" ? "السيدة" : "السيد(ة)"} ${teacher}`,
    alert: (l, p) => ({
      subject: `غياب أستاذ: ${l.teacher}`,
      body: `${l.details}\n${p.announced ? "غياب معلن مسبقًا: في انتظار الدراسة." : "لا يوجد تسجيل حضور. يرجى التأكد في عين المكان."}`,
    }),
    notice: (l, p) => {
      const lesson = `حصة ${l.subject}، قسم ${l.className}، يوم ${l.day} من ${l.startTime} إلى ${l.endTime}`;
      return {
        subject: `غياب عن حصة يوم ${l.day}`,
        body: `${l.name}، ${
          p.seen
            ? `تمت معاينة غيابكم عن ${lesson}. لم نتلقَّ أي تبرير إلى اليوم.`
            : `لم يُسجَّل حضوركم في ${lesson}. إذا كنتم حاضرين، يرجى إبلاغ مكتب المراقبة.`
        } يرجى إرسال تبريركم إلى الإدارة قبل ${p.due.day} على الساعة ${p.due.time}.\n\nالإدارة، ${p.school}`,
      };
    },
    reminder: (l, p) => ({
      subject: `تذكير: غياب يوم ${l.day} في انتظار التبرير`,
      body: `${l.name}، لم نتلقَّ أي تبرير لغيابكم: ${l.details}. بعد ${p.due.day} على الساعة ${p.due.time} سيُسجَّل غيابًا غير مبرَّر.\n\nالإدارة، ${p.school}`,
    }),
    correction: (l, c, p) => {
      const now = {
        present: "حاضر",
        late: `متأخر بـ ${c.lateMinutes ?? 0} دقيقة`,
        cancelled: "أُلغي التنبيه",
      }[c.status];
      return {
        subject: p.toTeacher
          ? `تصحيح: أُلغي غياب يوم ${l.day}`
          : `تصحيح: ${l.teacher}، ${now}`,
        body: `${l.details}\n${c.byCheckIn ? "وصل تسجيل الحضور بعد التنبيه. " : ""}الحالة الجديدة: ${now}. ${p.toTeacher ? "ليس عليكم إرسال أي شيء." : "الغياب المبلَّغ عنه سابقًا لم يعد قائمًا."}`,
      };
    },
    unjustified: (l, p) => ({
      subject: p.toTeacher
        ? `غياب يوم ${l.day}: غير مبرَّر`
        : `غياب غير مبرَّر: ${l.teacher}`,
      body: `${l.details}\nلم نتلقَّ أي تبرير في الأجل المحدد.${p.toTeacher ? " ما زال بإمكانكم إرسال تبرير." : ""}`,
    }),
    received: (p) => ({
      subject: `${p.announced ? "غياب معلن" : "تبرير في انتظار الدراسة"}: ${p.teacher}`,
      body: "افتحوا التطبيق للقبول أو الرفض.",
    }),
    answer: (p) => ({
      subject: `${p.announced ? "طلب الغياب" : "التبرير"} (${p.day}): ${p.accepted ? "تم القبول" : "تم الرفض"}`,
      body:
        lines(
          p.reply && `كتبت الإدارة: ${p.reply}`,
          !p.accepted &&
            (p.announced
              ? "حضوركم منتظر في حصصكم."
              : "سُجِّل الغياب غير مبرَّر. يمكنكم إرسال تبرير آخر.")
        ) || "ليس عليكم القيام بأي شيء آخر.",
    }),
  },
};
