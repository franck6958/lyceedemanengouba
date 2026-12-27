import assert from "node:assert/strict";
import { test } from "node:test";
import { isRecentUpdate, NAV_ITEMS } from "./nav";

test("an update is announced in the menu for 48 hours", () => {
  const item = { ...NAV_ITEMS[0], updatedAt: "2026-12-27T21:00:00Z" };
  const at = (iso: string) => isRecentUpdate(item, Date.parse(iso));
  assert.equal(at("2026-12-27T20:59:59Z"), false);
  assert.equal(at("2026-12-27T21:00:00Z"), true);
  assert.equal(at("2026-12-29T20:59:59Z"), true);
  assert.equal(at("2026-12-29T21:00:00Z"), false);
  assert.equal(isRecentUpdate({ ...item, updatedAt: undefined }), false);
});
