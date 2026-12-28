import "server-only";
import nodemailer from "nodemailer";
import { renderMail, type MailContent } from "@/lib/mail/layout";
import { sendEmail, type SendResult } from "@/lib/notifications/email";
import { SITE_URL } from "@/lib/school";

/**
 * SMTP_URL as separate options. Given the address itself, nodemailer ignores
 * every other option, and quotes it, password included, in some errors.
 */
function smtpOptions(address: string) {
  // Also drops the spaces that come along with a pasted value.
  const url = new URL(address);
  const secure = url.protocol === "smtps:";
  return {
    host: url.hostname,
    port: Number(url.port) || (secure ? 465 : 587),
    secure,
    auth: url.username
      ? {
          user: decodeURIComponent(url.username),
          pass: decodeURIComponent(url.password),
        }
      : undefined,
    // How the server introduces itself; its own name is a private address.
    name: new URL(SITE_URL).hostname,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  };
}

/** Domains set aside for tests: mail to them only comes back as an error,
 *  which harms the sender's reputation. */
const TEST_DOMAIN = /\.(test|invalid|example|localhost|local)$/i;

/**
 * Mail about the account itself (reset codes, answer to an account request).
 * SMTP_URL has priority and is kept apart from the school's notifications, so
 * that turning password resets on doesn't also start mailing every parent.
 */
export async function sendAccountMail(
  mail: MailContent & { to: string }
): Promise<SendResult> {
  if (TEST_DOMAIN.test(mail.to)) return { ok: false, error: "test_address" };
  const { SMTP_URL: url, SMTP_FROM: from } = process.env;
  if (!url || !from) return sendEmail(mail);
  try {
    const { logo, ...content } = await renderMail(mail);
    await nodemailer
      .createTransport(smtpOptions(url))
      .sendMail({
        from,
        to: mail.to,
        ...content,
        attachments: [{ ...logo, contentDisposition: "inline" }],
        headers: { "Auto-Submitted": "auto-generated" },
      });
    return { ok: true };
  } catch (error) {
    // Without an answer on any address, the message is empty: the code remains.
    const { message, code } = error as { message?: string; code?: string };
    return { ok: false, error: message || code || "unknown" };
  }
}
