import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { IntlMessageFormat } from "intl-messageformat";
import { routing } from "../i18n/routing";

type Tree = { [key: string]: string | Tree };

function flat(tree: Tree, path = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === "string"
      ? [[path + key, value]]
      : flat(value, `${path}${key}.`)
  );
}

const load = (locale: string) =>
  new Map(
    flat(JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as Tree)
  );

/** The figures and names a text is given, and its tags. */
function given(text: string, locale: string): string[] {
  const names = new Set<string>();
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    const node = value as { type?: number; value?: unknown };
    // Everything but plain text (0) and "#" (7) carries a name.
    if (typeof node.type === "number" && node.type !== 0 && node.type !== 7) {
      names.add(String(node.value));
    }
    Object.values(value).forEach(walk);
  };
  walk(new IntlMessageFormat(text, locale).getAst());
  return [...names].sort();
}

const french = load("fr");

for (const locale of routing.locales) {
  test(`every text exists in ${locale}`, () => {
    const texts = load(locale);
    assert.deepEqual([...texts.keys()].sort(), [...french.keys()].sort());
    for (const [key, text] of texts) {
      assert.ok(text.trim(), key);
      assert.deepEqual(given(text, locale), given(french.get(key)!, "fr"), key);
    }
  });
}
