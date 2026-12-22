import { test } from "node:test";
import assert from "node:assert/strict";
import * as V from "../lib/modes/vendored";
import { MODE_TEXT, MODES_UPSTREAM } from "../lib/modes/careerops/modes.generated";

const all: Record<string, string> = {
  cover: V.COVER_INSTRUCTIONS, email: V.EMAIL_INSTRUCTIONS, outreach: V.OUTREACH_INSTRUCTIONS, people: V.peopleInstructions(true, 3), research: V.researchRunInstructions(5),
  researchPrompt: V.RESEARCH_PROMPT_INSTRUCTIONS, classify: V.CLASSIFY_REPLY_INSTRUCTIONS, tailor: V.TAILOR_CV_INSTRUCTIONS, answers: V.ANSWERS_INSTRUCTIONS,
  prep: V.INTERVIEW_PREP_INSTRUCTIONS, practice: V.PRACTICE_INSTRUCTIONS, debrief: V.DEBRIEF_INSTRUCTIONS, redflag: V.REDFLAG_INSTRUCTIONS,
  offer: V.OFFER_PREP_INSTRUCTIONS, intake: V.INTAKE_INSTRUCTIONS, triage: V.TRIAGE_UPSTREAM_INSTRUCTIONS,
};

test("every vendored mode carries career-ops' own file, verbatim, under its pinned commit", () => {
  for (const [name, text] of Object.entries(all)) {
    assert.match(text, new RegExp(`@ ${MODES_UPSTREAM.sha.slice(0, 7)}`), name);
    assert.ok(text.includes("# Output — exactly this"), `${name}: no output contract`);
  }
  assert.ok(V.COVER_INSTRUCTIONS.includes(MODE_TEXT.cover) && V.COVER_INSTRUCTIONS.includes(MODE_TEXT.writing));
  assert.ok(V.TAILOR_CV_INSTRUCTIONS.includes(MODE_TEXT.text) && V.TAILOR_CV_INSTRUCTIONS.includes(MODE_TEXT.recruiterSide));
  assert.ok(V.OFFER_PREP_INSTRUCTIONS.includes(MODE_TEXT.offerPrep));
});

test("what only a shell can do stays out; the live form filler is never vendored", () => {
  assert.ok(!MODE_TEXT.cover.includes("## Step 9 — Generate PDF"));
  assert.ok(!MODE_TEXT.applyAnswers.includes("## Step 8 — Persist application snapshot"));
  assert.ok(!MODE_TEXT.applyAnswers.includes("## Known ATS Quirks"));
  assert.ok(!MODE_TEXT.debrief.includes("## Step 10 — Record the call on the tracker"));
  assert.ok(!MODE_TEXT.offerPrep.includes("## Step 7 — Tracker"));
});

