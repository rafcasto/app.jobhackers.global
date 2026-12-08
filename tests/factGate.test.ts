import { test } from "node:test";
import assert from "node:assert/strict";
import { allowPatch, checkCvFacts, exceptions, factConfigText, removePatch } from "../lib/pdf/factGate";
import { renderLatexCv } from "../lib/pdf/latex";
import { visibilityId } from "../lib/pdf/careerops/facts/verify-cv-facts.mjs";
import type { Workbook } from "../lib/pipeline/types";

const CV = "# Jane Doe\n\n## Experience\n### Acme — Platform Engineer\n2020 - 2024\n- Cut deploy time by 40% across 12 services using Terraform\n\n### Secret Labs\n<!-- visibility: hidden -->\n- Built a 99.99% uptime pager\n";
const wb = (extra: Workbook = {}): Workbook => ({ "master-cv": { cv: CV }, proof: { proof: "- Mentored 6 engineers" }, ...extra });
const job = (bullet: string, company = "Acme") => `<div class="job"><div class="job-company">${company}</div><div class="job-role">Platform Engineer</div><ul><li>${bullet}</li></ul></div>`;

test("fact gate: sourced claims pass (cv.md and the proof points); invented metrics and tools block with upstream's message", () => {
  assert.equal(checkCvFacts(job("Cut deploy time by 40% across 12 services using Terraform") + "<ul><li>Mentored 6 engineers</li></ul>", wb()).verdict, "pass");
  const bad = checkCvFacts(job("Cut deploy time by 75% across 12 services using Terraform and Kubernetes"), wb(), { label: "cv.pdf" });
  assert.equal(bad.verdict, "block");
  assert.deepEqual(bad.invented, ["75%"]);
  assert.deepEqual(bad.unsupportedFacts.map((c) => [c.kind, c.value]), [["tool", "kubernetes"]]);
  assert.match(bad.message ?? "", /^Fact check failed for cv\.pdf: metric-like claims absent from sources: 75%/);
});

test("fact gate: a hidden cv.md entry is no evidence; an allowed exception (config/cv-facts.json) clears a block", () => {
  const hidden = checkCvFacts(job("Built a 99.99% uptime pager", "Secret Labs"), wb());
  assert.equal(hidden.verdict, "block");
  let rules: Workbook = wb({ "cv-facts": allowPatch(wb(), "metric", "75%") });
  rules = wb({ "cv-facts": allowPatch(rules, "fact", "kubernetes") });
  assert.deepEqual(exceptions(rules), [{ kind: "metric", value: "75%" }, { kind: "fact", value: "kubernetes" }]);
  const ok = checkCvFacts(job("Cut deploy time by 75% across 12 services using Terraform and Kubernetes"), rules);
  assert.equal(ok.verdict, "pass");
  assert.equal(ok.configMissing, false);
  assert.deepEqual(exceptions(wb({ "cv-facts": removePatch(rules, "metric", "75%") })), [{ kind: "fact", value: "kubernetes" }]);
  assert.equal(visibilityId("🚀✨").length, "entry-".length + 8, "symbol-only headings hash through the browser sha256");
});

test("fact gate on LaTeX: the payload's fact surface (cv-payload-facts.mjs); a member's own .tex counts as a source", () => {
  const payload = { name: "Jane Doe", experience: [{ company: "Acme", role: "Platform Engineer", dates: "2020 - 2024", bullets: ["Cut deploy time by 90% across 12 services"] }] };
  const built = renderLatexCv(payload);
  assert.match(built.factSurface, /class="job-company">Acme</);
  assert.deepEqual(checkCvFacts(built.factSurface, wb()).invented, ["90%"]);
  const tex = "\\begin{document}\\resumeItem{Cut infrastructure costs by 35\\%}\\end{document}";
  assert.equal(checkCvFacts(tex, wb()).verdict, "block");
  assert.equal(checkCvFacts(tex, wb(), { extraSources: { "source.tex": tex } }).verdict, "pass");
});

test("voice check (cv-voice.mjs): a stock phrase not in the CV blocks, a long dash warns, allow_facts makes it the member's words", () => {
  const html = job("Spearheaded cutting deploy time by 40% across 12 services using Terraform");
  const r = checkCvFacts(html, wb(), { label: "cv.pdf", voice: { text: html, mode: "pdf" } });
  assert.equal(r.verdict, "block");
  assert.deepEqual(r.voice?.issues.filter((i) => i.kind === "banned-phrase").map((i) => i.value), ["spearheaded"]);
  assert.match(r.message ?? "", /^Voice check failed for cv\.pdf: "spearheaded"/);
  const allowed = checkCvFacts(html, wb({ "cv-facts": allowPatch(wb(), "fact", "spearheaded") }), { voice: { text: html, mode: "pdf" } });
  assert.equal(allowed.verdict, "pass");
  const dash = job("Cut deploy time by 40% across 12 services — using Terraform");
  const d = checkCvFacts(dash, wb(), { voice: { text: dash, mode: "pdf" } });
  assert.equal(d.verdict, "warn");
  assert.match(d.voice?.dash ?? "", /an em dash/);
  const tex = "\\begin{document}\\resumeItem{Leveraged Terraform to cut deploy time by 40\\%}\\end{document}";
  assert.equal(checkCvFacts(tex, wb(), { voice: { text: tex, mode: "latex" } }).voice?.tell?.includes('"leveraged"'), true);
});

