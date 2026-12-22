import { test } from "node:test";
import assert from "node:assert/strict";
import { FLOW, ROUTES, currentStep, flowPage, pickRows, resolveTool, type FlowTool } from "../lib/flow/steps";
import { INTERVIEW, KIT, kitStarted } from "../lib/pipeline/kitTools";
import { STATES, funnelRank, stageOf, type ApplicationState } from "../lib/pipeline/stages";
import type { Application } from "../lib/pipeline/types";

const steps = FLOW.flatMap((p) => p.steps.map((s) => ({ page: p.key, step: s })));
const tools = steps.flatMap(({ page, step }) => step.tools.map((t) => ({ page, step: step.key, tool: t })));
const id = (t: FlowTool) => (t.kind === "route" ? `route:${t.route}` : `${t.kind}:${t.slug}`);

test("every step's tool is a KIT or INTERVIEW slug, or a known route", () => {
  for (const { page, step, tool } of tools) {
    if (tool.kind === "route") assert.ok(tool.route in ROUTES, `${page}/${step}: unknown route ${tool.route}`);
    else assert.ok((tool.kind === "kit" ? KIT : INTERVIEW).some((k) => k.slug === tool.slug), `${page}/${step}: unknown ${tool.kind} slug ${tool.slug}`);
  }
});

test("no tool is listed twice", () => {
  const ids = tools.map((t) => id(t.tool));
  assert.equal(new Set(ids).size, ids.length, `duplicates: ${ids.filter((x, i) => ids.indexOf(x) !== i).join(", ")}`);
});

test("every KIT and INTERVIEW tool appears in exactly one step", () => {
  for (const [kind, list] of [["kit", KIT], ["interview", INTERVIEW]] as const) {
    for (const k of list) {
      const where = tools.filter((t) => t.tool.kind === kind && t.tool.slug === k.slug);
      assert.equal(where.length, 1, `${kind} ${k.slug} is in ${where.length} steps`);
    }
  }
});

test("every status a page, picker or step names is a valid ApplicationState", () => {
  const valid = new Set<string>(STATES);
  for (const p of FLOW) {
    for (const s of p.states) assert.ok(valid.has(s), `${p.key}: ${s}`);
    for (const s of p.picker?.states ?? []) assert.ok(valid.has(s), `${p.key} picker: ${s}`);
    for (const st of p.steps) if (st.sets) assert.ok(valid.has(st.sets), `${p.key}/${st.key}: ${st.sets}`);
  }
});

test("all 12 statuses are listed on at least one page of the journey map", () => {
  assert.equal(STATES.length, 12);
  const listed = new Set(FLOW.flatMap((p) => p.states));
  for (const s of STATES) assert.ok(listed.has(s), `${s} is on no page`);
});

test("step keys are unique within a page, and only Fill & submit and Go / No-go show a status", () => {
  for (const p of FLOW) assert.equal(new Set(p.steps.map((s) => s.key)).size, p.steps.length, p.key);
  assert.deepEqual(steps.filter((s) => s.step.sets).map((s) => `${s.page}/${s.step.key}→${s.step.sets}`), ["apply/submit→applied", "close/gonogo→hired"]);
});

test("the KIT and INTERVIEW lists moved unchanged", () => {
  assert.deepEqual(KIT.map((k) => k.slug), ["research", "tailored-cv", "cv-pdf", "cover-letter", "answers", "email"]);
  assert.deepEqual(INTERVIEW.map((k) => k.slug), ["prep", "plan", "practice", "debrief", "red-flags", "offer", "salary-gap"]);
});

test("tools resolve to the existing application routes", () => {
  assert.deepEqual(resolveTool({ kind: "kit", slug: "research" }, "a1"), { label: "Company research", body: KIT[0].body, href: "/pipeline/a1/kit/research" });
  assert.equal(resolveTool({ kind: "interview", slug: "salary-gap" }, "a1").href, "/pipeline/a1/interview/salary-gap");
  assert.equal(resolveTool({ kind: "route", route: "apply-checklist" }, "a1").href, "/pipeline/a1/apply");
  assert.equal(resolveTool({ kind: "route", route: "cv-studio" }, "a1").href, "/pipeline/a1/cv-studio");
  assert.equal(resolveTool({ kind: "route", route: "latex" }, "a1").href, "/pipeline/a1/latex");
  assert.equal(resolveTool({ kind: "route", route: "story-bank" }, "a1").href, "/interview?id=a1&step=star");
  assert.equal(resolveTool({ kind: "route", route: "assessments" }, "a1").href, "/interview?id=a1&step=prep&tool=assessments");
  assert.equal(resolveTool({ kind: "route", route: "outcome" }, "a1").href, "/close?id=a1&step=gonogo");
  assert.throws(() => resolveTool({ kind: "kit", slug: "nope" }, "a1"));
});

