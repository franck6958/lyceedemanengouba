import assert from "node:assert/strict";
import { test } from "node:test";
import { amountInWords } from "./amount-words";

test("amounts in French", () => {
  const cases: [number, string][] = [
    [0, "Zéro"],
    [21, "Vingt et un"],
    [71, "Soixante et onze"],
    [80, "Quatre-vingts"],
    [81, "Quatre-vingt-un"],
    [91, "Quatre-vingt-onze"],
    [100, "Cent"],
    [200, "Deux cents"],
    [1000, "Mille"],
    [7500, "Sept mille cinq cents"],
    [25000, "Vingt-cinq mille"],
    [80000, "Quatre-vingt mille"],
    [200000, "Deux cent mille"],
    [152372, "Cent cinquante-deux mille trois cent soixante-douze"],
    [2000180, "Deux millions cent quatre-vingts"],
  ];
  for (const [n, words] of cases) assert.equal(amountInWords(n, "fr"), words);
});

test("amounts in English", () => {
  const cases: [number, string][] = [
    [15, "Fifteen"],
    [7500, "Seven thousand five hundred"],
    [25000, "Twenty-five thousand"],
    [10050, "Ten thousand and fifty"],
    [
      152372,
      "One hundred and fifty-two thousand three hundred and seventy-two",
    ],
  ];
  for (const [n, words] of cases) assert.equal(amountInWords(n, "en"), words);
});
