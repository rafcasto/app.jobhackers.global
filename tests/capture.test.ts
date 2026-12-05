import { test } from "node:test";
import assert from "node:assert/strict";
import { captureFromHtml, normalizeUrl } from "../lib/posting/capture";
import { postingFromPage } from "../lib/posting/posting";
import { versionAtLeast, CONTRACT_VERSION } from "../lib/extension/contract";
import { looksLikePostingUrl } from "../lib/posting/listing";

const NOW = new Date("2026-12-04T09:00:00Z");
const TODAY = "2026-12-04";
const para = (n: number) => Array.from({ length: n }, (_, i) => `<p>Paragraph ${i + 1}: you will lead a team of engineers building the platform that the business runs on, working with product and design across the company.</p>`).join("\n");

// A Workday posting as the browser renders it — the server gets a maintenance page from this host, the browser doesn't.
const WORKDAY = `<!DOCTYPE html><html><head><title>Senior Platform Engineer - Acme Careers</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Senior Platform Engineer","datePosted":"2026-12-01T00:00:00+13:00","validThrough":"2027-01-15","hiringOrganization":{"@type":"Organization","name":"Acme"},"jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Wellington","addressCountry":"NZ"}},"description":"${"<p>You will own the platform.</p>".repeat(20)}"}</script>
</head><body><nav><a href="/">Home</a></nav><main><h1>Senior Platform Engineer</h1>${para(6)}<button>Apply Now</button></main><footer><a href="/privacy">Privacy</a></footer></body></html>`;

// A careers list drawn by React — nothing in the server's HTML, everything in the browser's DOM.
const REACT_LIST = `<!DOCTYPE html><html><head><title>Open roles | Acme</title></head><body><div id="root">
<header><a href="/">Acme</a><a href="/about">About</a></header>
<ul class="jobs">
<li class="job-card"><a href="/careers/jobs/550123">Staff Engineer, Platform</a><span>Auckland · Posted on 02 Dec 2026</span></li>
<li class="job-card"><a href="/careers/jobs/550124">Head of People</a><span>Remote · Posted on 03 Dec 2026</span></li>
<li class="job-card"><a href="/careers/jobs/550125">Senior Software Engineer</a><span>Wellington</span></li>
</ul>
<a href="/careers?page=2" rel="next">Next</a>
<footer><a href="/privacy">Privacy</a></footer></div></body></html>`;

const HOMEPAGE = `<!DOCTYPE html><html><head><title>Acme — we make things</title></head><body><nav><a href="/">Home</a><a href="/careers">Careers</a></nav><main><h1>We make things.</h1><p>Since 2001.</p></main></body></html>`;

test("a rendered posting with schema.org data is one posting, high confidence, with its facts and a verdict", () => {
  const r = captureFromHtml({ url: "https://acme.wd3.myworkdayjobs.com/en-US/External/job/Wellington/Senior-Platform-Engineer_R12345", html: WORKDAY, today: TODAY, now: NOW });
  assert.equal(r.kind, "posting"); if (r.kind !== "posting") return;
  assert.equal(r.confidence, "high");
  assert.equal(r.posting.method, "ld+json");
  assert.equal(r.posting.title, "Senior Platform Engineer");
  assert.equal(r.posting.company, "Acme");
  assert.equal(r.posting.location, "Wellington, NZ");
  assert.equal(r.posting.postedAt, "2026-12-01");
  assert.equal(r.posting.closesAt, "2027-01-15");
  assert.equal(r.posting.liveness.result, "active");
  assert.equal(r.v, CONTRACT_VERSION);
  assert.equal(r.capturedAt, NOW.toISOString());
  assert.equal(r.url, "https://acme.wd3.myworkdayjobs.com/en-US/External/job/Wellington/Senior-Platform-Engineer_R12345");
});

test("an ATS posting URL is a posting even when the page carries no structured data", () => {
  const html = `<html><head><title>Head of AI | Acme</title></head><body><main><h1>Head of AI</h1>${para(5)}<a href="#app">Apply for this job</a></main></body></html>`;
  const r = captureFromHtml({ url: "https://job-boards.greenhouse.io/acme/jobs/4012345", html, today: TODAY, now: NOW });
  assert.equal(r.kind, "posting"); if (r.kind !== "posting") return;
  assert.equal(r.confidence, "high");
  assert.equal(r.posting.method, "html");
  assert.equal(r.posting.title, "Head of AI");
  assert.match(r.posting.note ?? "", /Greenhouse/);
});

