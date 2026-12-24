import "server-only";
import nodemailer from "nodemailer";
import { renderMail, type MailContent } from "@/lib/mail/layout";
import { sendEmail, type SendResult } from "@/lib/notifications/email";
import { SITE_URL } from "@/lib/school";

// With an address, nodemailer reads its options from there and nowhere else.
const SMTP_OPTIONS = new URLSearchParams({
  // How the server introduces itself; its own name is a private address.
  name: new URL(SITE_URL).hostname,
  connectionTimeout: "10000",
  socketTimeout: "15000",
}).toString();

/**
 * Mail about the account itself (reset codes, answer to an account request).
 * SMTP_URL has priority and is kept apart from the school's notifications, so
 * that turning password resets on doesn't also start mailing every parent.
 */
export async function sendAccountMail(
  mail: MailContent & { to: string }
): Promise<SendResult> {
  const { SMTP_URL: url, SMTP_FROM: from } = process.env;
  if (!url || !from) return sendEmail(mail);
  try {
    const { logo, ...content } = await renderMail(mail);
    await nodemailer
      .createTransport(`${url}${url.includes("?") ? "&" : "?"}${SMTP_OPTIONS}`)
      .sendMail({
        from,
        to: mail.to,
        ...content,
        attachments: [{ ...logo, contentDisposition: "inline" }],
        headers: { "Auto-Submitted": "auto-generated" },
      });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "unknown",
    };
  }
}
