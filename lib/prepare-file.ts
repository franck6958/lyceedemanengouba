import {
  type AttachmentError,
  attachmentType,
  isImageType,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/attachments";

/** Phone photos weigh several MB: this is plenty to read a document. */
const MAX_SIDE = 1600;
const LIGHT_BYTES = 300 * 1024;

export type LocalFile = {
  key: string;
  file: File;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Preview kept in the browser, for images. */
  url: string | null;
};

export class FileError extends Error {
  constructor(readonly code: AttachmentError) {
    super(code);
  }
}

/** Checks a chosen file and makes large photos lighter. */
export async function prepareFile(file: File): Promise<LocalFile> {
  const mime = attachmentType(file.name);
  if (!mime) throw new FileError("file_type");
  const local = {
    key: crypto.randomUUID(),
    file,
    name: file.name,
    mime,
    size: file.size,
    width: null,
    height: null,
    url: null,
  };
  if (!isImageType(mime)) {
    if (file.size > MAX_ATTACHMENT_BYTES) throw new FileError("file_size");
    return local;
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new FileError("file_type");
  }
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, MAX_SIDE / Math.max(naturalWidth, naturalHeight));
  // A GIF would lose its animation.
  if (mime === "image/gif" || (scale === 1 && file.size <= LIGHT_BYTES)) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      URL.revokeObjectURL(url);
      throw new FileError("file_size");
    }
    return { ...local, width: naturalWidth, height: naturalHeight, url };
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d")!;
  // JPEG has no transparency: without this, it would turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82)
  );
  if (!blob) throw new FileError("file_failed");
  const name = `${file.name.replace(/\.[^.]*$/, "")}.jpg`;
  return {
    ...local,
    file: new File([blob], name, { type: "image/jpeg" }),
    name,
    mime: "image/jpeg",
    size: blob.size,
    width: canvas.width,
    height: canvas.height,
    url: URL.createObjectURL(blob),
  };
}

/** Sends one file to the server and gives its id there. */
export async function uploadFile(
  threadId: string,
  local: LocalFile
): Promise<string> {
  const params = new URLSearchParams({ thread: threadId, name: local.name });
  if (local.width && local.height) {
    params.set("width", String(local.width));
    params.set("height", String(local.height));
  }
  const response = await fetch(`/api/messages/attachments?${params}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: local.file,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.id) {
    throw new FileError(result?.error ?? "file_failed");
  }
  return result.id;
}
