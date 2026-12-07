import { test } from "node:test";
import assert from "node:assert/strict";
import { detectBoard, detectPosting, parseAtsPosting, parseBoardJobs, titlePasses } from "../lib/posting/ats";
import { htmlToText, jobPostingFromLd, pageBodyText } from "../lib/posting/html";
import { classifyLiveness } from "../lib/posting/liveness";
import { isPrivateAddress } from "../lib/server/safeFetch";

test("the five ATS boards are detected from their careers URLs; anything else is not", () => {
  assert.equal(detectBoard("https://boards.greenhouse.io/anthropic")?.listUrl, "https://boards-api.greenhouse.io/v1/boards/anthropic/jobs");
  assert.equal(detectBoard("jobs.ashbyhq.com/openai")?.ats, "ashby");
  assert.equal(detectBoard("https://jobs.eu.lever.co/acme")?.listUrl, "https://api.eu.lever.co/v0/postings/acme?mode=json");
  assert.equal(detectBoard("https://apply.workable.com/acme/")?.ats, "workable");
  assert.equal(detectBoard("https://careers.smartrecruiters.com/BoschGroup")?.listUrl, "https://api.smartrecruiters.com/v1/companies/BoschGroup/postings?limit=100&offset=0");
  assert.equal(detectBoard("https://www.xero.com/careers"), null);
  assert.equal(detectBoard("https://boards.greenhouse.io/acme%2F..%2Fx"), null); // an encoded traversal is not a slug
});

test("a posting URL maps to its ATS detail endpoint", () => {
  assert.equal(detectPosting("https://job-boards.greenhouse.io/anthropic/jobs/4012345")?.apiUrl, "https://boards-api.greenhouse.io/v1/boards/anthropic/jobs/4012345");
  assert.equal(detectPosting("https://boards.greenhouse.io/acme?gh_jid=777")?.id, "777");
  assert.equal(detectPosting("https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556666/apply")?.ats, "lever");
  assert.equal(detectPosting("https://apply.workable.com/acme/j/ab12cd34ef/")?.apiUrl, "https://apply.workable.com/api/v2/accounts/acme/jobs/AB12CD34EF");
  assert.equal(detectPosting("https://jobs.smartrecruiters.com/Bosch/744000012345678-senior-engineer")?.id, "744000012345678");
  assert.equal(detectPosting("https://example.com/jobs/1"), null);
});

