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

test("scan input: tracked companies with a URL, the title filter; roles minus the skipped ones", () => {
  const input = scanInputFor({ tracked: { companies: "Acme — https://boards.greenhouse.io/acme\nNoUrl Inc" }, roles: { keywords: "ML", exclude: "Sales" } });
  assert.deepEqual(input.boards, [{ name: "Acme", url: "https://boards.greenhouse.io/acme" }]);
  assert.equal(input.companiesWithoutUrl, 1);
  assert.deepEqual([input.include, input.exclude], [["ML"], ["Sales"]]);
  const result = { scannedAt: "x", boards: [{ name: "Acme", url: "u", kind: "company" as const, ats: null, atsLabel: "Greenhouse", status: "ok" as const, total: 2, matched: 2, jobs: [
    { id: "1", title: "ML Engineer", url: "https://x/1", location: "Remote", postedAt: null },
    { id: "2", title: "ML Lead", url: "https://x/2", location: "", postedAt: null },
  ] }] };
  const roles = scanRoles(result as never, { [seenKey("https://x/2")]: "2026-12-01" });
  assert.deepEqual(roles.map((r) => r.role), ["ML Engineer"]);
  assert.equal(roles[0].source, "Greenhouse");
});
