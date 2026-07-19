import "server-only";
import { Resend } from "resend";

export type SendResult = { ok: true } | { ok: false; error: string };

let client: Resend | null = null;

function getClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  client ??= new Resend(apiKey);
  return client;
}

export async function sendEmail({
  to,
  subject,
  body,
}: {
  to: string;
  subject: string;
  body: string;
}): Promise<SendResult> {
  const resend = getClient();
  const from = process.env.NOTIFICATIONS_EMAIL_FROM;
  if (!resend || !from) {
    return { ok: false, error: "email_not_configured" };
  }

  try {
    const result = await resend.emails.send({ from, to, subject, text: body });
    if (result.error) {
      return { ok: false, error: result.error.message };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "unknown" };
  }
}
