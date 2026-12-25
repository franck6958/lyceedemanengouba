/** Files people may send. The type comes from the extension, never from the
 *  browser, and the content is checked against it on the server. */
export const ATTACHMENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};

export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

/** Requests over 4.5 MB never reach the server on Vercel. */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
/** Files are kept in the database: nobody may fill it on their own. */
export const MAX_DAILY_BYTES = 25 * 1024 * 1024;

export type AttachmentError =
  | "file_type"
  | "file_size"
  | "file_quota"
  | "file_failed";

export function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export const attachmentType = (name: string): string | undefined =>
  Object.hasOwn(ATTACHMENT_TYPES, extensionOf(name))
    ? ATTACHMENT_TYPES[extensionOf(name)]
    : undefined;

export const isImageType = (mime: string) => mime.startsWith("image/");

const startsWith = (data: Uint8Array, bytes: number[], at = 0) =>
  bytes.every((byte, i) => data[at + i] === byte);

/** Whether the first bytes are those of the announced type. */
export function matchesType(data: Uint8Array, mime: string): boolean {
  switch (mime) {
    case "image/jpeg":
      return startsWith(data, [0xff, 0xd8, 0xff]);
    case "image/png":
      return startsWith(data, [0x89, 0x50, 0x4e, 0x47]);
    case "image/gif":
      return startsWith(data, [0x47, 0x49, 0x46, 0x38]);
    case "image/webp":
      return (
        startsWith(data, [0x52, 0x49, 0x46, 0x46]) &&
        startsWith(data, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case "application/pdf":
      return startsWith(data, [0x25, 0x50, 0x44, 0x46]);
    case "text/plain":
    case "text/csv":
      return !data.subarray(0, 1024).includes(0);
    default:
      // Office: a ZIP for the recent formats, OLE for the older ones.
      return mime.includes("openxmlformats")
        ? startsWith(data, [0x50, 0x4b, 0x03, 0x04])
        : startsWith(data, [0xd0, 0xcf, 0x11, 0xe0]);
  }
}