test("fact rules (CV › Fact rules = config/cv-facts.json): forbidden blocks, warn warns, swaps allow a verb change, a bad swap is reported", () => {
  assert.equal(factConfigText(wb()), null, "no rules: the file is missing, as upstream reports");
  const legacy = wb({ "cv-facts": { config: JSON.stringify({ allow_metrics: ["10 users"] }) } });
  assert.match(factConfigText(legacy) ?? "", /10 users/, "step 25's JSON field still counts");
  const html = job("Cut deploy time by 40% across 12 services using Terraform, maybe for a Fortune 500 client");
  const r = checkCvFacts(html, wb({ "cv-facts": { forbidden_phrases: "Fortune 500", warn_phrases: "maybe" } }));
  assert.equal(r.verdict, "block");
  assert.deepEqual(r.forbidden, ["Fortune 500"]);
  assert.deepEqual(r.warnings, ["maybe"]);
  const drift = job("Led deploy time cuts of 40% across 12 services using Terraform");
  const driftCv = "# Jane\n\n## Experience\n### Acme — Platform Engineer\n- Used Terraform to cut deploy time by 40% across 12 services\n";
  const d = checkCvFacts(drift, { "master-cv": { cv: driftCv } });
  const swap = checkCvFacts(drift, { "master-cv": { cv: driftCv }, "cv-facts": { allow_swaps: "used -> led" } });
  assert.ok(d.unsupportedFacts.some((c) => c.kind === "drift") || d.advisoryFacts.some((c) => c.kind === "drift"), "the verb change is caught");
  assert.ok(!swap.unsupportedFacts.some((c) => c.kind === "drift") && !swap.advisoryFacts.some((c) => c.kind === "drift"), "an allowed swap clears it");
  const bad = checkCvFacts(html, wb({ "cv-facts": { allow_swaps: "just one side" } }));
  assert.equal(bad.verdict, "block");
  assert.match(bad.configError ?? "", /allow_swaps entries must read "source word -> CV word"/);
});

test("ask-first entries (--allow-ask): blocked until approved for this application; a stale approval is set aside, not applied", () => {
  const cv = "# Jane\n\n## Experience\n### Acme — Platform Engineer\n- Cut deploy time by 40%\n\n### Stealth Startup\n<!-- visibility: ask -->\n- Built the billing system\n\n### Secret Labs\n<!-- visibility: hidden -->\n- Built a pager\n";
  const w: Workbook = { "master-cv": { cv } };
  const html = job("Built the billing system", "Stealth Startup");
  const blocked = checkCvFacts(html, w);
  assert.equal(blocked.verdict, "block");
  const ask = blocked.unsupportedFacts.find((c) => c.kind === "ask-first");
  assert.deepEqual([ask?.value, ask?.id], ["Stealth Startup", "stealth-startup"]);
  const ok = checkCvFacts(html, w, { allowAsk: ["stealth-startup"] });
  assert.equal(ok.verdict, "pass");
  assert.deepEqual(ok.withheld.filter((e) => e.approved).map((e) => e.title), ["Stealth Startup"]);
  const stale = checkCvFacts(html, w, { allowAsk: ["stealth-co", "secret-labs"] });
  assert.deepEqual(stale.staleAsk, ["stealth-co", "secret-labs"], "a renamed heading and a hidden entry never pass as consent");
  assert.equal(stale.verdict, "block");
  assert.equal(stale.configError, undefined);
});

test("CV Studio rewrite check (unsupportedRewriteClaims): cv.md facts, this bullet's metrics, the verb, stock phrases", async () => {
  const { rewriteClaims } = await import("../lib/pdf/factGate");
  const cv = "# Jane\n\n## Experience\n### Acme — Platform Engineer\n- Cut deploy time by 40% across 12 services using Terraform\n- Grew revenue 3x in a year\n";
  const w: Workbook = { "master-cv": { cv } };
  const bullet = "Cut deploy time by 40% across 12 services using Terraform";
  assert.deepEqual(rewriteClaims("Cut deploy time 40% across 12 services with Terraform", bullet, w).claims, []);
  assert.ok(rewriteClaims("Cut deploy time by 40% across 12 services using Terraform and Kubernetes", bullet, w).claims.includes("kubernetes"), "a tool cv.md lacks");
  assert.ok(rewriteClaims("Cut deploy time by 40% across 12 services, growing revenue 3x", bullet, w).claims.includes("3x"), "a true metric from another bullet doesn't move in");
  assert.ok(rewriteClaims("Spearheaded cutting deploy time by 40% across 12 services using Terraform", bullet, w).claims.includes("spearheaded"));
  assert.match(rewriteClaims("Cut deploy time by 40% across 12 services — using Terraform", bullet, w).warning ?? "", /em dash/);
});

test("voice-dna.md (Narrative › Voice DNA): wording written there counts as the member's own; its banned list does not", () => {
  const html = job("Spearheaded cutting deploy time by 40% across 12 services using Terraform");
  const voice = { text: html, mode: "pdf" as const };
  assert.match(checkCvFacts(html, wb(), { voice }).voice?.tell ?? "", /"spearheaded"/);
  assert.equal(checkCvFacts(html, wb({ "voice-dna": { dna: "# VOICE DNA\n\n## Phrases I use\n- I spearheaded it, plainly.\n" } }), { voice }).voice?.tell, null);
  assert.match(checkCvFacts(html, wb({ "voice-dna": { dna: "# VOICE DNA\n\n## 3. Banned list\n- spearheaded\n" } }), { voice }).voice?.tell ?? "", /"spearheaded"/, "upstream skips banned / patterns-to-avoid sections");
});
