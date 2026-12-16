import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanArchetypes, matchTitle, previewLine, tokens, type SearchArchetype } from "../lib/search/archetypes";
import { titlePasses } from "../lib/posting/ats";
import { captureFromHtml } from "../lib/posting/capture";
import { fallbackArchetypes, profileHash, refreshSearchProfile, toSearchArchetypes, RETRY_AFTER_MS, type ProfileStore, type SearchProfile } from "../lib/search/expand";

// ---- Words, not substrings ----

test("titles and phrases become whole words: abbreviations spelt out, accents and stopwords gone, plurals folded", () => {
  assert.deepEqual(tokens("Sr. ML Engineer"), ["senior", "machine", "learning", "engineer"]);
  assert.deepEqual(tokens("Head of AI & Data"), ["head", "artificial", "intelligence", "data"]);
  assert.deepEqual(tokens("Front-End Developers"), ["frontend", "developer"]);
  assert.deepEqual(tokens("VP, Engineering"), ["vice", "president", "engineering"]);
  assert.deepEqual(tokens("Développeur"), ["developpeur"]);
  assert.deepEqual(tokens("the of and"), []);
});

test("\"Engineer, Machine Learning\" matches \"ML Engineer\"; \"Maintenance Technician\" does not match \"AI\"", () => {
  assert.ok(matchTitle("Engineer, Machine Learning", ["ML Engineer"], []).matches);
  assert.ok(matchTitle("Machine Learning Engineer", ["ML Engineer"], []).matches);
  assert.ok(matchTitle("Senior ML Engineer", ["Machine Learning Engineer"], []).matches);
  assert.ok(!matchTitle("Maintenance Technician", ["AI"], []).matches);
  assert.ok(!matchTitle("Painter", ["AI"], []).matches);
  assert.ok(matchTitle("Head of AI", ["AI"], []).matches);
  assert.ok(matchTitle("Artificial Intelligence Lead", ["AI"], []).matches);
  // Through the old door too — /api/discover and anyone else still calling titlePasses.
  assert.equal(titlePasses("Maintenance Technician", ["ai"], []), false);
  assert.equal(titlePasses("Head of Applied AI", ["head of"], ["intern"]), true);
  assert.equal(titlePasses("AI Intern", ["ai"], ["intern"]), false);
  assert.equal(titlePasses("Anything", [], []), true);
});

// ---- Archetypes ----

const ARCHETYPES: SearchArchetype[] = [
  { name: "Solutions Architect", fit: "secondary", titles: ["Solutions Engineer", "Customer Engineer", "Forward Deployed Engineer", "Platform Engineer"], exclude: [] },
  { name: "AI Platform Lead", fit: "primary", titles: ["Head of ML Platform", "AI Infrastructure Lead", "Staff ML Engineer", "Platform Engineer"], exclude: ["Sales Engineer", "Pre-Sales"] },
  { name: "Developer Advocate", fit: "adjacent", titles: ["Developer Relations", "Engineer"], exclude: [] },
];

test("a title is labelled with the archetype it hit — primary first, then secondary, then adjacent, whatever the list's order", () => {
  assert.deepEqual(matchTitle("Head of Machine Learning Platform", [], [], ARCHETYPES), { matches: true, archetype: "AI Platform Lead", fit: "primary" });
  assert.deepEqual(matchTitle("Forward-Deployed Engineer", [], [], ARCHETYPES), { matches: true, archetype: "Solutions Architect", fit: "secondary" });
  assert.deepEqual(matchTitle("Developer Relations Lead", [], [], ARCHETYPES), { matches: true, archetype: "Developer Advocate", fit: "adjacent" });
  // "Platform Engineer" is a title of the primary and the secondary archetype: the primary wins the label.
  assert.deepEqual(matchTitle("Platform Engineer", [], [], ARCHETYPES), { matches: true, archetype: "AI Platform Lead", fit: "primary" });
  // The archetype's own name counts as a title.
  assert.deepEqual(matchTitle("Senior Solutions Architect", [], [], ARCHETYPES), { matches: true, archetype: "Solutions Architect", fit: "secondary" });
  assert.deepEqual(matchTitle("Office Manager", [], [], ARCHETYPES), { matches: false });
});

test("an archetype's own exclusion beats its titles; the global exclusion beats everything", () => {
  // "Sales Engineer" is excluded by the primary archetype; the adjacent one lists the bare "Engineer" and excludes
  // nothing, so the role still passes — labelled as adjacent, not primary.
  assert.deepEqual(matchTitle("Sales Engineer", [], [], ARCHETYPES), { matches: true, archetype: "Developer Advocate", fit: "adjacent" });
  const strict = ARCHETYPES.map((a) => (a.name === "Developer Advocate" ? { ...a, exclude: ["Sales"] } : a));
  assert.deepEqual(matchTitle("Sales Engineer", [], [], strict), { matches: false });
  assert.deepEqual(matchTitle("Pre-Sales Engineer", [], [], strict), { matches: false });
  // The member's "Always exclude" list wins over any archetype.
  assert.deepEqual(matchTitle("Head of ML Platform", [], ["platform"], ARCHETYPES), { matches: false });
});

