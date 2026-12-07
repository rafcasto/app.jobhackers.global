import { test } from "node:test";
import assert from "node:assert/strict";
import { cvFileStem, experienceOrderProblem, injectPrintPageCss, markdownBold, pageFormatFor, parseExperienceStart, renderCvHtml, validatePayload, type CvPayload } from "../lib/pdf/cvHtml";
import { parseCvEnvelope, ENVELOPE_INSTRUCTION } from "../lib/pdf/envelope";
import { PDF_INSTRUCTIONS } from "../lib/modes/pdfPrompt";
import { setReportPdfLine } from "../lib/pipeline/evaluation";

// The JSON Input Schema example of modes/pdf.md, trimmed.
const PAYLOAD: CvPayload = {
  lang: "en",
  candidate: { name: "Jane Smith", title: "Senior Backend Engineer", email: "jane@example.com", linkedin: { url: "https://linkedin.com/in/janesmith", display: "linkedin.com/in/janesmith" }, location: "San Francisco, CA" },
  summary: "Backend engineer who cut p99 latency to **120 ms** across 14 services.",
  competencies: ["RAG Pipelines", "LLMOps", "Kubernetes & Docker"],
  experience: [
    { company: "Acme <Co>", role: "Staff Engineer", location: "Remote", context: "Series B, ~40 people", dates: "June 2022 - Present", bullets: ["Cut p99 latency from 840 ms to **120 ms**", "Led a 3-engineer platform team"] },
    { company: "Globex", role: "Engineer", dates: "Jan 2019 - May 2022", bullets: ["Built the feature store"] },
  ],
  projects: [{ name: "LLM Eval Toolkit", url: "github.com/jane/eval", badge: "Open Source", tech: "Python", description: "Regression tests for LLM apps." }],
  education: [{ title: "B.S. Computer Science", org: "State University", year: 2017 }],
  certifications: [{ title: "CKA", org: "CNCF", year: "2024" }],
  skills: [{ category: "Languages", items: "Python, Go" }, { items: ["FastAPI", "React"] }],
};

test("renders career-ops' template: header, contact row without the absent fields, every section, no placeholder left", () => {
  const { html, format } = renderCvHtml(PAYLOAD);
  assert.equal(format, "a4");
  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.ok(!html.includes("{{"), "no unresolved placeholder");
  assert.match(html, /<h1>Jane Smith<\/h1>/);
  assert.match(html, /<div class="header-title">Senior Backend Engineer<\/div>/);
  assert.ok(!html.includes('href="tel:'), "no phone → no tel: item");
  assert.match(html, /<a href="mailto:jane@example\.com">jane@example\.com<\/a>/);
  assert.match(html, /<span class="job-company">Acme &lt;Co&gt;<\/span>/, "candidate text is escaped");
  assert.match(html, /<div class="job-context">Series B, ~40 people<\/div>/);
  assert.match(html, /<li>Cut p99 latency from 840 ms to <strong>120 ms<\/strong><\/li>/, "markdown bold becomes <strong> after escaping");
  assert.match(html, /<a href="https:\/\/github\.com\/jane\/eval">LLM Eval Toolkit<\/a><span class="project-badge">Open Source<\/span>/);
  assert.match(html, /<div class="edu-title">B\.S\. Computer Science <span class="edu-org">State University<\/span><\/div>\s*<div class="edu-year">2017<\/div>/, "a numeric year renders");
  assert.match(html, /<span class="cert-title">CKA<\/span>/);
  assert.match(html, /<span class="skill-category">Languages: <\/span>Python, Go/);
  assert.match(html, /<div class="skill-item">FastAPI, React<\/div>/, "a category-less skills line has no prefix");
  assert.match(html, /max-width: 210mm;/);
  assert.match(html, /@page \{ size: A4; margin: var\(--page-margin, 0\.6in\); \}/, "the sheet is the injected @page rule");
});

test("empty optional sections leave no bare header; the Skills sentinel keeps the document intact", () => {
  const { html } = renderCvHtml({ candidate: { name: "A" }, summary: "x", experience: [{ company: "C", role: "R", dates: "2020 - 2021" }] });
  for (const title of ["Projects", "Education", "Certifications", "Awards &amp; Honors", "Interests", "Skills", "Core Competencies"]) assert.ok(!html.includes(`>${title}<`), `${title} dropped`);
  assert.match(html, />Professional Summary</);
  assert.match(html, />Work Experience</);
  assert.ok(html.trimEnd().endsWith("</html>"));
  assert.ok(html.includes('<div class="cv-consent"></div>'));
});

test("letter for US/Canada postings, a4 elsewhere; an explicit format wins", () => {
  assert.equal(pageFormatFor(null, "US"), "letter");
  assert.equal(pageFormatFor(undefined, "DE"), "a4");
  assert.equal(pageFormatFor("Letter", "DE"), "letter");
  assert.equal(renderCvHtml({ ...PAYLOAD, page_format: "letter" }).html.includes("max-width: 8.5in;"), true);
  assert.match(injectPrintPageCss("<html><head></head></html>", "letter"), /size: Letter;/);
});

