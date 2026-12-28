import "server-only";
import { authFeatures } from "@/lib/auth/features";
import { clientAddress, keyedHash, sameHash } from "@/lib/auth/keyed-hash";

export type TurnstileAction = "login" | "signup" | "reset";

const PASS_SECONDS = 30;

/** Stands in for a check when the server itself signs someone back in. */
export function serverPass(): string {
  const time = String(Date.now());
  return `server.${time}.${keyedHash("server-pass", time)}`;
}

export function isServerPass(token: string): boolean {
  const [kind, time, hash] = token.split(".");
  return (
    kind === "server" &&
    !!hash &&
    Date.now() - Number(time) < PASS_SECONDS * 1000 &&
    sameHash(hash, keyedHash("server-pass", time))
  );
}

/**
 * Asks Cloudflare whether the token from the page is genuine. A token works
 * once and for five minutes. No answer from Cloudflare counts as a refusal.
 */
export async function passesTurnstile(
  token: unknown,
  action: TurnstileAction,
): Promise<boolean> {
  if (!authFeatures().turnstileKey) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  if (isServerPass(token)) return true;
  const address = await clientAddress();
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY!,
          response: token,
          ...(address && { remoteip: address }),
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    const result = (await response.json()) as {
      success: boolean;
      action?: string;
    };
    // Cloudflare's test keys answer without an action.
    return result.success && (!result.action || result.action === action);
  } catch (error) {
    console.error("Turnstile could not be reached", error);
    return false;
  }
}
