import { extensionOf } from "@/lib/attachments";
import { OFFICE_EXTENSIONS } from "@/lib/briefcase/rules";

/** What a phone or a computer may offer. HEIC is only opened by some browsers:
 *  the others say so. */
const IMAGES = ["jpg", "jpeg", "png", "webp", "heic", "heif"];
export const IMAGE_ACCEPT = "image/*";
export const PDF_ACCEPT = "application/pdf,.pdf";
export const OFFICE_ACCEPT = OFFICE_EXTENSIONS.map((e) => `.${e}`).join(",");
export const ACCEPT = [IMAGE_ACCEPT, PDF_ACCEPT, OFFICE_ACCEPT].join(",");

/** One course to make out of files chosen together. */
export type Batch = { kind: "pdf" | "images" | "office"; files: File[] };

/** Images make one course together; every other file makes its own. */
export function sortFiles(files: File[]): { batches: Batch[]; refused: string[] } {
  const images: File[] = [];
  const batches: Batch[] = [];
  const refused: string[] = [];
  for (const file of files) {
    const extension = extensionOf(file.name);
    if (extension === "pdf") batches.push({ kind: "pdf", files: [file] });
    else if (OFFICE_EXTENSIONS.includes(extension)) {
      batches.push({ kind: "office", files: [file] });
    } else if (file.type.startsWith("image/") || IMAGES.includes(extension)) {
      images.push(file);
    } else refused.push(file.name);
  }
  if (images.length > 0) {
    images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    batches.unshift({ kind: "images", files: images });
  }
  return { batches, refused };
}

/** "Equations_1er-degre.pdf" → "Equations 1er-degre" */
export const titleOf = (name: string) =>
  name
    .replace(/\.[^.]*$/, "")
    .replace(/_+/g, " ")
    .trim()
    .slice(0, 120);