test("the outputs the portal parses keep their contracts", () => {
  for (const label of ["Interview", "Responded", "Need Action", "Rejected", "Offer", "Auto-confirmation", "Noise", "Unknown"]) assert.ok(V.CLASSIFY_REPLY_INSTRUCTIONS.includes(label), label);
  assert.match(V.CLASSIFY_REPLY_INSTRUCTIONS, /label alone on the first line/);
  assert.match(MODE_TEXT.triage, /TRIAGE: \{PASS\|MARGINAL\|FAIL\|SKIP\} \| \{Company\} \| \{Role\} \| \{Score\}\/5/);
  assert.match(V.TAILOR_CV_INSTRUCTIONS, /## Tailoring notes/); // app/print strips it from the printed CV
});

test("the evaluation carries Block G's conditional signals and their jurisdiction tables; 17 is the app's", async () => {
  const { EVALUATE_INSTRUCTIONS } = await import("../lib/modes/evaluatePrompt");
  const { OFERTA_SIGNALS, JURISDICTION_TABLES } = await import("../lib/modes/careerops/modes.generated");
  const nums = Object.keys(OFERTA_SIGNALS).map((f) => Number(f.slice(0, 2)));
  assert.deepEqual(nums, [8, 9, 10, 11, 12, 13, 14, 15, 19, 20, 21, 22]);
  for (const [f, t] of Object.entries(OFERTA_SIGNALS)) { assert.ok(EVALUATE_INSTRUCTIONS.includes(`modes/oferta-signals/${f}`), f); assert.ok(EVALUATE_INSTRUCTIONS.includes(t), f); }
  for (const [f, t] of Object.entries(JURISDICTION_TABLES)) { assert.ok(EVALUATE_INSTRUCTIONS.includes(`templates/${f}`), f); assert.ok(!/^\s*#/m.test(t), `${f} kept a comment line`); }
  assert.ok(!EVALUATE_INSTRUCTIONS.includes("which are not available: do not attempt them"));
  assert.match(EVALUATE_INSTRUCTIONS, /Signal 17 \(relocation purchasing power\): do not evaluate it — the app runs `salary-gap\.mjs --relocation`/);
});

test("language.output and language.modes_dir: nothing by default; a language rule; markets only where upstream loads _shared.md", async () => {
  const { languageBlock, languageSettings } = await import("../lib/modes/language");
  const { MARKETS } = await import("../lib/modes/careerops/markets.generated");
  assert.equal(languageBlock({}, { markets: true }), null);
  assert.equal(languageBlock({ language: { output: "en", markets: "" } }, { markets: true }), null);
  assert.equal(languageBlock({ language: { output: "Spanish please" } }, { markets: true }), null); // not an ISO code → English
  const es = languageBlock({ language: { output: "es" } }, { markets: true })!;
  assert.match(es, /`language\.output` is `es`/);
  assert.match(es, /Machine Summary key and value/);
  const s = languageSettings({ language: { markets: "modes/de\nZH\nmars\nde" } });
  assert.deepEqual(s.markets, ["de", "zh"]);
  assert.deepEqual(s.unknownMarkets, ["mars"]);
  const de = languageBlock({ language: { markets: "de\nzh" } }, { markets: true })!;
  assert.ok(de.includes(MARKETS.de.shared) && de.includes(MARKETS.zh.shared));
  assert.match(de, /The first, `modes\/de`, is primary/);
  assert.equal(languageBlock({ language: { markets: "de" } }, { markets: false }), null);
});

test("evaluation options: full or absent → the full evaluation; a focused pick → upstream's scoped instructions; invalid → rejected", async () => {
  const { focusedEvaluateInstructions, parseEvaluationOptions } = await import("../lib/modes/evaluatePrompt");
  assert.equal(focusedEvaluateInstructions(undefined), null);
  assert.equal(focusedEvaluateInstructions(["summary", "strategy", "research", "customization", "interview", "application", "keywords"]), null);
  assert.equal(parseEvaluationOptions(["nope"]).ok, false);
  const ess = focusedEvaluateInstructions(["summary"])!;
  assert.match(ess, /USER-SELECTED EVALUATION SCOPE/);
  assert.match(ess, /External salary\/company research is OFF/);
  assert.match(ess, /## Block A — Role Summary/);
  assert.ok(!ess.includes("## Block F — Interview Plan"));
  assert.match(ess, /# Where|# What you were given instead of career-ops' files/);
  const withResearch = focusedEvaluateInstructions(["summary", "research"])!;
  assert.match(withResearch, /## Block G — Posting Legitimacy/);
  assert.match(withResearch, /External research is enabled/);
});

test("the primary market's evaluation and apply files layer on the English ones (modes/_markets.md)", async () => {
  const { languageBlock } = await import("../lib/modes/language");
  const ev = languageBlock({ language: { markets: "de\nfr" } }, { markets: true, modeFile: "evaluation" })!;
  assert.match(ev, /# career-ops `modes\/de\/angebot\.md` — the primary market's evaluation mode/);
  assert.match(ev, /The English file wins any conflict/);
  assert.doesNotMatch(ev, /modes\/fr\/offre\.md/);
  const ap = languageBlock({ language: { markets: "fr" } }, { markets: true, modeFile: "apply" })!;
  assert.match(ap, /# career-ops `modes\/fr\/postuler\.md`/);
  assert.doesNotMatch(languageBlock({ language: { markets: "de" } }, { markets: true })!, /angebot\.md/);
});

test("modes/_markets.md: `modes` as a list entry — a declared market with no localized set", async () => {
  const { languageBlock, languageSettings } = await import("../lib/modes/language");
  assert.deepEqual(languageSettings({ language: { markets: "modes\nmodes/de" } }).markets, ["modes", "de"]);
  assert.equal(languageBlock({ language: { markets: "modes" } }, { markets: true, modeFile: "evaluation" }), null, "a lone `modes` is the default");
  const first = languageBlock({ language: { markets: "modes\nde" } }, { markets: true, modeFile: "evaluation" })!;
  assert.match(first, /The first, `modes`, is primary/);
  assert.match(first, /modes\/de\/_shared\.md/);
  assert.doesNotMatch(first, /primary market's evaluation mode/, "`modes` first keeps oferta.md: no market evaluation file");
  assert.doesNotMatch(first, /`modes\/modes/);
  const second = languageBlock({ language: { markets: "de\nmodes" } }, { markets: true, modeFile: "evaluation" })!;
  assert.match(second, /primary market's evaluation mode/, "a localized primary still layers its own file");
  assert.match(second, /the English `modes\/_shared\.md` above is its baseline, not added again/);
});
