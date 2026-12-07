import { test } from "node:test";
import assert from "node:assert/strict";
import { canon, makeAiStreamParser, makeKnownOfferFilter } from "../lib/discover/careerops/web/explore-ai";
import { OUTPUT_CONTRACT, dedupLines, huntTail } from "../lib/discover/careerops/web/ai-hunt.mjs";
import { HUNT_INSTRUCTIONS } from "../lib/modes/vendored";

test("AI hunt: upstream's discover.md and output contract, the dedup lines and the intent, as the route assembles them", () => {
  assert.match(HUNT_INSTRUCTIONS, /# Mode: discover/);
  assert.ok(HUNT_INSTRUCTIONS.includes(OUTPUT_CONTRACT.trim()));
  assert.match(OUTPUT_CONTRACT, /<<offer:\{"url"/);
  const lines = dedupLines(["Acme", " Acme ", "Globex"], ["PM"], 7);
  assert.deepEqual(lines, ["Companies already in the user's pipeline/tracker (don't re-propose these): Acme, Globex.", "Roles already tracked: PM.", "(7 posting URLs are already known and will be auto-filtered, so don't worry about matching exact URLs — just skip the companies above.)"]);
  const tail = huntTail({ lines, query: "AI infra, remote EU" });
  assert.match(tail, /--- ALREADY KNOWN \(dedup — do NOT propose these\) ---\nCompanies already/);
  assert.ok(tail.endsWith("\n\n--- USER INTENT ---\nAI infra, remote EU\n"));
});

test("AI hunt: offers split across chunks are kept, known and repeated URLs dropped, narration passes (explore-ai.ts)", () => {
  const p = makeAiStreamParser({ knownUrls: new Set([canon("https://boards.greenhouse.io/acme/jobs/1")]) });
  const out = [
    ...p.feed("Searching climate startups. <<off"),
    ...p.feed('er:{"url":"https://jobs.ashby.com/x/2","title":"ML Infra","company":"X","location":"Remote EU","why":"fits"}>>\n'),
    ...p.feed('<<offer:{"url":"https://boards.greenhouse.io/acme/jobs/1","title":"Known","company":"Acme"}>>'),
    ...p.feed('<<offer:{"url":"https://jobs.ashby.com/x/2","title":"Again","company":"X"}>><<offer:{bad json}>> Done.'),
    ...p.flush(),
  ];
  const offers = out.filter((c) => c.kind === "offer");
  assert.equal(offers.length, 1);
  assert.equal((offers[0] as { offer: { title: string; verification: string } }).offer.title, "ML Infra");
  assert.equal((offers[0] as { offer: { verification: string } }).offer.verification, "unconfirmed");
  assert.equal(out.filter((c) => c.kind === "malformed").length, 1);
  assert.ok(out.some((c) => c.kind === "narration" && c.text.includes("Searching climate startups.")));
  const f = makeKnownOfferFilter(new Set([canon("https://a.example/j/1")]));
  assert.equal(f.feed('x <<offer:{"url":"https://a.example/j/1","title":"t"}>> y') + f.flush(), "x  y");
});