test("a script-drawn careers list, rendered by the browser, is a listing with the member's title filter applied", () => {
  const r = captureFromHtml({ url: "https://www.acme.com/careers", html: REACT_LIST, include: ["engineer"], exclude: ["staff"], today: TODAY, now: NOW });
  assert.equal(r.kind, "listing"); if (r.kind !== "listing") return;
  assert.equal(r.board, null);
  assert.equal(r.total, 3);
  assert.deepEqual(r.jobs.map((j) => [j.title, j.matches]), [["Staff Engineer, Platform", false], ["Head of People", false], ["Senior Software Engineer", true]]);
  assert.equal(r.matched, 1);
  assert.equal(r.jobs[0].url, "https://www.acme.com/careers/jobs/550123");
  assert.equal(r.jobs[0].postedAt, "2026-12-02");
  assert.equal(r.jobs[0].location, "Auckland");
  assert.equal(r.next, "https://www.acme.com/careers?page=2");
  assert.equal(r.title, "Open roles");
});

test("a known ATS board page is a listing that names the board Discover can scan", () => {
  const r = captureFromHtml({ url: "https://jobs.lever.co/acme", html: `<html><head><title>Acme</title></head><body><div class="postings"><a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556666">Data Engineer</a><a href="https://jobs.lever.co/acme/1a2b3c4d-1111-2222-3333-444455556667">Designer</a></div></body></html>`, now: NOW });
  assert.equal(r.kind, "listing"); if (r.kind !== "listing") return;
  assert.deepEqual(r.board, { ats: "lever", label: "Lever", slug: "acme", listUrl: "https://api.lever.co/v0/postings/acme?mode=json" });
  assert.equal(r.total, 2);
});

test("a careers page that embeds a Greenhouse board is a listing with that board, even before any link parses", () => {
  const r = captureFromHtml({ url: "https://www.acme.com/careers", html: `<html><head><title>Careers</title><script src="https://boards.greenhouse.io/embed/job_board/js?for=acme"></script></head><body><div id="grnhse_app"></div></body></html>`, now: NOW });
  assert.equal(r.kind, "listing"); if (r.kind !== "listing") return;
  assert.equal(r.board?.ats, "greenhouse");
  assert.equal(r.board?.slug, "acme");
  assert.equal(r.total, 0);
});

test("a company homepage is nothing to keep", () => {
  const r = captureFromHtml({ url: "https://www.acme.com/", html: HOMEPAGE, now: NOW });
  assert.equal(r.kind, "none"); if (r.kind !== "none") return;
  assert.equal(r.title, "Acme");
  assert.match(r.reason, /too little text/);
});

test("a plain page with a posting-shaped URL is a medium-confidence posting; without the shape, low", () => {
  const html = `<html><head><title>Product Manager — Careers at Acme</title></head><body><main><h1>Product Manager</h1>${para(5)}<a href="/apply">Apply now</a></main></body></html>`;
  const medium = captureFromHtml({ url: "https://www.acme.com/careers/positions/product-manager-88121", html, now: NOW });
  assert.equal(medium.kind, "posting"); if (medium.kind !== "posting") return;
  assert.equal(medium.confidence, "medium");
  assert.equal(medium.posting.title, "Product Manager");
  assert.equal(medium.posting.liveness.result, "active");
  const low = captureFromHtml({ url: "https://www.acme.com/team", html, now: NOW });
  assert.equal(low.kind, "posting"); if (low.kind !== "posting") return;
  assert.equal(low.confidence, "low");
});

test("a page that says it is a search is a listing, not a posting", () => {
  const html = `<html><head><title>Search</title></head><body><main><p>124 jobs found.</p>${para(4)}</main></body></html>`;
  const r = captureFromHtml({ url: "https://careers.acme.com/search?q=engineer", html, now: NOW });
  assert.equal(r.kind, "listing");
});

test("the posting reader shared with /api/posting keeps its tiers: JobPosting data over page text, and the page's status drives the verdict", () => {
  const gone = postingFromPage({ url: "https://x.example/jobs/1", html: "<html><body>Gone</body></html>", status: 404 });
  assert.equal(gone.liveness.result, "closed");
  assert.equal(gone.liveness.code, "http_404");
  const ld = postingFromPage({ url: "https://x.example/jobs/2", html: WORKDAY, today: TODAY });
  assert.equal(ld.method, "ld+json");
  assert.equal(ld.title, "Senior Platform Engineer");
  const truncated = postingFromPage({ url: "https://x.example/jobs/3", html: `<html><head><title>Role | Site</title></head><body><main>${para(3)}</main></body></html>`, truncated: true });
  assert.equal(truncated.title, "Role");
  assert.match(truncated.note ?? "", /larger than we read/);
});

