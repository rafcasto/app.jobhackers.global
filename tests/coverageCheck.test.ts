import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnose, type CoverageContext } from "../lib/discover/coverage";
import { seenKey } from "../lib/discover/scanInput";
import { PROVIDERS, resolveProvider } from "../lib/discover/careerops/providers-index.mjs";
import type { Workbook } from "../lib/pipeline/types";
import type { SearchArchetype } from "../lib/search/archetypes";

const resolve: CoverageContext["resolve"] = (entry) => {
  const r = resolveProvider(entry, PROVIDERS) as { provider?: { id: string }; error?: string } | null;
  return !r ? null : r.error || !r.provider ? { error: r.error ?? "no provider" } : { id: r.provider.id };
};
// The title match is the archetypes; the retired Title filter (roles.keywords / exclude) is still in this workbook and must be ignored.
const archetypes: SearchArchetype[] = [{ name: "Software Engineer", fit: "primary", titles: ["Engineer", "Developer"], exclude: ["Intern"] }];
const ctx = (workbook: Workbook, extra: Partial<CoverageContext> = {}): CoverageContext => ({ workbook, archetypes, known: [], skipped: new Set(), resolve, providerIds: [...(PROVIDERS as Map<string, unknown>).keys()], ...extra });
const wb: Workbook = { tracked: { companies: "Acme — https://job-boards.greenhouse.io/acme" }, roles: { keywords: "Product Manager", exclude: "Platform" } };

test("coverage-check.mjs: surfaced, tracked (title filter / not seen / other board), untracked with the exact Portals line", () => {
  const url = "https://job-boards.greenhouse.io/acme/jobs/123";
  assert.equal(diagnose({ url, company: "Acme", title: "Platform Engineer" }, ctx(wb, { known: [{ url, company: "Acme", source: "scan", status: "dismissed" }] }), seenKey).gap, "surfaced");
  assert.equal(diagnose({ url, company: "Acme", title: "Platform Engineer" }, ctx(wb, { skipped: new Set([seenKey(url)]) }), seenKey).gap, "surfaced");
  const title = diagnose({ url, company: "Acme", title: "Product Manager" }, ctx(wb), seenKey);
  assert.equal(title.gap, "tracked-title-filter");
  assert.ok(title.evidence.includes("provider: greenhouse"));
  assert.equal(diagnose({ url, company: "Acme", title: "Platform Engineer" }, ctx(wb), seenKey).gap, "tracked-not-seen");
  const other = diagnose({ url: "https://jobs.lever.co/acme/abc", company: "Acme", title: "Platform Engineer" }, ctx(wb), seenKey);
  assert.equal(other.gap, "tracked-not-seen");
  assert.match(other.fix, /the entry reads another board: point "Acme" in Target companies › Tracked companies at https:\/\/jobs\.lever\.co\/acme/);
  const un = diagnose({ url: "https://jobs.ashbyhq.com/globex/xyz", company: "Globex", title: "Backend Engineer" }, ctx(wb), seenKey);
  assert.equal(un.gap, "untracked");
  assert.equal(un.fix, "add to Target companies › Tracked companies: Globex — https://jobs.ashbyhq.com/globex");
  assert.match(diagnose({ url: "https://jobs.ashbyhq.com/globex/xyz", company: "Globex", title: "Sales Intern" }, ctx(wb), seenKey).fix, /only once an archetype in Targets › Target roles covers/);
  assert.equal(diagnose({ url: "https://careers.initech.example/job/9", company: "Initech", title: "Engineer" }, ctx(wb), seenKey).gap, "untracked-unsupported-ats");
});
