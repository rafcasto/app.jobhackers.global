import { test } from "node:test";
import assert from "node:assert/strict";
import { allPages, sectionTabs, sidebarItems, tabItems } from "../lib/nav";

// Every destination the 17-row sidebar had before the regroup — each must still be one click away.
// Portals and Scheduled scans became True North › Target companies (their old URLs redirect there). LinkedIn, Documents and
// Preparation came off the menu on purpose (URLs still work); Story bank moved to each application's Interview section.
const BEFORE = ["/today", "/explore", "/pipeline", "/workspace", "/followups", "/profile/target-companies", "/analytics",
  "/profile/narrative", "/profile/targets", "/cv", "/intake", "/tools", "/settings"];

test("no page drops out: every old destination is in the palette and reachable from a row, a section tab or Add a job", () => {
  const palette = allPages(false).map((p) => p.href);
  for (const href of BEFORE) assert.ok(palette.includes(href), `${href} missing from the palette`);
  const rows = sidebarItems("").map((i) => i.href);
  const tabs = BEFORE.flatMap((h) => sectionTabs(h)?.tabs.map((t) => t.href) ?? []);
  for (const href of BEFORE.filter((h) => h !== "/settings" && h !== "/workspace")) assert.ok(rows.includes(href) || tabs.includes(href), `${href} has no row or tab`);
});

test("sidebar: 8 rows for members, Admin only for admins", () => {
  assert.equal(sidebarItems("").length, 8);
  assert.equal(sidebarItems("", true).length, 9);
  assert.ok(!sidebarItems("").some((i) => i.key === "admin"));
});

test("a row is active on every page it groups", () => {
  const activeKey = (p: string) => sidebarItems(p).find((i) => i.active)?.key;
  assert.equal(activeKey("/explore"), "find");
  assert.equal(activeKey("/profile/target-companies"), "profile");
  assert.equal(activeKey("/portals"), "profile");
  assert.equal(activeKey("/scheduled-scans"), "profile");
  assert.equal(activeKey("/pipeline/abc"), "pipeline");
  assert.equal(activeKey("/intake"), "profile");
  assert.equal(activeKey("/profile/targets"), "profile");
  assert.equal(activeKey("/story-bank"), "pipeline");
  assert.equal(activeKey("/linkedin"), "artefacts");
  assert.equal(activeKey("/documents"), "artefacts");
  assert.equal(activeKey("/preparation"), "artefacts");
  assert.equal(activeKey("/article-digest"), "artefacts");
  assert.equal(activeKey("/artefacts/import"), "artefacts");
  assert.equal(sidebarItems("/today").filter((i) => i.active).length, 1);
});

test("section tabs show only on grouped pages, with the current one active", () => {
  assert.equal(sectionTabs("/pipeline"), null);
  assert.equal(sectionTabs("/today"), null);
  assert.equal(sectionTabs("/explore"), null);
  const t = sectionTabs("/profile/target-companies")!;
  assert.equal(t.section.label, "True North");
  assert.deepEqual(t.tabs.map((x) => x.href), ["/profile/narrative", "/profile/targets", "/profile/target-companies", "/intake"]);
  assert.deepEqual(t.tabs.filter((x) => x.active).map((x) => x.label), ["Target companies"]);
});

test("Artefacts: CV, Article digest and Import; Story bank lives under Interview, LinkedIn/Documents/Preparation are off the menu", () => {
  const t = sectionTabs("/cv")!;
  assert.equal(t.section.label, "Artefacts");
  assert.deepEqual(t.tabs.map((x) => x.href), ["/cv", "/article-digest", "/artefacts/import"]);
  assert.deepEqual(sectionTabs("/artefacts/import")!.tabs.filter((x) => x.active).map((x) => x.label), ["Import"]);
  assert.ok(allPages().some((p) => p.href === "/story-bank"), "Story bank stays searchable");
  for (const h of ["/linkedin", "/documents", "/preparation"]) assert.ok(!allPages().some((p) => p.href === h), `${h} should be off the palette`);
  assert.deepEqual(sectionTabs("/article-digest")!.tabs.filter((x) => x.active).map((x) => x.label), ["Article digest"]);
  assert.ok(!sectionTabs("/profile/narrative")!.tabs.some((x) => x.href === "/article-digest"));
  assert.ok(allPages().some((p) => p.href === "/article-digest"));
});

test("phone: five tabs, Pipeline covers follow-ups and analytics, You covers the materials", () => {
  assert.deepEqual(tabItems("").map((t) => t.key), ["today", "find", "add", "pipeline", "you"]);
  assert.equal(tabItems("/analytics").find((t) => t.active)?.key, "pipeline");
  assert.equal(tabItems("/linkedin").find((t) => t.active)?.key, "you");
  assert.equal(tabItems("/article-digest").find((t) => t.active)?.key, "you");
  assert.equal(tabItems("/workspace").find((t) => t.active)?.key, "add");
});

test("the row once called Profile is True North, and still found by its old name", () => {
  assert.equal(sidebarItems("").find((i) => i.key === "profile")?.label, "True North");
  assert.ok(allPages().some((p) => p.href === "/profile/narrative" && /Profile/.test(p.label)));
});
