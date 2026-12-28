/*
 * The hosting refuses require() of a package that only comes as a module,
 * which Node accepts on our computers: archiver 8 worked here and stopped every
 * Excel file online. So the packages left out of the bundle, and the one that
 * sends mail, are used here with that ability turned off.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

const asOnline = (script: string) =>
  execFileSync(process.execPath, ["--no-experimental-require-module", "-e", script], {
    encoding: "utf8",
    // Without the options of the test runner.
    env: { ...process.env, NODE_OPTIONS: "" },
  });

test("an Excel file is written and read back as online", () => {
  const out = asOnline(`
    const { Workbook } = require("exceljs");
    (async () => {
      const book = new Workbook();
      book.addWorksheet("Élèves").addRow(["NGONO", 20000]);
      const copy = new Workbook();
      await copy.xlsx.load(await book.xlsx.writeBuffer());
      console.log(copy.getWorksheet("Élèves").getCell("B1").value);
    })();
  `);
  assert.equal(out.trim(), "20000");
});

test("the mail package loads as online", () => {
  assert.equal(
    asOnline(`console.log(typeof require("nodemailer").createTransport)`).trim(),
    "function"
  );
});
