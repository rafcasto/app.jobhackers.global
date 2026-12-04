import { test } from "node:test";
import assert from "node:assert/strict";
import { dateNear, extractListing } from "../lib/posting/listing";

// Two rows and the pagination from careers.asbgroup.co.nz/search (SnapHire), as served on 2026-12-04.
const ASB = `<!DOCTYPE html><html><head><title>Search</title></head><body>
<header><a href="/home">Home</a><a href="/our-teams">Our teams</a><a href="/search?isSignedIn=candidate&amp;tracker=1">Sign in</a></header>
<div class="job-list">
<div class="job"> <div class="title"> <span class="clicker-wrapper"> <a href="/jobdetails/ajid/KjUcx/Chapter-Lead-SRE-AWS-Infrastructure-Services-Platform,TA0125731.html" class="clicker-link"><span>Chapter Lead (SRE/AWS) - Infrastructure Services Platform</span></a> </span></div>
 <div class="dates"> <span>Posted on 04 Dec 2026</span> | <span>Closing on 18 Dec 2026 23:59</span> </div>
 <ul class="details"> <li><img alt="" src="/skins/2024/images/i-location.svg"> <span>Auckland</span></li> <li><img alt="" src="/skins/2024/images/i-date.svg"> <span>Full Time</span></li> <li><span>Management / Executive</span></li> </ul>
 <div class="description"> Kia ora! At ASB, we believe progress is more than just financial ... </div> </div>
<div class="job"> <div class="title"> <span class="clicker-wrapper"> <a href="/jobdetails/ajid/2dm9x/Data-Risk-Manager,VP166364.html" class="clicker-link"><span>Data Risk Manager</span></a> </span></div>
 <div class="dates"> <span>Posted on 04 Dec 2026</span> | <span>Closing on 10 Dec 2026 23:59</span> </div>
 <ul class="details"> <li><span>North Wharf</span></li> <li><span>Full Time</span></li> <li><span>Business Analyst, Data</span></li> </ul>
 <div class="description"> Nau mai ki ASB ... </div> </div>
</div>
<ul class="pagination"><li><a href="search/page/1">1</a></li><li><a href="search/page/2">2</a></li><li><a href="search/page/1">&gt;</a></li><li><a href="search/page/6">&gt;&gt;</a></li></ul>
<footer><a href="/privacy">Privacy</a><a href="/help">Help</a></footer>
</body></html>`;

test("a SnapHire search page reads as a listing: the posting links, their dates and places, and the next page", () => {
  const l = extractListing(ASB, "https://careers.asbgroup.co.nz/search");
  assert.deepEqual(l.jobs.map((j) => j.title), ["Chapter Lead (SRE/AWS) - Infrastructure Services Platform", "Data Risk Manager"]);
  assert.equal(l.jobs[0].url, "https://careers.asbgroup.co.nz/jobdetails/ajid/KjUcx/Chapter-Lead-SRE-AWS-Infrastructure-Services-Platform,TA0125731.html");
  assert.equal(l.jobs[0].postedAt, "2026-12-04");
  assert.equal(l.jobs[0].location, "Auckland");
  assert.equal(l.jobs[1].location, "North Wharf");
  assert.equal(l.next, "https://careers.asbgroup.co.nz/search/page/1");
  assert.ok(l.anchorsSeen >= 8);
});

test("chrome links, nav stopwords, the page itself and pagination are never postings", () => {
  const l = extractListing(ASB, "https://careers.asbgroup.co.nz/search");
  assert.ok(l.jobs.every((j) => !/\/home|\/our-teams|\/privacy|\/help|\/search/.test(new URL(j.url).pathname)));
});

test("a page whose list is drawn by script yields nothing — honestly", () => {
  const l = extractListing(`<html><body><div id="root"></div><script src="/app.js"></script><a href="/about">About us</a></body></html>`, "https://careers.example.com/jobs");
  assert.equal(l.jobs.length, 0);
  assert.equal(l.next, null);
});

test("posting links are recognised by their path or a job id, deduped, with rel=next honoured", () => {
  const html = `<main>
    <a href="/careers/engineering/senior-engineer-12345">Senior Engineer</a>
    <a href="/careers/engineering/senior-engineer-12345">Senior Engineer</a>
    <a href="https://jobs.example.com/posting/a1b2c3d4-0000-1111-2222-333344445555">Staff Designer</a>
    <a href="/positions/head-of-data">Head of Data</a>
    <a href="/blog/why-we-hire">Why we hire</a>
    <a rel="next" href="/careers?page=2">Page 2</a>
  </main>`;
  const l = extractListing(html, "https://www.example.com/careers");
  assert.deepEqual(l.jobs.map((j) => j.title), ["Senior Engineer", "Staff Designer", "Head of Data"]);
  assert.equal(l.next, "https://www.example.com/careers?page=2");
});

test("dates near a posting", () => {
  assert.equal(dateNear("Posted on 04 Dec 2026 | Closing on 18 Dec 2026"), "2026-12-04");
  assert.equal(dateNear("Date posted: December 3, 2026"), "2026-12-03");
  assert.equal(dateNear("Published 2026-11-30"), "2026-11-30");
  assert.equal(dateNear("Closing on 18 Dec 2026"), null);
});

import { listingLinkFrom } from "../lib/posting/listing";
// careers.asbgroup.co.nz/home as served on 2026-12-04 — a careers home that lists nothing itself and points at /search.
const ASB_HOME = `<html><head><title>ASB Careers</title></head><body>
<header><a href="https://careers.asbgroup.co.nz/home">Home</a><a href="/life-at-asb">Life at ASB</a><a href="/our-teams">Our Teams</a><a href="https://careers.asbgroup.co.nz/search">Search jobs</a><a href="/home?isSignedIn=candidate&amp;tracker=1">Sign in</a></header>
<main><h1>Kia ora</h1><a href="#">Show all jobs</a><a href="/search?search=cvid-1GBd7">Jobs in Business or Personal Banking</a><a href="/candidatelogin">Sign up for job alerts</a></main></body></html>`;

test("a careers home that lists nothing points at its job search by label, same host, never itself or a sign-in", () => {
  assert.deepEqual(listingLinkFrom(ASB_HOME, "https://careers.asbgroup.co.nz/home"), { url: "https://careers.asbgroup.co.nz/search", label: "Search jobs" });
  assert.deepEqual(listingLinkFrom(`<a href="/careers/jobs">Open roles</a>`, "https://acme.com/careers"), { url: "https://acme.com/careers/jobs", label: "Open roles" });
  assert.deepEqual(listingLinkFrom(`<a href="/vacancies/">Where we're hiring</a>`, "https://acme.com/"), { url: "https://acme.com/vacancies/", label: "Where we're hiring" }); // by path when no label says it
  assert.equal(listingLinkFrom(`<a href="https://jobs.other.com/search">Search jobs</a>`, "https://acme.com/careers"), null); // another host
  assert.equal(listingLinkFrom(`<a href="/careers">Search jobs</a>`, "https://acme.com/careers/"), null); // itself
  assert.equal(listingLinkFrom(`<a href="/about">About</a>`, "https://acme.com/"), null);
});