test("extra keywords still match, unlabelled, on top of the archetypes; with nothing to match against, everything passes", () => {
  assert.deepEqual(matchTitle("Chief of Staff", ["chief of staff"], [], ARCHETYPES), { matches: true });
  assert.deepEqual(matchTitle("Chief of Staff", [], [], ARCHETYPES), { matches: false });
  assert.deepEqual(matchTitle("Anything at all", [], [], []), { matches: true });
  assert.deepEqual(matchTitle("Anything at all", [], ["anything"], []), { matches: false });
});

test("archetypes arriving in a request body are cleaned, never trusted", () => {
  const got = cleanArchetypes([
    { name: "  AI Platform  Lead ", fit: "primary", titles: ["Head of ML Platform", 42, "", "  x "], exclude: "not a list" },
    { name: "Backup", fit: "whatever", titles: [], exclude: [] },
    { fit: "primary", titles: ["no name"] },
    null, "string", { name: "" },
  ]);
  assert.deepEqual(got, [
    { name: "AI Platform Lead", fit: "primary", titles: ["Head of ML Platform", "x"], exclude: [] },
    { name: "Backup", fit: "secondary", titles: [], exclude: [] },
  ]);
  assert.deepEqual(cleanArchetypes("nope"), []);
  assert.deepEqual(cleanArchetypes(undefined), []);
});

test("the preview line says how an archetype was read", () => {
  assert.equal(previewLine(ARCHETYPES[1]), "AI Platform Lead · primary · Head of ML Platform, AI Infrastructure Lead, Staff ML Engineer, Platform Engineer · skips: Sales Engineer, Pre-Sales");
  assert.equal(previewLine({ name: "Solo", fit: "adjacent", titles: ["Solo"], exclude: [] }), "Solo · adjacent · no other titles");
  assert.equal(previewLine({ name: "Many", fit: "primary", titles: ["a", "b", "c", "d", "e", "f"], exclude: [] }), "Many · primary · a, b, c, d, …");
});

// ---- A captured listing carries the archetype on each matching row ----

test("a captured Lever listing labels each matching row with its archetype", () => {
  const html = `<html><head><title>Acme</title></head><body><div class="postings">
    <a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556666">Staff Machine Learning Engineer</a>
    <a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556667">Customer Engineer</a>
    <a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556668">Sales Engineer</a>
    <a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556669">Office Manager</a>
  </div></body></html>`;
  const archetypes: SearchArchetype[] = [
    { name: "AI Platform Lead", fit: "primary", titles: ["Head of ML Platform", "AI Infrastructure Lead", "Staff ML Engineer"], exclude: ["Sales Engineer"] },
    { name: "Solutions Architect", fit: "secondary", titles: ["Solutions Engineer", "Customer Engineer", "Forward Deployed Engineer"], exclude: ["Sales Engineer"] },
  ];
  const r = captureFromHtml({ url: "https://jobs.lever.co/acme", html, archetypes, now: new Date("2026-12-04T09:00:00Z") });
  assert.equal(r.kind, "listing"); if (r.kind !== "listing") return;
  assert.equal(r.board?.ats, "lever");
  assert.deepEqual(r.jobs.map((j) => [j.title, j.matches, j.archetype ?? null, j.fit ?? null]), [
    ["Staff Machine Learning Engineer", true, "AI Platform Lead", "primary"],
    ["Customer Engineer", true, "Solutions Architect", "secondary"],
    ["Sales Engineer", false, null, null],
    ["Office Manager", false, null, null],
  ]);
  assert.equal(r.matched, 2);
  // Without archetypes or keywords the rows are as before: every one a match, none labelled.
  const plain = captureFromHtml({ url: "https://jobs.lever.co/acme", html });
  assert.equal(plain.kind, "listing"); if (plain.kind !== "listing") return;
  assert.ok(plain.jobs.every((j) => j.matches && !("archetype" in j)));
});

// ---- The cache and the fallback ----

const TEXT = "AI Platform Lead, Head level, my main target: roles like Head of ML Platform, AI Infrastructure Lead. Not sales roles. Solutions Architect, Senior, a backup option: Solutions Engineer, Customer Engineer.";

test("the cache hash changes when the archetypes text changes — or its context — and not otherwise", () => {
  const h = profileHash({ archetypes: TEXT, role: "Head of Applied AI", seniority: "Head of", industry: "fintech" });
  assert.equal(profileHash({ archetypes: ` ${TEXT} `, role: "Head of Applied AI", seniority: "Head of", industry: "fintech" }), h);
  assert.notEqual(profileHash({ archetypes: `${TEXT} Also Developer Advocate.`, role: "Head of Applied AI", seniority: "Head of", industry: "fintech" }), h);
  assert.notEqual(profileHash({ archetypes: TEXT, role: "CTO", seniority: "Head of", industry: "fintech" }), h);
  assert.notEqual(profileHash({ archetypes: TEXT }), h);
  assert.match(h, /^[0-9a-f]{32}$/);
});

