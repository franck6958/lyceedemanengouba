import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutName } from "./honour-certificate";
import { honourChange } from "./honour-rules";

const held = (average: number) => ({ average, revoked: false });

test("12 is enough, 11.99 is not", () => {
  assert.equal(honourChange(null, 12), "issued");
  assert.equal(honourChange(null, 11.99), null);
  assert.equal(honourChange(null, null), null);
});

test("the average counts as it is printed", () => {
  assert.equal(honourChange(null, 11.995), "issued");
  assert.equal(honourChange(null, 11.9949), null);
  assert.equal(honourChange(held(14.33), 14.3333333), null);
});

test("a correction updates, withdraws or gives back", () => {
  assert.equal(honourChange(held(13), 14), "corrected");
  assert.equal(honourChange(held(13), 11), "withdrawn");
  assert.equal(honourChange(held(13), null), "withdrawn");
  assert.equal(honourChange({ average: 13, revoked: true }, 11), null);
  assert.equal(honourChange({ average: 13, revoked: true }, 13), "issued");
});

test("a long name takes two lines and loses nothing", () => {
  const size = { one: 40, two: 30, min: 14 };
  const short = layoutName("Test", "Éva", 640, size);
  assert.deepEqual(short, { lines: ["TEST Éva"], size: 40 });
  const long = layoutName(
    "Exemple Tchouankeu Ngamaleu",
    "Emmanuel Christian Désiré Junior",
    640,
    size
  );
  assert.equal(long.lines.length, 2);
  assert.equal(
    long.lines.join(" "),
    "EXEMPLE TCHOUANKEU NGAMALEU Emmanuel Christian Désiré Junior"
  );
});
