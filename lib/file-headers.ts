import { isImageType } from "@/lib/attachments";

/** Headers of a file someone sent: shown in the browser when it is a picture or
 *  a PDF, saved otherwise or when asked. */
export function fileHeaders(
  { name, mime }: { name: string; mime: string },
  download: boolean
): Record<string, string> {
  const inline =
    (isImageType(mime) || mime === "application/pdf") && !download;
  // Readable by every browser first, then the exact name.
  const plain = name.replace(/[^\x20-\x7e]|["%\\]/g, "_");
  const exact = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return {
    "Content-Type": mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${plain}"; filename*=UTF-8''${exact}`,
    ...(mime === "application/pdf"
      ? {}
      : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
  };
}
