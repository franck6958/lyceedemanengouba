export function isJpeg(bytes: Uint8Array) {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** In the browser: the whole picture, reduced so that its text stays readable. */
export async function fitJpeg(file: File, maxSide: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(
      1,
      maxSide / Math.max(image.naturalWidth, image.naturalHeight)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
        "image/jpeg",
        0.75
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * In the browser: the picture cropped to the given size, as a small JPEG, since
 * phone photos weigh several MB. What is cut comes more from the bottom than
 * from the top (`fromTop`: 0.5 for as much from both), where the face is.
 */
export async function toJpeg(
  file: File,
  width: number,
  height: number,
  fromTop = 0.5
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(
      image.naturalWidth / width,
      image.naturalHeight / height
    );
    const [w, h] = [width * scale, height * scale];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    // JPEG has no transparency: without this, it would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(
      image,
      (image.naturalWidth - w) / 2,
      (image.naturalHeight - h) * fromTop,
      w,
      h,
      0,
      0,
      width,
      height
    );
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
        "image/jpeg",
        0.85
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
