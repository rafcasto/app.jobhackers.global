import { test } from "node:test";
import assert from "node:assert/strict";
import { isDue, localNow } from "../lib/discover/schedule";
import { scanInputFor, scanRoles, seenKey } from "../lib/discover/scanInput";

test("scheduled scan: due once the local hour has come, once per local day; off is never due", () => {
  const at = new Date("2026-12-07T19:30:00Z"); // 08:30 next day in Auckland (UTC+13)
  assert.deepEqual(localNow("Pacific/Auckland", at), { date: "2026-12-08", hour: 8 });
  assert.equal(isDue({ enabled: true, hour: 7, tz: "Pacific/Auckland" }, at), true);
  assert.equal(isDue({ enabled: true, hour: 9, tz: "Pacific/Auckland" }, at), false);
  assert.equal(isDue({ enabled: true, hour: 7, tz: "Pacific/Auckland", lastRunDate: "2026-12-08" }, at), false);
  assert.equal(isDue({ enabled: false, hour: 0, tz: "UTC" }, at), false);
  assert.equal(localNow("Not/AZone", at).date, "2026-12-07"); // unknown zone → UTC
});

test("scan input: tracked companies with a URL, the archetypes as the title match; roles minus the skipped ones", () => {
  const archetypes = [{ name: "ML Engineer", fit: "primary" as const, titles: ["ML Lead"], exclude: ["Sales"] }, { name: "Data Scientist", fit: "adjacent" as const, titles: [], exclude: [] }];
  // roles.keywords / roles.exclude (the retired Title filter) are no longer read.
  const input = scanInputFor({ tracked: { companies: "Acme — https://boards.greenhouse.io/acme\nNoUrl Inc" }, roles: { role: "ML Engineer", keywords: "Marketing", exclude: "Engineer" } }, archetypes);
  assert.deepEqual(input.boards, [{ name: "Acme", url: "https://boards.greenhouse.io/acme" }]);
  assert.equal(input.companiesWithoutUrl, 1);
  assert.deepEqual([input.include, input.exclude, input.archetypes], [[], [], archetypes]);
  const result = { scannedAt: "x", boards: [{ name: "Acme", url: "u", kind: "company" as const, ats: null, atsLabel: "Greenhouse", status: "ok" as const, total: 2, matched: 2, jobs: [
    { id: "1", title: "ML Engineer", url: "https://x/1", location: "Remote", postedAt: null },
    { id: "2", title: "ML Lead", url: "https://x/2", location: "", postedAt: null },
  ] }] };
  const roles = scanRoles(result as never, { [seenKey("https://x/2")]: "2026-12-01" });
  assert.deepEqual(roles.map((r) => r.role), ["ML Engineer"]);
  assert.equal(roles[0].source, "Greenhouse");
});

test("title match: archetypes (adjacent ones too) decide; the Primary role stands in until any are read; the old Title filter never", async () => {
  const { titleMatchFor } = await import("../lib/discover/scanInput");
  const { titlePasses } = await import("../lib/posting/ats");
  const wb = { roles: { role: "Head of Applied AI", keywords: "Marketing", exclude: "Engineer" } };
  const archetypes = [
    { name: "AI Platform Lead", fit: "primary" as const, titles: ["Head of ML Platform"], exclude: ["Sales"] },
    { name: "Solutions Architect", fit: "adjacent" as const, titles: ["Forward Deployed Engineer"], exclude: [] },
  ];
  const m = titleMatchFor(wb, archetypes);
  const pass = (t: string) => titlePasses(t, m.include, m.exclude, m.archetypes);
  assert.equal(pass("Head of ML Platform"), true);
  assert.equal(pass("Forward Deployed Engineer"), true); // an analog / adjacent role
  assert.equal(pass("Marketing Manager"), false); // an old Title filter keyword no longer widens
  assert.equal(pass("AI Platform Lead, Sales"), false); // the archetype's own exclusion wins
  const none = titleMatchFor(wb, []);
  assert.deepEqual([none.include, none.exclude], [["Head of Applied AI"], []]);
  assert.equal(titlePasses("Head of Applied AI, APAC", none.include, none.exclude, none.archetypes), true);
  assert.equal(titlePasses("Marketing Manager", none.include, none.exclude, none.archetypes), false);
  assert.deepEqual(titleMatchFor({}, []).include, []);
});
