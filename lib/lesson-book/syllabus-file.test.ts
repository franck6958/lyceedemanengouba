import assert from "node:assert/strict";
import { test } from "node:test";
import Papa from "papaparse";
import { decode, readSyllabus, TEMPLATE } from "./syllabus-file";

const parse = (text: string) =>
  readSyllabus(
    Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    }).data
  );
const HEAD = TEMPLATE;

test("reads a line, with French dates, decimals and yes", () => {
  const { rows, problems } = parse(
    `${HEAD}1;Module fictif;;3;Leçon fictive;oui;1,5;2;15/09/2026;;;\r\n`
  );
  assert.deepEqual(problems, []);
  assert.equal(rows[0].number, 3);
  assert.equal(rows[0].isPractical, true);
  assert.equal(rows[0].plannedHours, 1.5);
  assert.equal(rows[0].sequenceRank, 2);
  assert.equal(rows[0].plannedOn, "2026-09-15");
});

test("empty cells stay empty: no hours, no sequence invented", () => {
  const { rows } = parse(`${HEAD}1;Module fictif;;1;Leçon fictive;;;;;;;\r\n`);
  assert.equal(rows[0].plannedHours, null);
  assert.equal(rows[0].sequenceRank, null);
  assert.equal(rows[0].plannedOn, "");
  assert.equal(rows[0].isPractical, false);
});

test("says which line and column is wrong", () => {
  const { rows, problems } = parse(
    `${HEAD}1;M;;1;A;;;;;;;\r\n1;M;;x;B;peut-être;;;;;;\r\n1;M;;;C;;;;31/31/2026;;;\r\n`
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(problems, [
    { line: 3, column: "tp" },
    { line: 4, column: "numero_lecon" },
    { line: 4, column: "date_prevue" },
  ]);
});

test("names the missing columns", () => {
  assert.deepEqual(parse("module;titre\r\n1;A\r\n").missing, [
    "titre_module",
    "numero_lecon",
    "titre_lecon",
  ]);
});

test("reads files saved by Excel in Windows-1252", () => {
  const bytes = new Uint8Array([0x4c, 0x65, 0xe7, 0x6f, 0x6e]);
  assert.equal(decode(bytes.buffer), "Leçon");
});
