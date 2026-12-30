import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LoginCard from "../components/access/LoginCard";
import { TextProvider } from "../components/text/TextProvider";
import { draftsOf, fitting, hasPencil, keyAt, markedSay, twinsOf, waitingOf } from "../lib/text/inPlace";
import { bare, hasMark, mark, marksIn } from "../lib/text/marks";
import { ALL_TEXT, type TextEntries } from "../lib/text/registry";
import { fillTokens, original } from "../lib/text/types";

test("a marked text is found again, on its own, in a sentence, inside another and cut short", () => {
  for (const n of [0, 1, 2, 3, 80, 2037]) {
    const s = `Go: ${mark(n, "Find roles")} now`, [m] = marksIn(s);
    assert.deepEqual([m.n, s.slice(m.start, m.end), bare(s)], [n, "Find roles", "Go: Find roles now"]);
  }
  const nested = fillTokens(mark(5, "Next: {{step}}."), { step: mark(7, "Submit") });
  assert.deepEqual(marksIn(nested).map((m) => [m.n, bare(nested.slice(m.start, m.end))]), [[5, "Next: Submit."], [7, "Submit"]]);
  assert.deepEqual(marksIn(mark(4, "Long words").slice(0, -4)).map((m) => m.n), [4]);
  assert.deepEqual(marksIn("Plain words"), []);
});

test("no original has the characters the marks are made of", () => {
  for (const [k, d] of Object.entries(ALL_TEXT)) assert.equal(bare(d.original), d.original, k);
});

test("only Today and the menu are marked; a draft shows in place of what is published", () => {
  const say = markedSay({ "today.log": "Note it", "board.x": "no" });
  const shown = say("today.log", "Log"), [m] = marksIn(shown);
  assert.deepEqual([keyAt(m.n), bare(shown)], ["today.log", "Note it"]);
  assert.equal(bare(say("menu.row.board", "My roles")), "My roles");
  for (const k of ["login.title", "kit.cover.x", "menu.row.editor"]) assert.equal(say(k, "Words"), "Words", k);
  assert.ok(hasPencil("adding.start.finish-setting-up") && !hasPencil("adding.inbox.x"));
});

test("without the editor nothing is marked", () => {
  const noop = () => {};
  const card = createElement(LoginCard, { mode: "signin", sent: false, busy: false, notice: null, email: "", password: "", onEmail: noop, onPassword: noop, onSubmit: noop, onGoogle: noop, onMode: noop, onAgain: noop });
  assert.ok(!hasMark(renderToStaticMarkup(createElement(TextProvider as FunctionComponent<{ text: object }>, { text: {} }, card))));
});

test("the screens with pencils save and send none of the wording they show", () => {
  for (const f of ["pipeline/TodayView", "pipeline/OnboardingBanner", "shell/DesktopChrome", "shell/MobileChrome", "shell/SectionTabs", "shell/PageHeader"]) {
    const src = readFileSync(`components/${f}.tsx`, "utf8");
    for (const m of src.matchAll(/\b(mergeDoc|setItem|createDoc|patchDoc|fetch|runMode)\(([^;]*)/g)) assert.doesNotMatch(m[2], /\b(tx|say)\(/, f);
  }
  // The app's search compares names, so it reads them without marks.
  assert.match(readFileSync("components/AppShell.tsx", "utf8"), /allPages\(isAdmin, isEditor, published\)/);
});

test("a menu name takes its twins along where it fits; other texts have none", () => {
  const read = (k: string) => ALL_TEXT[k].original;
  assert.ok(twinsOf("menu.row.today", read).includes("menu.phone.today"));
  assert.deepEqual(twinsOf("today.log", read), []);
  assert.deepEqual(fitting(["menu.phone.today"], "My day"), ["menu.phone.today"]);
  assert.deepEqual(fitting(["menu.phone.today"], "Everything today"), []);
});

test("drafts wait to be published with what is wrong with them; one that changes nothing isn't listed", () => {
  const entries: TextEntries = { "today.log": { draft: "Note", at: 1 }, "today.undo": { draft: "x".repeat(99), at: 1 }, "today.draft": { draft: "Draft", at: 1 }, "gone.key": { draft: "x", at: 1 }, "today.answer": { live: "Reply", at: 1 } };
  assert.deepEqual(draftsOf(entries), { "today.log": "Note", "today.draft": "Draft" });
  const rows = waitingOf(entries, (k) => ALL_TEXT[k].original, new Set(["today.log"]), original);
  assert.deepEqual(rows.map((r) => [r.key, r.from, r.to, r.mine, !!r.problem]), [["today.log", "Log", "Note", true, false], ["today.undo", "Undo", "x".repeat(99), false, true]]);
});