test("URLs normalise to https, lose their fragment, and refuse non-web schemes", () => {
  assert.equal(normalizeUrl("acme.com/careers#top"), "https://acme.com/careers");
  assert.equal(normalizeUrl("http://acme.com/jobs/1?x=1"), "http://acme.com/jobs/1?x=1");
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("localhost"), null);
  assert.equal(normalizeUrl(""), null);
});

test("a URL's shape says whether it is a posting before the page is read", () => {
  assert.ok(looksLikePostingUrl("https://acme.com/careers/jobs/550123"));
  assert.ok(looksLikePostingUrl("https://acme.com/vacancy/senior-engineer"));
  assert.ok(looksLikePostingUrl("https://acme.com/p?jobid=77"));
  assert.ok(!looksLikePostingUrl("https://acme.com/about"));
  assert.ok(!looksLikePostingUrl("not a url"));
});

test("extension versions compare by numeric segment", () => {
  assert.ok(versionAtLeast("0.1.0", "0.1.0"));
  assert.ok(versionAtLeast("1.2.10", "1.2.9"));
  assert.ok(versionAtLeast("v2", "1.9.9"));
  assert.ok(!versionAtLeast("0.0.9", "0.1.0"));
  assert.ok(!versionAtLeast("garbage", "0.1.0"));
});

// A SnapHire posting page (careers.asbgroup.co.nz/jobdetails/…) as served on 2026-12-04: its own Print / Email / Back
// controls point at posting-shaped URLs. They are controls, not a listing.
const ASB_JOB = `<!DOCTYPE html><html><head><title>Data Risk Manager - ASB Careers</title></head><body>
<header><a href="/home">Home</a></header>
<div class="job-tools"><a href="/jobdetailsprint/ajid/2dm9x/Data-Risk-Manager,VP166364?unlisted=vtoC4k5&amp;tracker=1">Print</a> <a href="/email-to-friend?ajid=2dm9x&amp;tracker=1">Email this job to a friend</a> <a href="/search">Back to search result</a></div>
<main><h1>Data Risk Manager</h1>${para(6)}<p>Posted on 04 Dec 2026 | Closing on 10 Dec 2026</p><a class="btn" href="/apply/ajid/2dm9x">Apply now</a></main>
<div class="similar"><h3>Similar roles</h3><a href="/jobdetails/ajid/aaa1x/Risk-Analyst,VP1.html">Risk Analyst</a> <a href="/jobdetails/ajid/bbb2x/Data-Governance-Lead,VP2.html">Data Governance Lead</a> <a href="/jobdetails/ajid/ccc3x/Compliance-Manager,VP3.html">Compliance Manager</a></div>
<footer><a href="/privacy">Privacy</a></footer></body></html>`;

test("a posting page with print/email/share controls and a 'similar roles' box is one posting, not a listing", () => {
  const r = captureFromHtml({ url: "https://careers.asbgroup.co.nz/jobdetails/ajid/2dm9x/Data-Risk-Manager,VP166364.html", html: ASB_JOB, today: TODAY, now: NOW });
  assert.equal(r.kind, "posting"); if (r.kind !== "posting") return;
  assert.equal(r.confidence, "medium");
  assert.equal(r.posting.title, "Data Risk Manager");
  assert.equal(r.posting.liveness.result, "active");
  // The controls never count as postings; the similar roles still do, elsewhere.
  const l = extractListingFor(ASB_JOB, "https://careers.asbgroup.co.nz/jobdetails/ajid/2dm9x/x.html");
  assert.deepEqual(l.map((j) => j.title), ["Risk Analyst", "Data Governance Lead", "Compliance Manager"]);
});

test("a posting-shaped address needs an identifier or a path after the posting word; a bare /jobs is a listing's", () => {
  assert.ok(looksLikePostingUrl("https://careers.asbgroup.co.nz/jobdetails/ajid/2dm9x/Data-Risk-Manager,VP166364.html"));
  assert.ok(looksLikePostingUrl("https://acme.com/jobs/550123"));
  assert.ok(looksLikePostingUrl("https://acme.com/vacancy/senior-engineer"));
  assert.ok(looksLikePostingUrl("https://acme.com/p?jobid=77"));
  assert.ok(!looksLikePostingUrl("https://acme.com/jobs"));
  assert.ok(!looksLikePostingUrl("https://acme.com/jobs/"));
  assert.ok(!looksLikePostingUrl("https://acme.com/careers"));
  assert.ok(!looksLikePostingUrl("https://careers.asbgroup.co.nz/search"));
});