test("board payloads parse to jobs, dropping malformed rows", () => {
  const gh = detectBoard("https://boards.greenhouse.io/acme")!;
  const jobs = parseBoardJobs(gh, { jobs: [{ id: 1, title: "Head of AI", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", location: { name: "Auckland" }, updated_at: "2026-11-30T10:00:00Z" }, { id: 2 }, null] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].location, "Auckland");
  assert.equal(jobs[0].postedAt, "2026-11-30");
  const ashby = detectBoard("https://jobs.ashbyhq.com/acme")!;
  assert.equal(parseBoardJobs(ashby, { jobs: [{ id: "x", title: "Unlisted", isListed: false }, { id: "y", title: "Listed", isRemote: true, location: "Berlin" }] }).map((j) => j.title).join(), "Listed");
});

test("Greenhouse ships its body entity-encoded; it decodes to text", () => {
  const ref = detectPosting("https://boards.greenhouse.io/acme/jobs/1")!;
  const p = parseAtsPosting(ref, { title: "Head of AI", company_name: "Acme", content: "&lt;p&gt;Lead the &lt;b&gt;team&lt;/b&gt;.&lt;/p&gt;" }, htmlToText)!;
  assert.equal(p.text, "Lead the team .");
  assert.equal(p.company, "Acme");
});

test("title filter is portals.yml's: exclusions drop, inclusions keep, empty keeps all", () => {
  assert.equal(titlePasses("Head of Applied AI", ["head of"], ["intern"]), true);
  assert.equal(titlePasses("AI Intern", ["ai"], ["intern"]), false);
  assert.equal(titlePasses("Anything", [], []), true);
  assert.equal(titlePasses("Développeur Senior", ["developpeur"], []), true);
});

test("HTML → text keeps structure; JSON-LD JobPosting is read with its calendar day intact", () => {
  const html = `<html><head><title>Head of AI | Acme</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Head of AI","hiringOrganization":{"name":"Acme"},"description":"<p>Lead the <b>team</b>.</p>","datePosted":"2026-11-30","validThrough":"2027-01-15T00:00:00"}</script></head><body><nav>Home</nav><main><h1>Head of AI</h1><p>Lead &amp; ship.</p><ul><li>One</li><li>Two</li></ul></main><footer>c</footer></body></html>`;
  const ld = jobPostingFromLd(html)!;
  assert.equal(ld.company, "Acme");
  assert.equal(ld.validThrough, "2027-01-15");
  const body = pageBodyText(html);
  assert.equal(body.title, "Head of AI | Acme");
  assert.equal(body.text, "Head of AI\nLead & ship.\n\n- One\n\n- Two");
});

test("liveness: closure phrases beat an apply button; walls and thin pages are uncertain, never closed", () => {
  const live = "x".repeat(500) + " Apply now";
  assert.equal(classifyLiveness({ status: 200, text: live }).result, "active");
  assert.equal(classifyLiveness({ status: 200, text: "This position has been filled. " + live }).result, "closed");
  assert.equal(classifyLiveness({ status: 200, text: "once the application form has been filled out " + live }).result, "active");
  assert.equal(classifyLiveness({ status: 200, text: "This role is closed-loop control " + live }).result, "active");
  assert.equal(classifyLiveness({ status: 404, text: "" }).result, "closed");
  assert.equal(classifyLiveness({ status: 403, text: "Just a moment..." }).code, "bot_challenge");
  assert.equal(classifyLiveness({ status: 200, text: "short" }).code, "insufficient_content");
  assert.equal(classifyLiveness({ status: 200, text: live, validThrough: "2020-01-01" }).code, "valid_through_past");
  assert.equal(classifyLiveness({ status: 200, text: "x".repeat(500) }).code, "no_apply_control");
});

test("the fetch guard refuses every private range", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.16.0.1", "192.168.1.1", "0.0.0.0", "::1", "::ffff:10.0.0.1", "fd00::1", "fe80::1"]) assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip);
});

import { boardCandidates, boardFromPage, slugGuesses, workdayPostedOn, workdayBody } from "../lib/posting/ats";

test("Workday: a careers URL (with or without a locale) maps to the CXS search API, and postings to the detail API", () => {
  const b = detectBoard("https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite")!;
  assert.equal(b.ats, "workday");
  assert.equal(b.listUrl, "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs");
  assert.equal(b.jobBase, "https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite");
  assert.equal(detectBoard("https://adobe.wd5.myworkdayjobs.com/external_experienced")?.jobBase, "https://adobe.wd5.myworkdayjobs.com/external_experienced");
  assert.equal(detectBoard("https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced/jobs")?.slug, "adobe/external_experienced");
  assert.deepEqual(JSON.parse(workdayBody(40)), { appliedFacets: {}, limit: 20, offset: 40, searchText: "" });
  const ref = detectPosting("https://adobe.wd5.myworkdayjobs.com/en-US/external_experienced/job/San-Jose/Sr-Software-Development-Engineer_R173872")!;
  assert.equal(ref.apiUrl, "https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced/job/San-Jose/Sr-Software-Development-Engineer_R173872");
  assert.equal(ref.id, "Sr-Software-Development-Engineer_R173872");
});

test("Workday payloads: jobs keep the requisition and the site-relative path; 'Posted N Days Ago' becomes a date", () => {
  const b = detectBoard("https://adobe.wd5.myworkdayjobs.com/external_experienced")!;
  const jobs = parseBoardJobs(b, { total: 277, jobPostings: [{ title: "Sr. SDE", externalPath: "/job/San-Jose/Sr-SDE_R173872", locationsText: "San Jose", postedOn: "Posted Today" }, { title: "No path" }] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].id, "R173872");
  assert.equal(jobs[0].url, "https://adobe.wd5.myworkdayjobs.com/external_experienced/job/San-Jose/Sr-SDE_R173872");
  const today = new Date("2026-12-04T12:00:00Z");
  assert.equal(workdayPostedOn("Posted Today", today), "2026-12-04");
  assert.equal(workdayPostedOn("Posted 3 Days Ago", today), "2026-12-01");
  assert.equal(workdayPostedOn("Posted 30+ Days Ago", today), null);
  const ref = detectPosting(jobs[0].url)!;
  const p = parseAtsPosting(ref, { jobPostingInfo: { title: "Sr. SDE", jobDescription: "<p>Build <b>things</b>.</p>", location: "San Jose", postedOn: "Posted Yesterday" }, hiringOrganization: { name: "Adobe" } }, htmlToText)!;
  assert.equal(p.company, "Adobe");
  assert.equal(p.text, "Build things .");
});

test("a company's own careers page resolves to the board it embeds", () => {
  assert.equal(boardFromPage('<iframe src="https://boards.greenhouse.io/embed/job_board?for=figma&amp;b=https://www.figma.com/careers"></iframe>')?.slug, "figma");
  assert.equal(boardFromPage('<script src="https://jobs.ashbyhq.com/acme/embed?version=2"></script>')?.slug, "acme");
  assert.equal(boardFromPage('<a href="https://acme.wd3.myworkdayjobs.com/en-GB/External">Open roles</a>')?.listUrl, "https://acme.wd3.myworkdayjobs.com/wday/cxs/acme/External/jobs");
  assert.equal(boardFromPage('<link href="https://boards.greenhouse.io/static/css/x.css">'), null);
  assert.equal(boardFromPage("<p>We hire through our own portal.</p>"), null);
});

test("a company name becomes slug guesses and vendor candidates", () => {
  assert.deepEqual(slugGuesses("Trade Me Ltd"), ["trademe", "trade-me", "TradeMe", "trade"]);
  assert.deepEqual(slugGuesses("Datadog — datadoghq.com/careers"), ["datadog", "Datadog"]);
  const c = boardCandidates("Datadog");
  assert.equal(c.length, 10);
  assert.ok(c.some((b) => b.ats === "greenhouse" && b.slug === "datadog"));
  assert.ok(c.every((b) => b.ats !== "workday"));
});

import { metaRefreshTarget } from "../lib/posting/html";
test("a <meta refresh> splash page gives up its real address — same host only", () => {
  assert.equal(metaRefreshTarget(`<html><head><meta http-equiv="refresh" content="0 URL=/" /></head><body></body></html>`, "https://careers.asbgroup.co.nz/asb/home"), "https://careers.asbgroup.co.nz/");
  assert.equal(metaRefreshTarget(`<meta http-equiv="Refresh" content="5; url=https://careers.acme.com/search?x=1#top">`, "https://careers.acme.com/"), "https://careers.acme.com/search?x=1");
  assert.equal(metaRefreshTarget(`<meta http-equiv="refresh" content="0;url=https://elsewhere.example/">`, "https://careers.acme.com/"), null);
  assert.equal(metaRefreshTarget(`<meta http-equiv="refresh" content="0; url=/home">`, "https://careers.acme.com/home"), null); // itself
  assert.equal(metaRefreshTarget(`<meta name="viewport" content="width=device-width">`, "https://careers.acme.com/"), null);
});

import { boardFromListUrl } from "../lib/posting/ats";
test("boardFromListUrl rebuilds a board from its API address — and nothing else", () => {
  for (const careers of ["https://boards.greenhouse.io/anthropic", "jobs.ashbyhq.com/openai", "https://jobs.lever.co/netflix", "https://jobs.eu.lever.co/acme", "https://apply.workable.com/acme", "https://careers.smartrecruiters.com/Acme", "https://acme.wd5.myworkdayjobs.com/en-US/External"]) {
    const b = detectBoard(careers)!;
    const back = boardFromListUrl(b.listUrl);
    assert.equal(back?.ats, b.ats, careers); assert.equal(back?.listUrl, b.listUrl, careers);
  }
  assert.equal(boardFromListUrl("https://evil.example/v1/boards/x/jobs"), null);
  assert.equal(boardFromListUrl("http://boards-api.greenhouse.io/v1/boards/x/jobs"), null);
  assert.equal(boardFromListUrl("https://api.ashbyhq.com/other/thing"), null);
  assert.equal(boardFromListUrl("https://169.254.169.254/latest/meta-data"), null);
});
