import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { headers } from "next/headers";

/** Hash that nobody can recompute without the server's secret. */
export function keyedHash(...parts: string[]): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret)
    .update(parts.join("\n"))
    .digest("base64url");
}

export function sameHash(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function clientAddress(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || null;
}

/** Identifies the sender without storing their address. */
export async function requestSource(): Promise<string | null> {
  const address = await clientAddress();
  return address && process.env.AUTH_SECRET ? keyedHash(address) : null;
}
