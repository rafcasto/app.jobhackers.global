import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NAV } from "../lib/nav";
import { JOURNEY, STOPS, keysAt, pathTo, stopsOf } from "../lib/text/journey";
import { rowKey, tabKey } from "../lib/text/keys";
import { ALL_TEXT } from "../lib/text/registry";
import { original, sayFrom } from "../lib/text/types";

test("every editable text has a page on the editor's map, and every page and prefix has texts", () => {
  assert.deepEqual(Object.keys(ALL_TEXT).filter((k) => stopsOf(k).length === 0), []);
  assert.equal(new Set(STOPS.flatMap((s) => keysAt(s.id))).size, Object.keys(ALL_TEXT).length);
  assert.equal(new Set(STOPS.map((s) => s.id)).size, STOPS.length);
  for (const s of STOPS) {
    const keys = keysAt(s.id);
    assert.equal(new Set(keys).size, keys.length, s.id);
    for (const h of s.has) assert.ok(keys.some((k) => k.startsWith(h)), `${s.id}: nothing starts with ${h}`);
  }
});

test("the map follows the member's menu: the same rows and tabs, in the same order", () => {
  const menu = NAV.flatMap((s) => [rowKey(s.key), ...(s.tabs ?? []).map((t) => tabKey(t.key))]);
  const map = JOURNEY.flatMap((g) => g.rows.flatMap((r) => [r.menu, ...r.stops.map((s) => s.menu)])).filter((k) => k?.startsWith("menu.row.") || k?.startsWith("menu.tab."));
  assert.deepEqual(map, menu);
});

test("a path names the way to a page, and follows a published rename", () => {
  assert.equal(pathTo("cv-step", original), "Find & Apply › Apply › Application kit › Tailor CV");
  assert.equal(pathTo("today", original), "Today");
  assert.equal(pathTo("role", sayFrom({ "menu.row.board": "My roles" })), "Funnel › My roles › Role page");
  assert.deepEqual(stopsOf("board.outcome.optional").map((s) => s.id), ["gonogo", "role"]);
});

test("only the editor uses the map: no page a member opens imports it", () => {
  const files = ["app", "lib", "components", "extension/src"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => join(d, f))).filter((f) => /\.(tsx?|mjs)$/.test(f));
  const users = (re: RegExp) => files.filter((f) => re.test(readFileSync(f, "utf8"))).sort();
  assert.deepEqual(users(/["/]journey"/), ["components/editor/JourneyMap.tsx", "components/editor/TextTab.tsx"]);
  assert.deepEqual(users(/components\/editor\//).filter((f) => !f.startsWith("components/editor/")), ["app/(app)/editor/page.tsx"]);
});
