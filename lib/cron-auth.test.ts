import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { isScheduler } from "./cron-auth";

const before = process.env.CRON_SECRET;
afterEach(() => {
  if (before === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = before;
});
const call = (authorization?: string) =>
  isScheduler({ headers: new Headers(authorization ? { authorization } : {}) });

test("the scheduler is let in with its secret, nobody else", () => {
  process.env.CRON_SECRET = "a-secret";
  assert.equal(call("Bearer a-secret"), true);
  for (const wrong of [undefined, "a-secret", "Bearer a-secreT", "Bearer "]) {
    assert.equal(call(wrong), false, wrong);
  }
});

test("without a secret, nobody is let in", () => {
  for (const value of [undefined, ""]) {
    if (value === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = value;
    for (const sent of [undefined, "Bearer ", "Bearer undefined"]) assert.equal(call(sent), false);
  }
});
