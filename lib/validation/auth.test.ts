import assert from "node:assert/strict";
import { test } from "node:test";
import { passwordSchema } from "./auth";

const accepted = (password: string) => passwordSchema.safeParse(password).success;

test("a password everybody tries first is refused", () => {
  for (const password of [
    "password1", "Password2026", "motdepasse1", "MotDePasse123!", "azerty123", "Qwerty12",
    "lycee2026", "Manengouba2026", "cameroun237", "a1234567", "1234567a", "abcd1234", "aaaaaaa1",
  ]) {
    assert.equal(accepted(password), false, password);
  }
});

test("an ordinary password is accepted", () => {
  for (const password of ["Tortue-verte-48", "mangue7soleil", "Kribi+plage9", "3chatsnoirs"]) {
    assert.equal(accepted(password), true, password);
  }
});

test("too short, without digit, or longer than what is compared: refused", () => {
  for (const password of ["mangue7", "tortueverte", "48484848", `x7${"é".repeat(40)}`]) {
    assert.equal(accepted(password), false, password);
  }
});
