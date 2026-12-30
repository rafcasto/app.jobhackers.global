import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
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

test("every signed-in page is marked, the ones before sign-in are not; a draft shows in place of what is published", () => {
  const say = markedSay({ "today.log": "Note it", "board.x": "no" });
  const shown = say("today.log", "Log"), [m] = marksIn(shown);
  assert.deepEqual([keyAt(m.n), bare(shown)], ["today.log", "Note it"]);
  assert.equal(bare(say("menu.row.board", "My roles")), "My roles");
  for (const k of ["login.title", "landing.hero.title", "menu.row.editor"]) assert.equal(say(k, "Words"), "Words", k);
  assert.deepEqual([...new Set(Object.keys(ALL_TEXT).filter((k) => !hasPencil(k)).map((k) => k.split(".")[0]))].sort(), ["invite", "landing", "login", "password"]);
});

test("without the editor nothing is marked", () => {
  const noop = () => {};
  const card = createElement(LoginCard, { mode: "signin", sent: false, busy: false, notice: null, email: "", password: "", onEmail: noop, onPassword: noop, onSubmit: noop, onGoogle: noop, onMode: noop, onAgain: noop });
  assert.ok(!hasMark(renderToStaticMarkup(createElement(TextProvider as FunctionComponent<{ text: object }>, { text: {} }, card))));
});

/** What is between the bracket at `from` and its partner. */
function inside(src: string, from: number): string {
  let depth = 0, i = from;
  do { if (src[i] === "(") depth++; else if (src[i] === ")") depth--; i++; } while (depth && i < src.length);
  return src.slice(from, i);
}

test("no screen saves, sends, copies, compares or keeps the wording it shows", () => {
  const files = ["app", "components"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => join(d, f))).filter((f) => f.endsWith(".tsx") && !/components\/(editor|landing|access)\//.test(f));
  let read = 0;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    if (!/useText\(|useSay\(/.test(src)) continue;
    read++;
    for (const m of src.matchAll(/\b(mergeDoc|replaceDoc|createDoc|patchDoc|patchFromCurrent|setItem|writeText|fetch|call|stringify|runMode|useState|useRef)(?:<[^()]*>)?\(/g))
      assert.doesNotMatch(inside(src, m.index + m[0].length - 1), /\b(tx|say)\(/, `${f}: ${m[1]}`);
    assert.doesNotMatch(src, /\b(tx|say)\("[^"]+"\)\s*(===|!==|\.\w)|(===|!==)\s*(tx|say)\(/, f);
    // What a screen keeps between draws must follow the wording.
    for (const m of src.matchAll(/\buseMemo(?:<[^()]*>)?\(/g)) {
      const memo = inside(src, m.index + m[0].length - 1), deps = memo.slice(memo.lastIndexOf("["));
      for (const w of ["tx", "say"]) if (new RegExp(`\\b${w}\\(|, ${w}\\)`).test(memo)) assert.match(deps, new RegExp(`\\b${w}\\b`), `${f}: useMemo`);
    }
  }
  assert.ok(read > 40);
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