test("the payload contract is enforced by name", () => {
  const bad = validatePayload({ candidate: { name: "A" }, experience: [{ employer: "X", role: "R" }], educations: [{ title: "T" }] });
  assert.ok(bad.errors.some((e) => e.startsWith("experience[0]: missing required field company")));
  assert.ok(bad.warnings.some((w) => w.startsWith("educations: not a section") && w.includes("did you mean education")));
  assert.throws(() => renderCvHtml({ candidate: { name: "A" }, skills: [{ items: [] }] }), /skills\[0\]: missing required field items/);
  assert.throws(() => renderCvHtml({ summary: "no name" }), /candidate\.name is required/);
  assert.equal(validatePayload(PAYLOAD).errors.length, 0);
});

test("the newest-first guard reads rendered periods and refuses an inverted order", () => {
  assert.deepEqual(parseExperienceStart("June 2022 - Present"), { year: 2022, month: 6 });
  assert.deepEqual(parseExperienceStart("09/2021 - 04/2022"), { year: 2021, month: 9 });
  assert.deepEqual(parseExperienceStart("2005 - 2008"), { year: 2005, month: null });
  assert.deepEqual(parseExperienceStart("Nov - Feb 2023"), { year: 2022, month: 11 });
  assert.equal(parseExperienceStart("Present"), null);
  assert.equal(experienceOrderProblem(renderCvHtml(PAYLOAD).html), null);
  const inverted = renderCvHtml({ ...PAYLOAD, experience: [...PAYLOAD.experience!].reverse() }).html;
  assert.match(experienceOrderProblem(inverted) ?? "", /not in reverse-chronological order: "June 2022 - Present" appears after "Jan 2019 - May 2022"/);
});

test("bold never reinterprets escaped markup; the file stem is career-ops' legacy stem", () => {
  assert.equal(markdownBold("a **b &lt;script&gt;** c"), "a <strong>b &lt;script&gt;</strong> c");
  assert.equal(markdownBold("**tripled *3x* throughput**"), "**tripled *3x* throughput**");
  assert.equal(cvFileStem("José Núñez", "Acme & Co.", "2026-12-06"), "cv-jose-nunez-acme-co-2026-12-06");
});

test("the <<cv-json>> envelope parses as upstream does: backticked markers, a code fence, prose around it", () => {
  const out = `Here is the CV.\n\`<<cv-json format="letter">>\`\n\`\`\`json\n${JSON.stringify(PAYLOAD)}\n\`\`\`\n<</cv-json>>\nNotes:\n- Terraform not claimed`;
  const env = parseCvEnvelope(out);
  assert.ok(env.ok);
  if (env.ok) {
    assert.equal(env.format, "letter");
    assert.equal(env.payload.candidate?.name, "Jane Smith");
    assert.equal(env.before, "Here is the CV.");
    assert.match(env.after, /^Notes:/);
    assert.ok(env.warnings.some((w) => /code fence/.test(w)));
  }
  assert.equal(parseCvEnvelope("no envelope").ok, false);
  assert.equal(parseCvEnvelope("<<cv-json>>\n{}\n").ok, false);
  assert.equal(parseCvEnvelope("<<cv-json>>\n{}\n<</cv-json>>\n<<cv-json>>\n{}\n<</cv-json>>").ok, false);
  assert.equal(parseCvEnvelope("<<cv-json>>\n[1]\n<</cv-json>>").ok, false);
});

test("the pdf mode carries upstream's content rules, the schema and the envelope contract", () => {
  for (const s of ["career-ops' `pdf` mode", "## ATS Rules (clean parsing)", "## Recruiter Review Gates", "## PDF Design", "## Section order", "## Keyword injection strategy", "### JSON Input Schema", "### Field reference", "### Markdown bold", ENVELOPE_INSTRUCTION, "`master-cv.cv`", "`contact.name`"])
    assert.ok(PDF_INSTRUCTIONS.includes(s), `missing ${JSON.stringify(s)}`);
  assert.ok(!PDF_INSTRUCTIONS.includes("### Profile photo"));
});

test("the report's **PDF:** line is replaced, or added after the header fields", () => {
  const report = "# Evaluation: A — R\n\n**Date:** 2026-12-06\n**Score:** 4.2/5\n**Decision:** Apply\n**Legitimacy:** High Confidence\n**Work Auth:** ➖ Not needed\n**PDF:** not generated\n\n**Apply.** Fine.\n\n---\n";
  assert.match(setReportPdfLine(report, "cv-a-b.pdf — downloaded 2026-12-06"), /\*\*PDF:\*\* cv-a-b\.pdf — downloaded 2026-12-06\n\n\*\*Apply\.\*\*/);
  const without = report.replace("**PDF:** not generated\n", "");
  assert.match(setReportPdfLine(without, "x.pdf"), /\*\*Work Auth:\*\* ➖ Not needed\n\*\*PDF:\*\* x\.pdf\n/);
  assert.equal(setReportPdfLine("no header", "x"), "no header");
});

test("cvLang brings language spellings to the template's CJK / RTL codes", async () => {
  const { cvLang } = await import("../lib/pdf/cvHtml");
  assert.equal(cvLang(undefined), "en");
  assert.equal(cvLang("zh"), "zh-CN");
  assert.equal(cvLang("zh-Hans"), "zh-CN");
  assert.equal(cvLang("zh-cn"), "zh-CN");
  assert.equal(cvLang("zh-Hant"), "zh-TW");
  assert.equal(cvLang("ja-JP"), "ja");
  assert.equal(cvLang("ko-KR"), "ko");
  assert.equal(cvLang("ar-AE"), "ar");
  assert.equal(cvLang("de"), "de");
});
