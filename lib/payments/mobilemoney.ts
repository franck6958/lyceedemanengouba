import "server-only";
import crypto from "crypto";

export function momoEnabled(): boolean {
  return Boolean(process.env.MOMO_API_URL && process.env.MOMO_API_KEY);
}

export function momoProvider(): string {
  return process.env.MOMO_PROVIDER || "mobile_money";
}

export type InitiateResult =
  | { ok: true; providerRef?: string }
  | { ok: false; error: string };

/**
 * Initiates a Mobile Money collection with the configured aggregator
 * (CamPay / Fapshi / Notch Pay style: a bearer-authenticated JSON POST that
 * returns a transaction reference; confirmation arrives via webhook).
 */
export async function initiateCollection(input: {
  amount: number;
  phone: string;
  externalRef: string;
  description: string;
}): Promise<InitiateResult> {
  if (!momoEnabled()) return { ok: false, error: "momo_not_configured" };
  try {
    const response = await fetch(process.env.MOMO_API_URL!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.MOMO_API_KEY}`,
      },
      body: JSON.stringify({
        amount: input.amount,
        phone: input.phone,
        currency: "XAF",
        external_reference: input.externalRef,
        description: input.description,
      }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return { ok: false, error: `momo_${response.status}: ${text.slice(0, 200)}` };
    }
    const data = (await response.json().catch(() => ({}))) as {
      reference?: string;
      transactionId?: string;
      id?: string;
    };
    return { ok: true, providerRef: data.reference ?? data.transactionId ?? data.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "momo_error" };
  }
}

/** Verifies an aggregator webhook via HMAC-SHA256 of the raw body. */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const secret = process.env.MOMO_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
