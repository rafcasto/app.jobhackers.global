import { test } from "node:test";
import assert from "node:assert/strict";
import { groupFor, parseRobots, robotsAllows } from "../lib/posting/robots";

test("ASB's SnapHire robots.txt: Googlebot may read, everyone else is disallowed everywhere", () => {
  const g = parseRobots(`# Snaphire robots.txt\nUser-agent: Googlebot\nDisallow: \nDisallow: /sitefiles\n\nUser-agent: *\nDisallow: /\nCrawl-delay: 60\n`);
  assert.equal(g.length, 2);
  assert.deepEqual(robotsAllows(g, "JobHackers", "/search"), { allowed: false, rule: "Disallow: /" });
  assert.deepEqual(robotsAllows(g, "Googlebot", "/search"), { allowed: true, rule: null });
});

test("SEEK's wildcard rules: job pages and query strings are off, the front page is not", () => {
  const g = parseRobots(`User-agent: *\nDisallow: */job/\nDisallow: *?\nDisallow: /graphql\n`);
  assert.equal(robotsAllows(g, "JobHackers", "/nz/job/123").allowed, false);
  assert.equal(robotsAllows(g, "JobHackers", "/search?keywords=ai").allowed, false);
  assert.equal(robotsAllows(g, "JobHackers", "/").allowed, true);
});

test("longest match wins and Allow wins a tie; `$` anchors; an empty Disallow allows", () => {
  const g = parseRobots(`User-agent: *\nAllow: /$\nAllow: /jobs\nDisallow: /jobs/private\nDisallow: /tmp\nDisallow:\n`);
  assert.equal(robotsAllows(g, "x", "/").allowed, true);
  assert.equal(robotsAllows(g, "x", "/careers").allowed, true);
  assert.equal(robotsAllows(g, "x", "/jobs/123").allowed, true);
  assert.equal(robotsAllows(g, "x", "/jobs/private/1").allowed, false);
  assert.equal(robotsAllows(g, "x", "/tmp/x").allowed, false);
});

test("our own agent group takes precedence over *, and consecutive User-agent lines share a group", () => {
  const g = parseRobots(`User-agent: Bingbot\nUser-agent: JobHackers\nAllow: /\n\nUser-agent: *\nDisallow: /\n`);
  assert.equal(groupFor(g, "JobHackers")?.agents.join(), "bingbot,jobhackers");
  assert.equal(robotsAllows(g, "JobHackers", "/anything").allowed, true);
  assert.equal(robotsAllows(g, "Other", "/anything").allowed, false);
});

test("no groups, or no matching group → allowed", () => {
  assert.equal(robotsAllows([], "x", "/").allowed, true);
  assert.equal(robotsAllows(parseRobots("User-agent: Googlebot\nDisallow: /"), "x", "/").allowed, true);
});
