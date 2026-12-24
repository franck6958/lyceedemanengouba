import "server-only";

export type AuthFeatures = {
  google: boolean;
  /** Forgotten password by e-mail. */
  reset: boolean;
  /** Public key of the anti-robot check, when it is on. */
  turnstileKey: string | null;
};

const has = (...names: string[]) => names.every((name) => !!process.env[name]);

/** Each part turns on once its keys are set (see .env.example). */
export function authFeatures(): AuthFeatures {
  return {
    google: has("AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"),
    reset:
      has("SMTP_URL", "SMTP_FROM") ||
      has("RESEND_API_KEY", "NOTIFICATIONS_EMAIL_FROM"),
    turnstileKey: has("TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY")
      ? process.env.TURNSTILE_SITE_KEY!
      : null,
  };
}
