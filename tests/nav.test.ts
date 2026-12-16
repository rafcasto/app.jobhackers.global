import { test } from "node:test";
import assert from "node:assert/strict";
import { allPages, sectionTabs, sidebarItems, tabItems } from "../lib/nav";

// Every destination the 17-row sidebar had before the regroup — each must still be one click away.
const BEFORE = ["/today", "/explore", "/scheduled-scans", "/pipeline", "/workspace", "/followups", "/portals", "/analytics",
  "/profile/narrative", "/profile/targets", "/story-bank", "/cv", "/linkedin", "/documents", "/preparation", "/intake", "/tools", "/settings"];

test("no page drops out: every old destination is in the palette and reachable from a row, a section tab or Add a job", () => {
  const palette = allPages(false).map((p) => p.href);
  for (const href of BEFORE) assert.ok(palette.includes(href), `${href} missing from the palette`);
  const rows = sidebarItems("").map((i) => i.href);
  const tabs = BEFORE.flatMap((h) => sectionTabs(h)?.tabs.map((t) => t.href) ?? []);
  for (const href of BEFORE.filter((h) => h !== "/settings" && h !== "/workspace")) assert.ok(rows.includes(href) || tabs.includes(href), `${href} has no row or tab`);
});

test("sidebar: 9 rows for members, Admin only for admins", () => {
  assert.equal(sidebarItems("").length, 9);
  assert.equal(sidebarItems("", true).length, 10);
  assert.ok(!sidebarItems("").some((i) => i.key === "admin"));
});

test("a row is active on every page it groups", () => {
  const activeKey = (p: string) => sidebarItems(p).find((i) => i.active)?.key;
  assert.equal(activeKey("/portals"), "find");
  assert.equal(activeKey("/scheduled-scans"), "find");
  assert.equal(activeKey("/pipeline/abc"), "pipeline");
  assert.equal(activeKey("/intake"), "profile");
  assert.equal(activeKey("/profile/targets"), "profile");
  assert.equal(activeKey("/story-bank"), "cv");
  assert.equal(activeKey("/preparation"), "files");
  assert.equal(sidebarItems("/today").filter((i) => i.active).length, 1);
});

test("section tabs show only on grouped pages, with the current one active", () => {
  assert.equal(sectionTabs("/pipeline"), null);
  assert.equal(sectionTabs("/today"), null);
  const t = sectionTabs("/portals")!;
  assert.deepEqual(t.tabs.map((x) => x.href), ["/explore", "/portals", "/scheduled-scans"]);
  assert.deepEqual(t.tabs.filter((x) => x.active).map((x) => x.href), ["/portals"]);
});

test("phone: five tabs, Pipeline covers follow-ups and analytics, You covers the materials", () => {
  assert.deepEqual(tabItems("").map((t) => t.key), ["today", "find", "add", "pipeline", "you"]);
  assert.equal(tabItems("/analytics").find((t) => t.active)?.key, "pipeline");
  assert.equal(tabItems("/linkedin").find((t) => t.active)?.key, "you");
  assert.equal(tabItems("/workspace").find((t) => t.active)?.key, "add");
});
