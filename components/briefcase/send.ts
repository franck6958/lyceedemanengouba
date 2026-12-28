import { PdfError } from "@/lib/briefcase/pdf";
import { PictureError } from "@/lib/briefcase/pictures";
import type { CourseError } from "@/lib/briefcase/rules";

export type SendCode = CourseError | "invalid" | "gone";

export class SendError extends Error {
  constructor(readonly code: SendCode) {
    super(code);
  }
}

/** One request, tried again when the network fails: it often comes back. */
export async function send(url: string, body: Blob) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body,
    }).catch(() => null);
    if (response?.ok) return;
    if (response && response.status < 500) {
      const result = await response.json().catch(() => null);
      throw new SendError(result?.error ?? "failed");
    }
    if (attempt === 3) throw new SendError(response ? "failed" : "offline");
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  }
}

export const codeOf = (error: unknown): SendCode =>
  error instanceof PdfError
    ? error.code
    : error instanceof PictureError
      ? (error.message as CourseError)
      : error instanceof SendError
        ? error.code
        : "failed";
