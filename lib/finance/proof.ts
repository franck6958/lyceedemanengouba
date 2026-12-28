import {
  type AttachmentError,
  extensionOf,
  matchesType,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/attachments";

/** A bill or a receipt: scanned, or photographed. */
const PROOF_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
export const PROOF_ACCEPT = Object.keys(PROOF_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export const proofType = (name: string): string | undefined => {
  const ext = extensionOf(name);
  return Object.hasOwn(PROOF_TYPES, ext) ? PROOF_TYPES[ext] : undefined;
};

export type Proof = { name: string; mime: string; data: Uint8Array<ArrayBuffer> };

/** The file as it will be kept, once its content is what its name announces. */
export function checkProof(
  rawName: string,
  data: Uint8Array<ArrayBuffer>
): { proof: Proof } | { error: AttachmentError } {
  const name = rawName
    .replace(/[\p{Cc}\p{Cf}/\\]/gu, "")
    .trim()
    .slice(-150);
  const mime = proofType(name);
  if (!mime) return { error: "file_type" };
  if (data.length > MAX_ATTACHMENT_BYTES) return { error: "file_size" };
  if (!matchesType(data, mime)) return { error: "file_type" };
  return { proof: { name, mime, data } };
}
