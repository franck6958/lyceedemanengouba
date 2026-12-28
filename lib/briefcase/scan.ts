/*
 * Turns the photo of a page into a flat, evenly lit one. Only numbers here, no
 * browser: lib/briefcase/pictures.ts does the rest.
 */

export type Point = { x: number; y: number };
/** Top left, top right, bottom right, bottom left. */
export type Quad = [Point, Point, Point, Point];
/** RGBA, as a canvas gives it. */
export type Raster = {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
};

const luma = (d: Uint8ClampedArray, i: number) =>
  (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;

const areaOf = (q: Quad) =>
  Math.abs(
    q.reduce((sum, p, i) => {
      const n = q[(i + 1) % 4];
      return sum + p.x * n.y - n.x * p.y;
    }, 0)
  ) / 2;

export function isConvex(q: Quad): boolean {
  const turns = q.map((p, i) => {
    const a = q[(i + 1) % 4];
    const b = q[(i + 2) % 4];
    return (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x);
  });
  return turns.every((t) => t > 0) || turns.every((t) => t < 0);
}

/** The largest area brighter than `level`: its size and its four corners. */
function brightArea(gray: Uint8Array, width: number, height: number, level: number) {
  const size = width * height;
  const seen = new Uint8Array(size);
  const queue = new Int32Array(size);
  let count = 0;
  let quad: Quad | null = null;
  for (let start = 0; start < size; start++) {
    if (seen[start] || gray[start] <= level) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    const first = { x: start % width, y: Math.floor(start / width) };
    const corners: Quad = [{ ...first }, { ...first }, { ...first }, { ...first }];
    while (head < tail) {
      const at = queue[head++];
      const x = at % width;
      const y = (at - x) / width;
      if (x + y < corners[0].x + corners[0].y) corners[0] = { x, y };
      if (x - y > corners[1].x - corners[1].y) corners[1] = { x, y };
      if (x + y > corners[2].x + corners[2].y) corners[2] = { x, y };
      if (x - y < corners[3].x - corners[3].y) corners[3] = { x, y };
      const visit = (next: number) => {
        if (seen[next] || gray[next] <= level) return;
        seen[next] = 1;
        queue[tail++] = next;
      };
      if (x > 0) visit(at - 1);
      if (x < width - 1) visit(at + 1);
      if (y > 0) visit(at - width);
      if (y < height - 1) visit(at + width);
    }
    if (tail > count) {
      count = tail;
      quad = corners;
    }
  }
  return { count, quad };
}

const LEVELS = Array.from({ length: 14 }, (_, i) => 30 + i * 15);

/**
 * The four corners of the page on a small copy of the photo, from 0 to 1; null
 * when it does not stand out from what is around it. A wrong guess costs more
 * than none: the whole photo is then kept.
 *
 * Every level of light is tried, because a shadow across the page can be darker
 * than the table beside it: the area that best fills its four corners is kept.
 */
export function findPage({ data, width, height }: Raster): Quad | null {
  const size = width * height;
  const gray = new Uint8Array(size);
  for (let i = 0; i < size; i++) gray[i] = luma(data, i * 4);

  let best: { quad: Quad; score: number } | null = null;
  for (const level of LEVELS) {
    const { count, quad } = brightArea(gray, width, height, level);
    if (!quad || !isConvex(quad)) continue;
    const area = areaOf(quad);
    // Too small to be the page, or the page fills the photo: nothing to cut.
    if (area < size * 0.3 || area > size * 0.97) continue;
    const fill = count / area;
    // No four-sided sheet.
    if (fill < 0.8 || fill > 1.12) continue;
    // Between two good fits, the larger: the other one lost a shaded edge.
    const score = Math.min(1, fill) + (area / size) * 0.5;
    if (!best || score > best.score) best = { quad, score };
  }
  return (
    best &&
    (best.quad.map((p) => ({
      x: p.x / (width - 1),
      y: p.y / (height - 1),
    })) as Quad)
  );
}

/** Size of the page once flat, its longest side at most `limit`. */
export function flatSize(q: Quad, limit: number) {
  const side = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const width = Math.max(side(q[0], q[1]), side(q[3], q[2]));
  const height = Math.max(side(q[0], q[3]), side(q[1], q[2]));
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The projection that sends the unit square to a quadrilateral. */
export function projection(q: Quad) {
  const [a, b, c, d] = q;
  const sx = a.x - b.x + c.x - d.x;
  const sy = a.y - b.y + c.y - d.y;
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const m = [
    b.x - a.x + g * b.x,
    d.x - a.x + h * d.x,
    a.x,
    b.y - a.y + g * b.y,
    d.y - a.y + h * d.y,
    a.y,
    g,
    h,
  ];
  return (u: number, v: number): Point => {
    const w = m[6] * u + m[7] * v + 1;
    return {
      x: (m[0] * u + m[1] * v + m[2]) / w,
      y: (m[3] * u + m[4] * v + m[5]) / w,
    };
  };
}

/** Flattens the part of the photo inside `q`, given in pixels. */
export function flatten(
  photo: Raster,
  q: Quad,
  { width, height }: { width: number; height: number }
): Raster {
  const out = new Uint8ClampedArray(width * height * 4);
  const from = projection(q);
  const { data, width: w, height: h } = photo;
  let o = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = from((x + 0.5) / width, (y + 0.5) / height);
      const px = Math.min(Math.max(p.x, 0), w - 1);
      const py = Math.min(Math.max(p.y, 0), h - 1);
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const right = x0 < w - 1 ? 4 : 0;
      const down = y0 < h - 1 ? w * 4 : 0;
      const fx = px - x0;
      const fy = py - y0;
      const i = (y0 * w + x0) * 4;
      for (let k = 0; k < 3; k++) {
        const top = data[i + k] * (1 - fx) + data[i + right + k] * fx;
        const bottom =
          data[i + down + k] * (1 - fx) + data[i + down + right + k] * fx;
        out[o++] = top * (1 - fy) + bottom * fy;
      }
      out[o++] = 255;
    }
  }
  return { data: out, width, height };
}

