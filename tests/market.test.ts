import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD_COLUMNS, boardColumnOf, isExitFree, marketLabel, marketOf, pastApplied } from "../lib/pipeline/market";
import { STATES, STAGES, TERMINAL_EXITS } from "../lib/pipeline/stages";

test("hidden market: people and pitches", () => {
  for (const source of ["Referral from Mere", "intro via Aroha", "Networking event", "Former colleague", "Recruiter I know", "Meetup contact", "coffee chat", "my own pitch"])
    assert.equal(marketOf({ state: "applied", source }), "hidden", source);
  assert.equal(marketOf({ state: "speculative", source: "" }), "hidden");
});

test("visible market: boards, portals, scans, extension, or no source", () => {
  for (const source of ["Seek", "LinkedIn", "greenhouse", "Company site", "extension", "share sheet", "", undefined])
    assert.equal(marketOf({ state: "applied", source }), "visible", String(source));
});

test("tag words: the source, else a plain fallback", () => {
  assert.equal(marketLabel({ state: "applied", source: " Lever " }), "Lever");
  assert.equal(marketLabel({ state: "applied", source: "" }), "Advertised");
  assert.equal(marketLabel({ state: "speculative" }), "Your pitch");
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
