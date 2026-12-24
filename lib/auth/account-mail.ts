import "server-only";
import nodemailer from "nodemailer";
import { sendEmail, type SendResult } from "@/lib/notifications/email";

/**
 * Mail about the account itself (reset codes, answer to an account request). SMTP_URL has priority and is
 * kept apart from the school's notifications, so that turning password resets
 * on doesn't also start mailing every parent.
 */
export async function sendAccountMail(mail: {
  to: string;
  subject: string;
  body: string;
}): Promise<SendResult> {
  const { SMTP_URL: url, SMTP_FROM: from } = process.env;
  if (!url || !from) return sendEmail(mail);
  try {
    await nodemailer
      .createTransport({
        url,
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      })
      .sendMail({ from, to: mail.to, subject: mail.subject, text: mail.body });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "unknown",
    };
  }
}
