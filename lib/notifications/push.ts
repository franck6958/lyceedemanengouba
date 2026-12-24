import "server-only";
import webpush from "web-push";
import type { SendResult } from "./email";

let configured = false;

function configure(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  if (!configured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:admin@edumanengouba.local",
      publicKey,
      privateKey
    );
    configured = true;
  }
  return true;
}

export function pushEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
  );
}

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

export async function sendPush(
  target: PushTarget,
  payload: { title: string; body: string; url?: string }
): Promise<SendResult & { gone?: boolean }> {
  if (!configure()) return { ok: false, error: "push_not_configured" };
  try {
    await webpush.sendNotification(
      {
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth },
      },
      JSON.stringify(payload)
    );
    return { ok: true };
  } catch (e) {
    const statusCode = (e as { statusCode?: number }).statusCode;
    return {
      ok: false,
      error: e instanceof Error ? e.message : "push_error",
      // 404/410 → the subscription has expired and should be removed.
      gone: statusCode === 404 || statusCode === 410,
    };
  }
}
