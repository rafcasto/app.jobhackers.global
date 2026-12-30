import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NAV } from "../lib/nav";
import { JOURNEY, STOPS, keysAt, pathTo, stopsOf } from "../lib/text/journey";
import { rowKey, tabKey } from "../lib/text/keys";
import { fieldLabel, keysIn, sectionsAt } from "../lib/text/layout";
import { MENU_TEXT } from "../lib/text/menu";
import { followersOf, mentionsOf, placesOf } from "../lib/text/menuPlaces";
import { ALL_TEXT } from "../lib/text/registry";
import { SENTENCES } from "../lib/text/sentences";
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

test("only the editor uses the map and the page layout: no page a member opens imports them", () => {
  const files = ["app", "lib", "components", "extension/src"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => join(d, f))).filter((f) => /\.(tsx?|mjs)$/.test(f));
  const users = (re: RegExp) => files.filter((f) => re.test(readFileSync(f, "utf8"))).sort();
  assert.deepEqual(users(/["/](journey|layout|sentences|menuPlaces)"/).filter((f) => !f.startsWith("components/editor/")), ["lib/text/inPlace.ts", "lib/text/layout.ts", "lib/text/menuPlaces.ts"]);
  assert.deepEqual(users(/["/]inPlace"/).filter((f) => !f.startsWith("components/editor/")), []);
  assert.deepEqual(users(/text\/previews\/|scripts\/previews/).filter((f) => !f.startsWith("components/editor/")), []);
  assert.deepEqual(users(/components\/editor\//).filter((f) => !f.startsWith("components/editor/")), ["app/(app)/editor/page.tsx", "components/AppShell.tsx"]);
  // The shell has the pencils, fetched only once an editor turns them on.
  assert.deepEqual(readFileSync("components/AppShell.tsx", "utf8").match(/.*components\/editor\/.*/g), ['const InPlaceEditor = dynamic(() => import("@/components/editor/InPlaceEditor"), { ssr: false });']);
});

test("a page's sections hold each of its texts once, named, with something open to start", () => {
  for (const s of STOPS) {
    const sections = sectionsAt(s.id);
    assert.deepEqual(sections.flatMap(keysIn).sort(), [...keysAt(s.id)].sort(), s.id);
    assert.ok(!sections[0].folded && sections.every((x) => x.name && x.items.length), s.id);
    assert.equal(new Set(sections.map((x) => x.name)).size, sections.length, `${s.id}: two sections share a name`);
  }
  for (const k of Object.keys(ALL_TEXT)) assert.ok(fieldLabel(k).trim(), k);
});

test("the pieces of a sentence sit together, and only name texts that exist", () => {
  for (const line of SENTENCES) for (const p of line) assert.ok(p.startsWith("=") || p in ALL_TEXT, `${p}: run npm run sync:sentences`);
  const notice = sectionsAt("triage").flatMap((s) => s.items).find((i) => i.key === "jobs.triage.added-to-your")!;
  assert.deepEqual(notice.line && notice.keys, ["jobs.triage.added-to-your", "jobs.triage.job-boards", "jobs.triage.scan-again-to-read-them"]);
  assert.ok(sectionsAt("triage").find((s) => s.name === "When there is nothing to scan")!.items.every((i) => !i.line));
});

test("a menu name knows its phone twin and its page's heading; the same word elsewhere is only offered", () => {
  assert.deepEqual(placesOf("menu.row.board"), { own: ["board.board"], same: [] });
  assert.deepEqual(placesOf("menu.row.today").own, ["menu.phone.today"]);
  assert.deepEqual(placesOf("menu.tab.evaluate").own, ["jobs.evaluate.evaluate"]);
  assert.ok(placesOf("menu.tab.evaluate").same.includes("adding.inbox.evaluate-2"));
  assert.deepEqual(placesOf("menu.phone.add"), { own: [], same: [] });
  for (const k of Object.keys(MENU_TEXT)) for (const p of [...placesOf(k).own, ...placesOf(k).same]) assert.ok(p in ALL_TEXT, p);
});

test("what follows a rename: what reads the same now, never a button that only shares the word", () => {
  const read = (map: Record<string, string>) => (k: string) => map[k] ?? ALL_TEXT[k].original;
  assert.deepEqual(followersOf("menu.tab.evaluate", read({})), ["jobs.evaluate.evaluate"]);
  assert.deepEqual(followersOf("menu.row.find", read({})), []); // the phone says "Find", not "Find jobs"
  assert.deepEqual(followersOf("menu.row.board", read({ "menu.row.board": "My roles" })), []);
  assert.deepEqual(followersOf("menu.tab.triage", read({ "menu.tab.triage": "New", "jobs.triage.triage": "New", "jobs.evaluate.triage": "New" })), ["jobs.triage.triage", "jobs.evaluate.triage"]);
});

test("texts that still use an old name are found as whole words, until they are reworded", () => {
  const first = mentionsOf(["Board"], (k) => ALL_TEXT[k].original);
  assert.ok(first.length > 0 && first.every((k) => /\bBoard\b/.test(ALL_TEXT[k].original) && ALL_TEXT[k].original !== "Board"));
  assert.ok(!mentionsOf(["Board"], (k) => (k === first[0] ? "Reworded" : ALL_TEXT[k].original)).includes(first[0]));
});
