import assert from "node:assert/strict";
import { test } from "node:test";
import { canReceiveSeal, canSign, mayUseSeal } from "./seal-rules";

const own = { mainTeacherId: "s1" };
const other = { mainTeacherId: "s2" };

test("the administration always has the seal", () => {
  assert.ok(mayUseSeal({ role: "direction", staffId: null }, false, own));
  assert.ok(mayUseSeal({ role: "super_admin", staffId: null }, false, own));
});

test("others need to have been given it", () => {
  assert.ok(!mayUseSeal({ role: "censeur", staffId: null }, false, own));
  assert.ok(mayUseSeal({ role: "censeur", staffId: null }, true, own));
  assert.ok(mayUseSeal({ role: "censeur", staffId: "s9" }, true, other));
});

test("a teacher seals only the class they are the main teacher of", () => {
  const teacher = { role: "enseignant" as const, staffId: "s1" };
  assert.ok(mayUseSeal(teacher, true, own));
  assert.ok(!mayUseSeal(teacher, false, own));
  assert.ok(!mayUseSeal(teacher, true, other));
  assert.ok(
    !mayUseSeal({ role: "enseignant", staffId: null }, true, { mainTeacherId: null })
  );
});

test("families, inspectors and the bursar neither sign nor seal", () => {
  for (const role of ["eleve", "parent", "inspecteur", "intendant"] as const) {
    assert.ok(!canSign(role));
    assert.ok(!canReceiveSeal(role));
    assert.ok(!mayUseSeal({ role, staffId: null }, true, own));
  }
});
