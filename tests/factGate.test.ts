import { test } from "node:test";
import assert from "node:assert/strict";
import { allowException, checkCvFacts, exceptions, removeException } from "../lib/pdf/factGate";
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
  let cfg = allowException(null, "metric", "75%");
  cfg = allowException(cfg, "fact", "kubernetes");
  assert.deepEqual(exceptions(cfg), [{ kind: "metric", value: "75%" }, { kind: "fact", value: "kubernetes" }]);
  const ok = checkCvFacts(job("Cut deploy time by 75% across 12 services using Terraform and Kubernetes"), wb({ "cv-facts": { config: cfg } }));
  assert.equal(ok.verdict, "pass");
  assert.equal(ok.configMissing, false);
  assert.deepEqual(exceptions(removeException(cfg, "metric", "75%")), [{ kind: "fact", value: "kubernetes" }]);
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
  const allowed = checkCvFacts(html, wb({ "cv-facts": { config: allowException(null, "fact", "spearheaded") } }), { voice: { text: html, mode: "pdf" } });
  assert.equal(allowed.verdict, "pass");
  const dash = job("Cut deploy time by 40% across 12 services — using Terraform");
  const d = checkCvFacts(dash, wb(), { voice: { text: dash, mode: "pdf" } });
  assert.equal(d.verdict, "warn");
  assert.match(d.voice?.dash ?? "", /an em dash/);
  const tex = "\\begin{document}\\resumeItem{Leveraged Terraform to cut deploy time by 40\\%}\\end{document}";
  assert.equal(checkCvFacts(tex, wb(), { voice: { text: tex, mode: "latex" } }).voice?.tell?.includes('"leveraged"'), true);
});
