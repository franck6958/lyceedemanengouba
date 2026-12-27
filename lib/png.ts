export const STAMP_MAX_BYTES = 700_000;
const MAX_SIDE = 700;
/** A personal signature is printed small, and many times on a page. */
export const SIGNATURE_MAX_SIDE = 360;

export const isPng = (bytes: Uint8Array) =>
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
    (byte, i) => bytes[i] === byte
  );

/**
 * In the browser: a signature or a seal photographed on white paper becomes a
 * cropped PNG whose paper is transparent. A picture that already has a
 * transparent background is only cropped. Null when nothing is left of it.
 */
export async function inkToPng(
  file: Blob,
  maxSide = MAX_SIDE
): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(
      1,
      maxSide / Math.max(image.naturalWidth, image.naturalHeight)
    );
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, width, height);
    const picture = context.getImageData(0, 0, width, height);
    const { data } = picture;

    let clear = 0;
    const tones: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) clear++;
      tones.push(Math.min(data[i], data[i + 1], data[i + 2]));
    }
    if (clear < (width * height) / 20) {
      // Ink is dark in at least one colour; paper, most of the picture, is not.
      const paper = [...tones].sort((a, b) => a - b)[Math.floor(tones.length * 0.7)];
      tones.forEach((tone, i) => {
        const ink = (paper * 0.86 - tone) / (paper * 0.3);
        data[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, ink)));
      });
    }

    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 90) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    if (right < 0) return null;
    canvas.width = right - left + 1;
    canvas.height = bottom - top + 1;
    context.putImageData(picture, -left, -top);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
