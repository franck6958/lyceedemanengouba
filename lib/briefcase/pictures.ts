import { MAX_PAGE_BYTES } from "./rules";
import { findPage, flatSize, flatten, type Quad, type Raster, whiten } from "./scan";

/** Longest side of a page: an A4 sheet can still be read in small print. */
export const PAGE_SIDE = 1800;
/** The photo itself, kept while the pages are being checked. */
const SOURCE_SIDE = 2600;
const LOOK_SIDE = 240;

export class PictureError extends Error {}

export type Picture = { blob: Blob; width: number; height: number };

/** How a page is taken out of its photo. */
export type Framing = {
  /** From 0 to 1; null for the whole photo. */
  quad: Quad | null;
  /** Quarter turns, clockwise. */
  turn: number;
  /** Shadows away, paper white. */
  clean: boolean;
};

async function load(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    throw new PictureError("unreadable");
  } finally {
    // Decoded: the picture no longer needs its address.
    URL.revokeObjectURL(url);
  }
}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new PictureError("failed");
  // JPEG has no transparency: without this, it would turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  return { canvas, context };
}

function draw(source: CanvasImageSource, w: number, h: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const drawn = canvasOf(width, height);
  drawn.context.drawImage(source, 0, 0, width, height);
  return drawn;
}

const encode = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new PictureError("failed"))),
      "image/jpeg",
      quality
    )
  );

/** The picture as a page, light enough to be sent. */
export async function toPage(canvas: HTMLCanvasElement): Promise<Picture> {
  const { width, height } = canvas;
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const blob = await encode(canvas, quality);
    if (blob.size <= MAX_PAGE_BYTES) return { blob, width, height };
  }
  throw new PictureError("file_size");
}

/** A photo made smaller, to be framed. */
export async function toSource(photo: Blob): Promise<Blob> {
  const image = await load(photo);
  const { canvas } = draw(
    image,
    image.naturalWidth,
    image.naturalHeight,
    SOURCE_SIDE
  );
  return encode(canvas, 0.9);
}

/** Looks for the corners of the page on a photo. */
export async function detectPage(source: Blob): Promise<Quad | null> {
  const image = await load(source);
  const { canvas, context } = draw(
    image,
    image.naturalWidth,
    image.naturalHeight,
    LOOK_SIDE
  );
  return findPage(context.getImageData(0, 0, canvas.width, canvas.height));
}

/** Makes the page: cut along its corners, turned, cleaned. */
export async function framePage(
  source: Blob,
  { quad, turn, clean }: Framing
): Promise<Picture> {
  const image = await load(source);
  const { naturalWidth: w, naturalHeight: h } = image;
  let page: HTMLCanvasElement;
  if (quad || clean) {
    let raster: Raster;
    if (quad) {
      const { context } = draw(image, w, h, SOURCE_SIDE);
      const photo = context.getImageData(0, 0, w, h);
      const corners = quad.map((p) => ({ x: p.x * (w - 1), y: p.y * (h - 1) })) as Quad;
      raster = flatten(photo, corners, flatSize(corners, PAGE_SIDE));
    } else {
      const { canvas, context } = draw(image, w, h, PAGE_SIDE);
      raster = context.getImageData(0, 0, canvas.width, canvas.height);
    }
    if (clean) whiten(raster);
    const made = canvasOf(raster.width, raster.height);
    made.context.putImageData(
      new ImageData(raster.data, raster.width, raster.height),
      0,
      0
    );
    page = made.canvas;
  } else {
    page = draw(image, w, h, PAGE_SIDE).canvas;
  }
  const quarter = ((turn % 4) + 4) % 4;
  if (quarter === 0) return toPage(page);
  const side = quarter % 2 === 1;
  const turned = canvasOf(
    side ? page.height : page.width,
    side ? page.width : page.height
  );
  turned.context.translate(turned.canvas.width / 2, turned.canvas.height / 2);
  turned.context.rotate((quarter * Math.PI) / 2);
  turned.context.drawImage(page, -page.width / 2, -page.height / 2);
  return toPage(turned.canvas);
}
