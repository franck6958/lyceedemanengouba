import "server-only";
import { getPublicContact } from "@/lib/public-contact";
import { MAIL_LOGO } from "./logo";

export type MailContent = {
  subject: string;
  /** The whole message as plain text, paragraphs separated by a blank line. */
  body: string;
  /** Heading; the subject when absent. */
  title?: string;
  /** Set large on its own; must also be in the body. */
  code?: string;
  /** Shown as a button in place of the address, which must be in the body. */
  action?: { label: string; url: string };
};

const SCHOOL_NAME = "Lycée du Manengouba";
const LOGO_ID = "logo-lycee";
const FONT = "font-family:Arial,Helvetica,sans-serif;";

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

const row = (html: string, style: string) =>
  `<tr><td style="${style}">${html}</td></tr>`;

const paragraph = (text: string) =>
  row(
    escape(text).replace(/\n/g, "<br>"),
    `${FONT}font-size:16px;line-height:25px;color:#33304a;padding:0 0 16px;`
  );

function bodyRows({ body, code, action }: MailContent): string {
  return body
    .split("\n\n")
    .filter((text) => text.trim() !== SCHOOL_NAME) // signed by the footer
    .map((text) => {
      if (action && text.includes(action.url)) {
        const button = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#6d3fd1" style="border-radius:10px;"><a href="${escape(action.url)}" style="${FONT}display:inline-block;padding:14px 28px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${escape(action.label)}</a></td></tr></table>`;
        const before = text.replace(action.url, "").trim();
        return (
          (before ? paragraph(before) : "") + row(button, "padding:4px 0 24px;")
        );
      }
      if (code && text.includes(code)) {
        return (
          paragraph(text.replace(code, "").trim()) +
          row(
            escape(code),
            `${FONT}font-size:34px;line-height:42px;font-weight:bold;letter-spacing:8px;color:#1d1836;background:#f2eafe;border-radius:10px;padding:16px 8px 16px 16px;text-align:center;`
          ) +
          row("&nbsp;", "font-size:20px;line-height:20px;")
        );
      }
      return paragraph(text);
    })
    .join("");
}

/**
 * The school's letterhead around a message. Mail programs ignore most of
 * modern CSS, hence the tables and inline styles. The logo travels inside the
 * message, so that it shows without "display images" and without a tracking-like
 * remote link.
 */
export async function renderMail(mail: MailContent) {
  const contact = await getPublicContact();
  const footer = [contact.address, contact.phones[0], contact.email]
    .filter((line): line is string => !!line)
    .map(escape)
    .join("<br>");
  const stripe = ["#007a5e", "#ce1126", "#fcd116"]
    .map(
      (color) =>
        `<td width="33.33%" height="5" bgcolor="${color}" style="font-size:0;line-height:0;">&nbsp;</td>`
    )
    .join("");
  const table = `role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"`;
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(mail.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f2fa;">
<table ${table} bgcolor="#f4f2fa"><tr><td align="center" style="padding:24px 12px;">
<table ${table} style="max-width:560px;" bgcolor="#ffffff">
<tr><td><table ${table}><tr>${stripe}</tr></table></td></tr>
<tr><td align="center" style="padding:28px 24px 20px;"><img src="cid:${LOGO_ID}" width="140" height="110" alt="${SCHOOL_NAME}" style="display:block;border:0;"></td></tr>
<tr><td style="padding:4px 28px 16px;"><table ${table}>
${row(escape(mail.title ?? mail.subject), `${FONT}font-size:22px;line-height:29px;font-weight:bold;color:#1d1836;padding:0 0 18px;`)}
${bodyRows(mail)}
</table></td></tr>
<tr><td style="${FONT}font-size:13px;line-height:20px;color:#625d78;border-top:1px solid #e6e1f2;padding:18px 28px 24px;"><strong style="color:#1d1836;">${SCHOOL_NAME}</strong><br>${footer}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  return {
    subject: mail.subject,
    text: mail.body,
    html,
    logo: {
      filename: "logo-lycee.png",
      content: Buffer.from(MAIL_LOGO, "base64"),
      cid: LOGO_ID,
      contentType: "image/png",
    },
  };
}
