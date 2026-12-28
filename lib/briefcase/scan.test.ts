import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findPage,
  flatSize,
  flatten,
  isConvex,
  projection,
  type Quad,
  type Raster,
  whiten,
} from "./scan";

/** A light sheet on a dark table. `ink` darkens points of the sheet. */
function photo(
  width: number,
  height: number,
  q: Quad,
  ink: (x: number, y: number) => boolean = () => false,
  light: (x: number, y: number) => number = () => 220
): Raster {
  const inside = (x: number, y: number) =>
    q.every((a, i) => {
      const b = q[(i + 1) % 4];
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0;
    });
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = !inside(x, y) ? 45 : ink(x, y) ? light(x, y) * 0.2 : light(x, y);
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const SHEET: Quad = [
  { x: 40, y: 30 },
  { x: 250, y: 45 },
  { x: 270, y: 370 },
  { x: 25, y: 350 },
];

test("finds a sheet seen at an angle, text and all", () => {
  const found = findPage(
    photo(300, 400, SHEET, (x, y) => y % 20 < 3 && x > 60 && x < 220 && y > 60 && y < 330)
  );
  assert.ok(found);
  found.forEach((p, i) => {
    assert.ok(Math.abs(p.x * 299 - SHEET[i].x) < 6, `corner ${i} x`);
    assert.ok(Math.abs(p.y * 399 - SHEET[i].y) < 6, `corner ${i} y`);
  });
});

test("finds a sheet half in the shadow", () => {
  const found = findPage(
    photo(300, 400, SHEET, () => false, (x, y) => (x + y > 380 ? 105 : 235))
  );
  assert.ok(found);
  assert.ok(Math.abs(found[2].x * 299 - SHEET[2].x) < 6);
  assert.ok(Math.abs(found[2].y * 399 - SHEET[2].y) < 6);
});

test("keeps the whole photo when no sheet stands out", () => {
  const small: Quad = [
    { x: 10, y: 10 },
    { x: 60, y: 10 },
    { x: 60, y: 60 },
    { x: 10, y: 60 },
  ];
  assert.equal(findPage(photo(300, 400, small)), null);
  // One colour from edge to edge.
  const plain = new Uint8ClampedArray(100 * 100 * 4).fill(200);
  assert.equal(findPage({ data: plain, width: 100, height: 100 }), null);
});

test("the projection sends the corners where they are", () => {
  const to = projection(SHEET);
  const corners = [to(0, 0), to(1, 0), to(1, 1), to(0, 1)];
  corners.forEach((p, i) => {
    assert.ok(Math.abs(p.x - SHEET[i].x) < 1e-6);
    assert.ok(Math.abs(p.y - SHEET[i].y) < 1e-6);
  });
});

test("a flattened sheet has no table left around it", () => {
  const source = photo(300, 400, SHEET);
  const inner = SHEET.map((p, i) => ({
    x: p.x + ([0, 3].includes(i) ? 2 : -2),
    y: p.y + (i < 2 ? 2 : -2),
  })) as Quad;
  const flat = flatten(source, inner, { width: 100, height: 150 });
  assert.equal(flat.data.length, 100 * 150 * 4);
  for (let i = 0; i < flat.data.length; i += 4) assert.ok(flat.data[i] > 200);
});

test("the size follows the sheet, within the limit", () => {
  const q: Quad = [
    { x: 0, y: 0 },
    { x: 2000, y: 0 },
    { x: 2000, y: 3000 },
    { x: 0, y: 3000 },
  ];
  assert.deepEqual(flatSize(q, 1500), { width: 1000, height: 1500 });
  assert.deepEqual(flatSize(q, 9000), { width: 2000, height: 3000 });
});

test("whitening takes a shadow away and keeps the ink", () => {
  const full: Quad = [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
    { x: 400, y: 400 },
    { x: 0, y: 400 },
  ];
  const ink = (x: number, y: number) => y % 25 < 2 && x % 50 < 35;
  // Half as bright on the right as on the left.
  const page = photo(400, 400, full, ink, (x) => 230 - x * 0.3);
  whiten(page);
  let paper = 255;
  let darkest = 0;
  for (let y = 0; y < 400; y++) {
    for (let x = 0; x < 400; x++) {
      const v = page.data[(y * 400 + x) * 4];
      if (ink(x, y)) darkest = Math.max(darkest, v);
      else paper = Math.min(paper, v);
    }
  }
  assert.ok(paper > 235, `paper ${paper}`);
  assert.ok(darkest < 60, `ink ${darkest}`);
});

test("crossed corners are refused", () => {
  assert.equal(isConvex(SHEET), true);
  assert.equal(isConvex([SHEET[1], SHEET[0], SHEET[2], SHEET[3]]), false);
});