test("currentStep: ?step= picks a step, anything else falls back to the first", () => {
  const kit = flowPage("apply").steps;
  assert.equal(currentStep(kit, "cover")?.key, "cover");
  assert.equal(currentStep(kit, null)?.key, "outreach");
  assert.equal(currentStep(kit, "nope")?.key, "outreach");
  assert.equal(currentStep([], "x"), undefined);
});

test("kitStarted: no drafts → false; any one draft field → true", () => {
  assert.equal(kitStarted({}), false);
  assert.equal(kitStarted({ research: "", outreach: null }), false);
  assert.equal(kitStarted({ outreach: { linkedinRecruiterNote: "   " } }), false);
  for (const key of ["research", "tailoredCv", "cvPayload", "coverLetter", "answers", "email"] as const) assert.equal(kitStarted({ [key]: "draft" }), true, key);
  assert.equal(kitStarted({ outreach: { referralRequestMessage: "Hi Sam" } }), true);
});

const row = (over: Partial<Application> & { id: string; state: ApplicationState }): Application =>
  ({ company: "Acme", role: "Engineer", score: null, stateAt: "2026-12-01", discoveredAt: "2026-12-01", appliedAt: null, discardReason: null, notes: "", ...over }) as Application;

test("one place at a time: an evaluated role is in Evaluate or Apply, never both", () => {
  const apps = [
    row({ id: "fresh", state: "evaluated", score: 4.2 }),
    row({ id: "started", state: "evaluated", score: 3.1, research: "notes" }),
    row({ id: "outreach", state: "evaluated", score: 4.6, outreach: { linkedinRecruiterNote: "Hello" } }),
    row({ id: "applied", state: "applied", score: 4.8, tailoredCv: "cv" }),
    row({ id: "pitch", state: "speculative", score: 4.0 }),
  ];
  const evaluate = pickRows(apps, flowPage("evaluate").picker!).map((a) => a.id);
  const apply = pickRows(apps, flowPage("apply").picker!).map((a) => a.id);
  assert.deepEqual(evaluate, ["fresh"]);
  assert.deepEqual(apply, ["outreach", "started"], "highest score first");
  assert.ok(!evaluate.some((x) => apply.includes(x)));
  // Apply keeps the role in ?id= listed while its first draft runs.
  assert.deepEqual(pickRows(apps, flowPage("apply").picker!, "fresh").map((a) => a.id), ["outreach", "fresh", "started"]);
  assert.deepEqual(pickRows(apps, flowPage("interview").picker!), []);
});

test("pitches: stageOf and funnelRank unchanged, and no flow step sets Speculative", () => {
  assert.equal(stageOf("speculative"), "evaluated");
  assert.equal(funnelRank("speculative"), 0);
  assert.deepEqual(STATES.map((s) => stageOf(s)), ["discovered", "evaluated", "evaluated", "applied", "responded", "assessment", "interview", "offer", "hired", null, null, null]);
  // Speculative is written only once a pitch is sent: only the pitch variant of Fill & submit names it (tests/pitch.test.ts).
  assert.ok(!steps.some((s) => s.step.sets === "speculative"));
  assert.ok(!FLOW.some((p) => p.picker?.states.includes("speculative")), "a sent pitch is never on Evaluate or Apply");
});


test("Evaluate card: For = strengths, Against = blockers then gaps, at most three; facts from the summary", async () => {
  const { evaluateCard } = await import("../lib/flow/evaluate");
  const bare = evaluateCard({ score: 3.2, report: "", summary: { seniority: "Senior", remote: "Remote", advertised_comp: null } as Application["summary"], source: "scan" });
  assert.deepEqual(bare.pros, []);
  assert.deepEqual(bare.cons, []);
  assert.deepEqual(bare.facts, ["Senior", "Remote"]);
  assert.equal(bare.aboveLine, false);
  assert.equal(bare.band, "maybe");
  assert.equal(bare.pitch, false);
  assert.equal(evaluateCard({ score: 4.0, source: "gambit" }).aboveLine, true);
  assert.equal(evaluateCard({ score: 4.0, source: "gambit" }).pitch, true);
  assert.equal(evaluateCard({ score: null }).band, null);
});

