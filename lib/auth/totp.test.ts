import assert from "node:assert/strict";
import { test } from "node:test";
import { base32, codeAt, newSecret, otpauthUrl, stepOf } from "./totp";

// RFC 6238, appendix B (SHA-1), last six digits.
const SECRET = base32(Buffer.from("12345678901234567890"));

test("gives the codes of the standard, as the phone's application does", () => {
  for (const [seconds, code] of [
    [59, "287082"], [1111111109, "081804"], [1111111111, "050471"],
    [1234567890, "005924"], [2000000000, "279037"],
  ] as const) {
    assert.equal(codeAt(SECRET, Math.floor(seconds / 30)), code);
  }
});

test("a code is good for its half minute and its two neighbours only", () => {
  const now = 1_800_000_000_000;
  const step = Math.floor(now / 30_000);
  for (const near of [-1, 0, 1]) {
    assert.equal(stepOf(SECRET, codeAt(SECRET, step + near), now), step + near);
  }
  for (const far of [-3, -2, 2, 3]) {
    assert.equal(stepOf(SECRET, codeAt(SECRET, step + far), now), null);
  }
  for (const wrong of ["", "12345", "1234567", "abcdef"]) {
    assert.equal(stepOf(SECRET, wrong, now), null);
  }
});

test("each secret is new, and its address can be read by the applications", () => {
  assert.notEqual(newSecret(), newSecret());
  assert.match(newSecret(), /^[A-Z2-7]{32}$/);
  const url = new URL(otpauthUrl("ABC", "a b@example.test"));
  assert.equal(url.protocol, "otpauth:");
  assert.equal(url.searchParams.get("secret"), "ABC");
  assert.equal(url.searchParams.get("issuer"), "LYMANKONG");
});
