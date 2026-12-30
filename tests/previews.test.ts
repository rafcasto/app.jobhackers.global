import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAGES, buildPreviews, fileOf } from "../scripts/previews/build.mjs";
import { ALL_TEXT } from "../lib/text/registry";

const saved = Object.fromEntries(PAGES.map((p) => [p, JSON.parse(readFileSync(fileOf(p), "utf8"))])) as Awaited<ReturnType<typeof buildPreviews>>;

test("the editor's drawn screens match the app's: after changing one, run npm run sync:previews", async () => {
  const now = await buildPreviews();
  for (const p of PAGES) {
    assert.deepEqual(now[p].keys, saved[p].keys, `${p}: texts`);
    now[p].shots.forEach((s, i) => assert.ok(s.html === saved[p].shots[i].html, `“${s.name}” has changed. Run npm run sync:previews.`));
  }
});

test("a drawn screen does nothing: no links, scripts, frames or pictures to fetch, and every text is one an editor has", () => {
  for (const p of PAGES) {
    const { keys, home, shots } = saved[p];
    assert.equal(keys.length, home.length);
    for (const k of keys) assert.ok(k in ALL_TEXT, k);
    for (const s of shots) assert.doesNotMatch(s.html, /<(script|style|iframe|img|link|object|embed|form)\b|\s(href|src|srcdoc|action|on\w+)=|[\uE000-\uE005]|\{\{/, s.name);
    keys.forEach((k, i) => assert.match(shots[home[i]].html, new RegExp(`data-[tph]="${i}"`), k));
  }
});