test("Evaluate card reads For / Against from the report's Machine Summary", async () => {
  const { evaluateCard } = await import("../lib/flow/evaluate");
  const report = "# Eval\n\n## Machine Summary\n\n```yaml\narchetype: \"Platform\"\nscore: 4.2\ntop_strengths:\n  - \"Kubernetes at scale\"\n  - \"Led a platform team\"\n  - \"Go\"\n  - \"Fourth\"\nhard_stops:\n  - \"US-only residency\"\nsoft_gaps:\n  - \"Terraform\"\n  - \"Rust\"\n  - \"Kafka\"\n```\n";
  const c = evaluateCard({ score: 4.2, report });
  assert.deepEqual(c.pros, ["Kubernetes at scale", "Led a platform team", "Go"]);
  assert.deepEqual(c.cons, [{ text: "US-only residency", blocker: true }, { text: "Terraform", blocker: false }, { text: "Rust", blocker: false }]);
  assert.equal(c.band, "apply");
});

test("Skip notes: the application page's format under the apply line; Evaluate names itself at or above it", async () => {
  const { evaluateSkipNote, kitSkipNote, skipNote } = await import("../lib/pipeline/skipNote");
  assert.equal(skipNote(3.4), "Scored 3.4 — under the 4.0 apply line");
  assert.equal(skipNote(null), "Scored — — under the 4.0 apply line");
  assert.equal(evaluateSkipNote(3.9), "Scored 3.9 — under the 4.0 apply line");
  assert.equal(evaluateSkipNote(4.0), "Skipped from Evaluate — scored 4.0");
  assert.equal(evaluateSkipNote(4.6), "Skipped from Evaluate — scored 4.6");
  assert.equal(kitSkipNote(4.2), "Skipped from the Application kit — scored 4.2");
  assert.equal(kitSkipNote(3.0), "Scored 3.0 — under the 4.0 apply line");
});

test("Tailor CV lists Tailored CV, CV PDF, CV Studio — in that order, each open in the kit page", async () => {
  const { CV_TOOLS, cvHref, cvTool } = await import("../lib/flow/cv");
  assert.deepEqual(CV_TOOLS.map((t) => t.label), ["Tailored CV", "CV PDF", "CV Studio"]);
  assert.deepEqual(flowPage("apply").steps.find((s) => s.key === "cv")!.tools.map(id), ["kit:tailored-cv", "kit:cv-pdf", "route:cv-studio"]);
  assert.equal(cvHref("a 1", "studio"), "/apply?id=a%201&step=cv&tool=studio");
  assert.equal(cvTool(null), "tailored");
  assert.equal(cvTool("email"), "tailored", "another step's tool falls back to the first");
  assert.equal(cvTool("pdf"), "pdf");
});

test("Interview kit: Preparation lists four tools in order, each open in the kit page; the other steps hold one", async () => {
  const { PREP_TOOLS, STORY_TOOLS, DEBRIEF_TOOLS, FLAG_TOOLS, interviewHref, prepTool } = await import("../lib/flow/interview");
  assert.deepEqual(PREP_TOOLS.map((t) => t.label), ["Interview prep", "Prep plan", "Practice a round", "Assessments"]);
  assert.deepEqual(flowPage("interview").steps.map((s) => s.key), ["prep", "star", "debrief", "flags"]);
  assert.deepEqual([STORY_TOOLS, DEBRIEF_TOOLS, FLAG_TOOLS].map((t) => t.length), [1, 1, 1]);
  assert.equal(prepTool(null), "prep");
  assert.equal(prepTool("studio"), "prep", "another step's tool falls back to the first");
  assert.equal(prepTool("practice"), "practice");
  assert.equal(interviewHref("a 1", "prep", "plan"), "/interview?id=a%201&step=prep&tool=plan");
  assert.equal(interviewHref("a1", "debrief"), "/interview?id=a1&step=debrief");
});