test("the fallback keeps the archetype names and their fits, from plain text and from the old one-line format", () => {
  const plain = fallbackArchetypes(TEXT);
  assert.deepEqual(plain.map((a) => [a.name, a.fit]), [["AI Platform Lead", "primary"], ["Solutions Architect", "secondary"]]);
  assert.deepEqual(plain[0].titles, ["AI Platform Lead"]);
  const old = fallbackArchetypes("AI Platform Lead — Head — primary — someone who has taken LLM features to production\nSolutions Architect — Senior — adjacent — a builder who can talk to customers\nDeveloper Advocate — Senior — secondary — reach");
  assert.deepEqual(old.map((a) => [a.name, a.fit, a.level]), [["AI Platform Lead", "primary", "Head"], ["Solutions Architect", "adjacent", "Senior"], ["Developer Advocate", "secondary", "Senior"]]);
  assert.equal(old[0].buying, "someone who has taken LLM features to production");
  // The first archetype is primary when nothing says otherwise; the rest secondary.
  assert.deepEqual(fallbackArchetypes("Data Engineer\nAnalytics Engineer").map((a) => a.fit), ["primary", "secondary"]);
  assert.deepEqual(fallbackArchetypes(""), []);
});

function memoryStore(initial: SearchProfile | null = null) {
  const s = { value: initial, writes: 0 };
  const store: ProfileStore = { read: async () => s.value, write: async (p) => { s.value = p; s.writes++; } };
  return { store, s };
}

test("the profile is read once per change: a cache hit calls nothing; a failed read falls back to the names and retries after an hour", async () => {
  const inputs = { archetypes: TEXT, role: "Head of Applied AI" };
  let calls = 0;
  const expand = async () => { calls++; return [{ name: "AI Platform Lead", fit: "primary" as const, titles: ["Head of ML Platform"], exclude: ["Sales Engineer"], level: "Head" }]; };
  const { store, s } = memoryStore();
  const first = await refreshSearchProfile(inputs, store, { expand, now: () => 1_000 });
  assert.equal(first.source, "model"); assert.equal(calls, 1); assert.equal(s.writes, 1);
  const second = await refreshSearchProfile(inputs, store, { expand, now: () => 2_000 });
  assert.equal(second, first, "the same inputs come from the cache"); assert.equal(calls, 1);
  const changed = await refreshSearchProfile({ ...inputs, archetypes: `${TEXT} Also Developer Advocate.` }, store, { expand, now: () => 3_000 });
  assert.notEqual(changed.hash, first.hash); assert.equal(calls, 2);
  assert.deepEqual(toSearchArchetypes(changed), [{ name: "AI Platform Lead", fit: "primary", titles: ["Head of ML Platform"], exclude: ["Sales Engineer"] }]);

  // The model can't be reached: the names alone, for an hour.
  const failing = async () => { throw new Error("ANTHROPIC_API_KEY is not set"); };
  const fb = memoryStore();
  const fallback = await refreshSearchProfile(inputs, fb.store, { expand: failing, now: () => 10_000 });
  assert.equal(fallback.source, "fallback");
  assert.deepEqual(fallback.archetypes.map((a) => [a.name, a.fit]), [["AI Platform Lead", "primary"], ["Solutions Architect", "secondary"]]);
  assert.equal(fallback.retryAt, 10_000 + RETRY_AFTER_MS);
  assert.equal(fallback.error, "ANTHROPIC_API_KEY is not set");
  let tried = 0;
  const counting = async () => { tried++; throw new Error("still down"); };
  await refreshSearchProfile(inputs, fb.store, { expand: counting, now: () => 10_000 + RETRY_AFTER_MS - 1 });
  assert.equal(tried, 0, "inside the hour the fallback stands");
  const retried = await refreshSearchProfile(inputs, fb.store, { expand, now: () => 10_000 + RETRY_AFTER_MS + 1 });
  assert.equal(retried.source, "model", "after the hour it tries again");

  // No text: nothing to read, no call.
  const none = await refreshSearchProfile({ archetypes: "  " }, memoryStore().store, { expand: counting, now: () => 1 });
  assert.equal(none.source, "none"); assert.deepEqual(none.archetypes, []); assert.equal(tried, 0);
});

test("coveredBy: a keyword an archetype already catches is named; a wider or different keyword is not", async () => {
  const { coveredBy } = await import("../lib/search/archetypes");
  const a = [{ name: "AI Platform Lead", fit: "primary" as const, titles: ["Head of ML Platform", "Staff ML Engineer"], exclude: ["Sales"] }];
  assert.equal(coveredBy("Head of ML Platform", a), "AI Platform Lead");
  assert.equal(coveredBy("Senior Staff ML Engineer", a), "AI Platform Lead");
  assert.equal(coveredBy("ML Platform", a), undefined);
  assert.equal(coveredBy("Data Analyst", a), undefined);
  assert.equal(coveredBy("", a), undefined);
});