test("a careers index at a bare /jobs with many links is still a listing", () => {
  const r = captureFromHtml({ url: "https://www.acme.com/jobs", html: REACT_LIST, today: TODAY, now: NOW });
  assert.equal(r.kind, "listing");
});
import { extractListing as _extract } from "../lib/posting/listing";
const extractListingFor = (html: string, url: string) => _extract(html, url).jobs;

test("a careers home with nothing to keep says where the job list is", () => {
  const home = `<html><head><title>Acme Careers</title></head><body><nav><a href="/">Home</a></nav><main><h1>Join us.</h1><a href="/search">Search jobs</a></main></body></html>`;
  const r = captureFromHtml({ url: "https://careers.acme.com/home", html: home, now: NOW });
  assert.equal(r.kind, "none"); if (r.kind !== "none") return;
  assert.equal(r.listingUrl, "https://careers.acme.com/search");
  assert.equal(r.listingLabel, "Search jobs");
});

import { trimPageHtml } from "../lib/posting/html";
import { CAPTURE_HTML_MAX_BYTES } from "../lib/extension/contract";
test("a page too large to send is cut to what the classifier reads — JSON-LD, script sources, links and text stay; script state, styles and data URIs go", () => {
  const state = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: "x".repeat(1_500_000) })}</script>`;
  const big = `<!DOCTYPE html><html><head><title>Careers | Acme</title><!-- a comment -->
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme","url":"https://www.acme.com"}</script>
<script src="https://boards.greenhouse.io/embed/job_board/js?for=acme"></script>
<style>${".a{color:red}".repeat(40_000)}</style>${state}</head>
<body><img src="data:image/png;base64,${"A".repeat(300_000)}"><main style="display:flex;${"padding:0;".repeat(50)}"><svg viewBox="0 0 1 1"><path d="${"M0 0".repeat(50_000)}"/></svg>
<ul class="jobs"><li><a href="/careers/jobs/1" style="color:red">Staff Engineer</a></li><li><a href="/careers/jobs/2">Head of People</a></li></ul>${para(5)}</main></body></html>`;
  assert.ok(big.length > CAPTURE_HTML_MAX_BYTES, "the fixture is over the limit");
  const small = trimPageHtml(big, CAPTURE_HTML_MAX_BYTES);
  assert.ok(small.length < CAPTURE_HTML_MAX_BYTES * 0.5, `trimmed to ${small.length}`);
  assert.match(small, /application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"Organization","name":"Acme","url":"https:\/\/www\.acme\.com"\}<\/script>/, "JSON-LD stays whole");
  assert.match(small, /<script src="https:\/\/boards\.greenhouse\.io\/embed\/job_board\/js\?for=acme"><\/script>/, "script sources stay for board detection");
  assert.match(small, /<script id="__NEXT_DATA__" type="application\/json"><\/script>/, "inline script state goes, the tag stays");
  assert.doesNotMatch(small, /<style>|<svg|base64,A|padding:0|<!--/);
  assert.match(small, /<main>\s*<ul class="jobs"><li><a href="\/careers\/jobs\/1">Staff Engineer<\/a>/);
  const r = captureFromHtml({ url: "https://www.acme.com/careers", html: small, now: NOW });
  assert.equal(r.kind, "listing"); if (r.kind !== "listing") return;
  assert.equal(r.board?.slug, "acme");
  assert.deepEqual(r.jobs.map((j) => j.title), ["Staff Engineer", "Head of People"]);
  // Under the limit nothing is touched; far over it even after cleaning, the page is cut at a tag, well under the limit.
  assert.equal(trimPageHtml(HOMEPAGE, CAPTURE_HTML_MAX_BYTES), HOMEPAGE);
  const text = `<html><body><main>${"<p>words and more words</p>".repeat(120_000)}</main></body></html>`;
  const cut = trimPageHtml(text, CAPTURE_HTML_MAX_BYTES);
  assert.ok(cut.length <= CAPTURE_HTML_MAX_BYTES * 0.85 && cut.length > CAPTURE_HTML_MAX_BYTES * 0.8);
  assert.ok(cut.endsWith("</p>"), "cut at a tag boundary");
});