const TILES = 24;

/**
 * Takes the shadows away and makes the paper white, in place: the colour of the
 * paper is read all over the page, then everything is measured against it.
 */
export function whiten({ data, width, height }: Raster) {
  const size = Math.max(8, Math.ceil(Math.max(width, height) / TILES));
  const cols = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const paper = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (let k = 0; k < 3; k++) {
        // The level nine tenths of the tile stay under: paper, not ink.
        const histogram = new Uint32Array(256);
        let count = 0;
        for (let y = r * size; y < Math.min(height, (r + 1) * size); y += 2) {
          for (let x = c * size; x < Math.min(width, (c + 1) * size); x += 2) {
            histogram[data[(y * width + x) * 4 + k]]++;
            count++;
          }
        }
        let level = 255;
        for (let left = count * 0.1; level > 0; level--) {
          left -= histogram[level];
          if (left <= 0) break;
        }
        paper[(r * cols + c) * 3 + k] = level;
      }
    }
  }
  // A tile full of ink or of a dark picture says nothing about the paper: it
  // takes the light of the brightest tiles around it, softened.
  const typical = [...paper].sort((a, b) => a - b)[Math.floor(paper.length / 2)];
  const floor = Math.max(60, typical * 0.6);
  for (let i = 0; i < paper.length; i++) paper[i] = Math.max(paper[i], floor);

  for (let y = 0; y < height; y++) {
    const ty = Math.min(rows - 1, Math.max(0, (y + 0.5) / size - 0.5));
    const r0 = Math.floor(ty);
    const r1 = Math.min(rows - 1, r0 + 1);
    const fy = ty - r0;
    for (let x = 0; x < width; x++) {
      const tx = Math.min(cols - 1, Math.max(0, (x + 0.5) / size - 0.5));
      const c0 = Math.floor(tx);
      const c1 = Math.min(cols - 1, c0 + 1);
      const fx = tx - c0;
      const i = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) {
        const light =
          (paper[(r0 * cols + c0) * 3 + k] * (1 - fx) +
            paper[(r0 * cols + c1) * 3 + k] * fx) *
            (1 - fy) +
          (paper[(r1 * cols + c0) * 3 + k] * (1 - fx) +
            paper[(r1 * cols + c1) * 3 + k] * fx) *
            fy;
        const level = Math.min(1, data[i + k] / light);
        // A little contrast: the ink darker, the grain of the paper gone.
        data[i + k] = 255 * Math.min(1, Math.max(0, (level - 0.12) / 0.8));
      }
    }
  }
}
