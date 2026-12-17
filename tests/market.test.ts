import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD_COLUMNS, boardColumnOf, defaultMarket, isExitFree, marketLabel, marketOf, pastApplied } from "../lib/pipeline/market";
import { STATES, STAGES, TERMINAL_EXITS } from "../lib/pipeline/stages";

test("hidden market: people and pitches", () => {
  for (const source of ["Referral from Mere", "intro via Aroha", "Networking event", "Former colleague", "Recruiter I know", "Meetup contact", "coffee chat", "my own pitch"])
    assert.equal(marketOf({ state: "applied", source }), "hidden", source);
  assert.equal(marketOf({ state: "speculative", source: "" }), "hidden");
});

test("visible market: from a posting (a link), whatever the board", () => {
  const url = "https://jobs.example/1";
  for (const source of ["Seek", "LinkedIn", "greenhouse", "Company site", "extension", "share sheet", "pasted", "", undefined])
    assert.equal(marketOf({ state: "applied", source, url }), "visible", String(source));
});

test("hidden market: entered by hand with no posting link", () => {
  assert.equal(marketOf({ state: "applied", source: "" }), "hidden");
  assert.equal(marketOf({ state: "evaluated", source: "pasted", url: " " }), "hidden");
});

test("a pitch stays hidden after it leaves Speculative", () => {
  assert.equal(marketOf({ state: "applied", source: "gambit" }), "hidden");
});

test("the member's choice wins over every default", () => {
  assert.equal(marketOf({ state: "applied", source: "Referral from Mere", market: "visible" }), "visible");
  assert.equal(marketOf({ state: "applied", source: "Seek", url: "https://seek.example/1", market: "hidden" }), "hidden");
  assert.equal(marketOf({ state: "speculative", source: "gambit", market: "visible" }), "visible");
});

test("new rows: from a posting visible, by hand hidden", () => {
  assert.equal(defaultMarket(true), "visible");
  assert.equal(defaultMarket(false), "hidden");
});

test("tag words: the source, else a plain fallback", () => {
  assert.equal(marketLabel({ state: "applied", source: " Lever " }), "Lever");
  assert.equal(marketLabel({ state: "applied", source: "", url: "https://x.example" }), "Advertised");
  assert.equal(marketLabel({ state: "applied", source: "" }), "Added by hand");
  assert.equal(marketLabel({ state: "applied", source: "pasted" }), "Added by hand");
  assert.equal(marketLabel({ state: "speculative" }), "Your pitch");
  assert.equal(marketLabel({ state: "applied", source: "gambit" }), "Your pitch");
});

test("board columns are career-ops' stages after the inbox, in order, then Closed", () => {
  assert.deepEqual(BOARD_COLUMNS, [...STAGES.filter((s) => s !== "discovered"), "closed"]);
});

test("every state lands in exactly one column; inbox stays off the board", () => {
  for (const s of STATES) {
    const c = boardColumnOf(s);
    if (s === "discovered") assert.equal(c, null);
    else assert.ok(c && BOARD_COLUMNS.includes(c), s);
  }
  assert.equal(boardColumnOf("speculative"), "evaluated");
  for (const s of TERMINAL_EXITS) assert.equal(boardColumnOf(s), "closed");
});

test("mix helpers: active rows and past Applied", () => {
  assert.equal(isExitFree({ state: "applied" }), true);
  assert.equal(isExitFree({ state: "rejected" }), false);
  assert.equal(isExitFree({ state: "discovered" }), false);
  assert.equal(pastApplied("applied"), false);
  assert.equal(pastApplied("responded"), true);
});
