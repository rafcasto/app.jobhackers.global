import { test } from "node:test";
import assert from "node:assert/strict";
import { allPages, sectionTabs, sidebarItems, tabItems } from "../lib/nav";
import { FLOW_GROUPS, flowCrumb } from "../lib/flow/steps";

// Every destination the 17-row sidebar had before the regroup — each must still be one click away.
// Portals and Scheduled scans became True North › Target companies (their old URLs redirect there). LinkedIn, Documents and
// Preparation came off the menu on purpose (URLs still work); Story bank moved to each application's Interview section.
// Career tools (/tools) is hidden on purpose: its URL works, but it has no row and no palette entry.
const BEFORE = ["/today", "/explore", "/pipeline", "/workspace", "/followups", "/profile/target-companies", "/analytics",
  "/profile/narrative", "/profile/targets", "/cv", "/intake", "/settings"];

test("no page drops out: every old destination is in the palette and reachable from a row, a section tab or Add a job", () => {
  const palette = allPages(false).map((p) => p.href);
  for (const href of BEFORE) assert.ok(palette.includes(href), `${href} missing from the palette`);
  const rows = sidebarItems("").map((i) => i.href);
  const tabs = BEFORE.flatMap((h) => sectionTabs(h)?.tabs.map((t) => t.href) ?? []);
  for (const href of BEFORE.filter((h) => h !== "/settings" && h !== "/workspace")) assert.ok(rows.includes(href) || tabs.includes(href), `${href} has no row or tab`);
  // The applicant flow's new pages are rows and palette destinations too.
  const flowTabs = ["/explore", "/apply"].flatMap((h) => sectionTabs(h)?.tabs.map((t) => t.href) ?? []);
  for (const href of ["/evaluate", "/apply", "/interview", "/close"]) { assert.ok(palette.includes(href), `${href} missing from the palette`); assert.ok(rows.includes(href) || flowTabs.includes(href), `${href} has no row or tab`); }
});

test("sidebar: 9 rows for members, Admin only for admins; Career tools is hidden", () => {
  assert.deepEqual(sidebarItems("").map((i) => i.label), ["Today", "Find jobs", "Apply", "Interview kit", "Close the deal", "Board", "Analytics", "True North", "Artefacts"]);
  assert.equal(sidebarItems("", true).length, 10);
  assert.ok(!allPages(true).some((p) => p.href === "/tools"), "Career tools should be off the palette");
  assert.ok(!sidebarItems("").some((i) => i.key === "admin"));
  assert.ok(!sidebarItems("", true).some((i) => i.key === "editor") && !allPages().some((p) => p.href === "/editor"));
  assert.deepEqual(sidebarItems("/editor", false, true).filter((i) => ["admin", "editor"].includes(i.key)).map((i) => [i.key, i.active]), [["editor", true]]);
});

test("sidebar groups follow the flow, and rows carry no counts", () => {
  const groups = [...new Set(sidebarItems("").map((i) => i.group ?? null))];
  assert.deepEqual(groups, [null, "Find & Apply", "Meet & convince", "Funnel", "You"]);
  assert.deepEqual(sidebarItems("").filter((i) => i.group === "Find & Apply").map((i) => i.label), ["Find jobs", "Apply"]);
  // The page crumbs name the same group and rows, without numbers.
  assert.deepEqual(FLOW_GROUPS, groups.slice(1, -1));
  assert.equal(flowCrumb("triage"), "Find & Apply › Find jobs");
  assert.equal(flowCrumb("apply", "Tailor outreach"), "Find & Apply › Apply › Tailor outreach");
  assert.equal(flowCrumb("interview"), "Meet & convince");
  assert.equal(flowCrumb("board", "Board"), "Funnel › Board");
  for (const i of sidebarItems("")) assert.ok(!/\d/.test(i.label), `${i.label} shows a count`);
});

