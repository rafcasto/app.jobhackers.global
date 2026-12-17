import { test } from "node:test";
import assert from "node:assert/strict";
import { guessPosting } from "../lib/pipeline/postingGuess";

test("first line shaped like the fetch: Role — Company", () => {
  assert.deepEqual(guessPosting("Senior Product Manager — Xero\nLocation: Wellington\n\nAbout the role…"), { role: "Senior Product Manager", company: "Xero" });
  assert.deepEqual(guessPosting("# Data Engineer at Fonterra\n\nWe are hiring."), { role: "Data Engineer", company: "Fonterra" });
  assert.deepEqual(guessPosting("**Head of Growth | Canva**"), { role: "Head of Growth", company: "Canva" });
});

test("labelled lines win over the first line", () => {
  assert.deepEqual(guessPosting("Position Description\nJob title: Platform Lead\nCompany: Trade Me\n"), { role: "Platform Lead", company: "Trade Me" });
});

test("a short heading is the role; prose is nothing", () => {
  assert.deepEqual(guessPosting("Customer Success Manager\n\nYou will…"), { role: "Customer Success Manager", company: "" });
  assert.deepEqual(guessPosting("We are a fast-growing startup looking for someone brilliant to join our team and help us grow."), { role: "", company: "" });
  assert.deepEqual(guessPosting(""), { role: "", company: "" });
});
