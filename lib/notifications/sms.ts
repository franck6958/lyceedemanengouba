import "server-only";
import type { SendResult } from "./email";

/**
 * Generic HTTP SMS gateway client. Cameroonian SMS aggregators (e.g. local
 * gateways fronting Orange/MTN) typically expose a simple bearer-authenticated
 * JSON POST endpoint, so we model against that shape rather than a specific
 * vendor SDK. Swap SMS_GATEWAY_URL / payload shape when a provider is chosen.
 */
export async function sendSms({
  to,
  body,
}: {
  to: string;
  body: string;
}): Promise<SendResult> {
  const url = process.env.SMS_GATEWAY_URL;
  const apiKey = process.env.SMS_GATEWAY_API_KEY;
  if (!url || !apiKey) {
    return { ok: false, error: "sms_not_configured" };
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        to,
        message: body,
        sender: process.env.SMS_SENDER_ID || "EDUMANENG",
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return {
        ok: false,
        error: `sms_gateway_${response.status}: ${text.slice(0, 200)}`,
      };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "unknown" };
  }
}

export function smsEnabled(): boolean {
  return Boolean(process.env.SMS_GATEWAY_URL && process.env.SMS_GATEWAY_API_KEY);
}