test("a row is active on every page it groups", () => {
  const activeKey = (p: string) => sidebarItems(p).find((i) => i.active)?.key;
  assert.equal(activeKey("/explore"), "find");
  assert.equal(activeKey("/pipeline/new"), "find");
  assert.equal(activeKey("/evaluate"), "find");
  assert.equal(activeKey("/pipeline/compare"), "find");
  assert.equal(activeKey("/apply"), "apply");
  assert.equal(activeKey("/followups"), "apply");
  assert.equal(activeKey("/interview"), "interview");
  assert.equal(activeKey("/close"), "close");
  assert.equal(activeKey("/pipeline"), "board");
  assert.equal(activeKey("/pipeline/abc/kit/research"), "board");
  assert.equal(activeKey("/profile/target-companies"), "profile");
  assert.equal(activeKey("/portals"), "profile");
  assert.equal(activeKey("/scheduled-scans"), "profile");
  assert.equal(activeKey("/pipeline/abc"), "board");
  assert.equal(activeKey("/intake"), "profile");
  assert.equal(activeKey("/profile/targets"), "profile");
  assert.equal(activeKey("/story-bank"), "interview");
  assert.equal(activeKey("/linkedin"), "artefacts");
  assert.equal(activeKey("/documents"), "artefacts");
  assert.equal(activeKey("/preparation"), "artefacts");
  assert.equal(activeKey("/article-digest"), "artefacts");
  assert.equal(activeKey("/artefacts/import"), "artefacts");
  for (const p of ["/today", "/pipeline/new", "/pipeline/compare", "/pipeline/abc", "/story-bank"]) assert.equal(sidebarItems(p).filter((i) => i.active).length, 1, p);
});

test("section tabs show only on grouped pages, with the current one active", () => {
  assert.equal(sectionTabs("/pipeline"), null);
  assert.equal(sectionTabs("/today"), null);
  assert.equal(sectionTabs("/interview"), null);
  assert.equal(sectionTabs("/pipeline/abc"), null);
  const t = sectionTabs("/profile/target-companies")!;
  assert.equal(t.section.label, "True North");
  assert.deepEqual(t.tabs.map((x) => x.href), ["/profile/narrative", "/profile/targets", "/profile/target-companies", "/intake"]);
  assert.deepEqual(t.tabs.filter((x) => x.active).map((x) => x.label), ["Target companies"]);
});

test("Find & Apply: Find jobs = Triage · Evaluate, Apply = Application kit · Follow-ups", () => {
  const activeTab = (p: string) => sectionTabs(p)!.tabs.filter((x) => x.active).map((x) => x.label);
  assert.equal(sectionTabs("/explore")!.section.label, "Find jobs");
  assert.deepEqual(sectionTabs("/explore")!.tabs.map((x) => x.href), ["/explore", "/evaluate"]);
  assert.deepEqual(activeTab("/explore"), ["Triage"]);
  assert.deepEqual(activeTab("/pipeline/new"), ["Triage"]);
  assert.deepEqual(activeTab("/evaluate"), ["Evaluate"]);
  assert.deepEqual(activeTab("/pipeline/compare"), ["Evaluate"]);
  assert.equal(sectionTabs("/apply")!.section.label, "Apply");
  assert.deepEqual(sectionTabs("/followups")!.tabs.map((x) => x.href), ["/apply", "/followups"]);
  assert.deepEqual(activeTab("/apply"), ["Application kit"]);
  assert.deepEqual(activeTab("/followups"), ["Follow-ups"]);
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

test("phone: five tabs, Find covers Triage and Evaluate, Funnel covers Apply to Analytics, You covers the materials", () => {
  assert.deepEqual(tabItems("").map((t) => t.key), ["today", "find", "add", "pipeline", "you"]);
  assert.equal(tabItems("").find((t) => t.key === "pipeline")?.label, "Funnel");
  for (const p of ["/explore", "/evaluate", "/pipeline/new"]) assert.equal(tabItems(p).find((t) => t.active)?.key, "find", p);
  for (const p of ["/apply", "/followups", "/interview", "/story-bank", "/close", "/pipeline", "/pipeline/abc", "/analytics"]) assert.equal(tabItems(p).find((t) => t.active)?.key, "pipeline", p);
  assert.equal(tabItems("/linkedin").find((t) => t.active)?.key, "you");
  assert.equal(tabItems("/article-digest").find((t) => t.active)?.key, "you");
  assert.equal(tabItems("/workspace").find((t) => t.active)?.key, "add");
});

test("the row once called Profile is True North, and still found by its old name", () => {
  assert.equal(sidebarItems("").find((i) => i.key === "profile")?.label, "True North");
  assert.ok(allPages().some((p) => p.href === "/profile/narrative" && /Profile/.test(p.label)));
});

test("renamed rows are still found by their old names", () => {
  assert.ok(allPages().some((p) => p.href === "/pipeline" && /Pipeline/.test(p.label)));
  assert.ok(allPages().some((p) => p.href === "/explore" && /Find jobs/.test(p.label) && /Explore/.test(p.label)));
  assert.ok(allPages().some((p) => p.href === "/story-bank"));
  assert.ok(allPages().some((p) => p.href === "/workspace"));
  assert.ok(allPages().some((p) => p.href === "/settings"));
});