test("Interview kit: each tool says where it stands", async () => {
  const { prepStatus, storyCount, storyStatus, debriefStatus, flagStatus } = await import("../lib/flow/interview");
  assert.deepEqual(prepStatus({}), {
    prep: { text: "Not started", done: false }, plan: { text: "Not started", done: false },
    practice: { text: "Not started", done: false }, assessments: { text: "None logged", done: false },
  });
  const row = { kind: "skills-test" } as never;
  assert.deepEqual(prepStatus({ interviewPrep: "x", interviewPlan: "x", practice: "x", assessments: [row, row] }), {
    prep: { text: "Done", done: true }, plan: { text: "Planned", done: true },
    practice: { text: "Practised", done: true }, assessments: { text: "2 logged", done: true },
  });
  assert.equal(prepStatus({ interviewPrep: "  " }).prep.done, false, "whitespace is not a draft");
  assert.equal(storyCount("A\nS: x\n\n\nB\nS: y\n"), 2);
  assert.deepEqual(storyStatus(undefined), { text: "No stories yet", done: false });
  assert.deepEqual(storyStatus("A\nS: x"), { text: "1 story", done: true });
  assert.equal(storyStatus("A\n\nB").text, "2 stories");
  assert.deepEqual(debriefStatus({ debrief: "x" }), { text: "Done", done: true });
  assert.deepEqual(flagStatus({ redFlags: "x" }), { text: "Checked", done: true });
  assert.deepEqual(flagStatus({}), { text: "Not started", done: false });
});

test("Close the deal: every step holds one tool, open in the page", async () => {
  const { NEGOTIATE_TOOLS, CONTRACT_TOOLS, DECIDE_TOOLS, DECISIONS, closeHref } = await import("../lib/flow/close");
  const { OUTCOME_MAP } = await import("../lib/pipeline/calibrate");
  assert.deepEqual(flowPage("close").steps.map((s) => s.key), ["negotiate", "contract", "gonogo"]);
  assert.deepEqual(flowPage("close").steps.map((s) => s.tools.map(id)), [["interview:salary-gap"], ["interview:offer"], ["route:outcome"]]);
  assert.deepEqual([NEGOTIATE_TOOLS, CONTRACT_TOOLS, DECIDE_TOOLS].map((t) => t.length), [1, 1, 1]);
  assert.equal(closeHref("a 1", "contract"), "/close?id=a%201&step=contract");
  // Go → Hired, No-go → Discarded, they said no → Rejected.
  assert.deepEqual(DECISIONS.map((d) => OUTCOME_MAP[d].state), ["hired", "discarded", "rejected"]);
});

test("Close the deal: each tool says where it stands, and a decided role stays in view", async () => {
  const { negotiateStatus, contractStatus, decideStatus, isDecided, decidedId } = await import("../lib/flow/close");
  assert.deepEqual(negotiateStatus({}), { text: "Not started", done: false });
  assert.deepEqual(negotiateStatus({ salaryGap: "x" }), { text: "Talking points drafted", done: true });
  assert.equal(contractStatus({ offerPrep: "  " }).done, false, "whitespace is not a draft");
  assert.deepEqual(contractStatus({ offerPrep: "x" }), { text: "Walked through", done: true });
  assert.deepEqual(decideStatus({ state: "offer" }), { text: "Not decided", done: false });
  assert.deepEqual(decideStatus({ state: "hired" }), { text: "Hired", done: true });
  const at = "2026-12-01";
  const apps = [
    { id: "open", state: "offer" as const, outcomes: [{ at, type: "offer_received" as const }] },
    { id: "won", state: "hired" as const, outcomes: [{ at, type: "offer_received" as const }, { at, type: "hired" as const }] },
    { id: "declined", state: "discarded" as const, outcomes: [{ at, type: "offer_declined" as const }] },
    { id: "ghosted", state: "discarded" as const, outcomes: [{ at, type: "no_response" as const }] },
    { id: "old", state: "rejected" as const },
  ];
  assert.deepEqual(apps.filter(isDecided).map((a) => a.id), ["won", "declined"]);
  assert.equal(decidedId(apps, "won"), "won");
  assert.equal(decidedId(apps, "open"), null, "an open offer is listed by the picker itself");
  assert.equal(decidedId(apps, "ghosted"), null, "a role that never reached a decision here is not pulled in");
  assert.equal(decidedId(apps, "old"), null);
  assert.equal(decidedId(apps, null), null);
});
