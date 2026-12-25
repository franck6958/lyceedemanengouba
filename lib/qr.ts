import { encode } from "uqr";

/** Clear squares kept around the code, on top of the light card around it. */
const QUIET = 2;

/** A QR code as one SVG path, in a square of `size` units. */
export function qrCode(text: string) {
  const { data, size } = encode(text, { ecc: "M", border: 0 });
  let path = "";
  data.forEach((row, y) => {
    // One rectangle per run of dark squares: no hairline between two of them.
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue;
      const start = x;
      while (x < size && row[x]) x++;
      path += `M${start + QUIET} ${y + QUIET}h${x - start}v1h-${x - start}z`;
    }
  });
  return { path, size: size + 2 * QUIET };
}
