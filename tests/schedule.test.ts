import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeText, boardsFromMe, nextRunAt, normalizeHour, normalizeSchedule, shouldCatchUp, STALE_MS } from "../extension/src/background/schedule";

test("the next run is the next local hour:00 strictly after now", () => {
  const at = (h: number, m: number) => { const d = new Date(2026, 11, 4, h, m, 0, 0); return d; };
  assert.equal(nextRunAt(7, at(6, 59)).getTime(), at(7, 0).getTime());
  assert.equal(nextRunAt(7, at(7, 0)).getTime(), new Date(2026, 11, 5, 7, 0).getTime()); // exactly on the hour → tomorrow
  assert.equal(nextRunAt(7, at(22, 30)).getTime(), new Date(2026, 11, 5, 7, 0).getTime());
  assert.equal(nextRunAt(0, at(0, 0, )).getDate(), 5);
  assert.equal(nextRunAt(99, at(6, 0)).getHours(), 7); // a bad hour falls back to the default
});

test("settings normalise; a missed or stale scan catches up on startup only when the schedule is on", () => {
  assert.deepEqual(normalizeSchedule(undefined), { enabled: false, hour: 7 });
  assert.deepEqual(normalizeSchedule({ enabled: true, hour: "9" }), { enabled: true, hour: 9 });
  assert.deepEqual(normalizeSchedule({ enabled: "yes", hour: 25 }), { enabled: false, hour: 7 });
  assert.equal(normalizeHour(23), 23); assert.equal(normalizeHour(-1), 7); assert.equal(normalizeHour(7.5), 7);
  const now = new Date("2026-12-04T09:00:00Z");
  assert.ok(shouldCatchUp(null, true, now));
  assert.ok(shouldCatchUp(new Date(now.getTime() - STALE_MS - 1).toISOString(), true, now));
  assert.ok(!shouldCatchUp(new Date(now.getTime() - 60_000).toISOString(), true, now));
  assert.ok(!shouldCatchUp(null, false, now));
  assert.ok(shouldCatchUp("garbage", true, now));
});

test("the badge counts up to 99+, and is empty at zero", () => {
  assert.equal(badgeText(0), ""); assert.equal(badgeText(-2), ""); assert.equal(badgeText(7), "7"); assert.equal(badgeText(99), "99"); assert.equal(badgeText(100), "99+");
});

test("the boards a scan reads: tracked companies with a URL, then the watchlist, deduped and named", () => {
  const boards = boardsFromMe({ trackedCompanies: [{ name: "Acme", url: "https://careers.acme.com" }, { name: "", url: "https://jobs.lever.co/xero" }], watchlist: ["https://careers.acme.com/", "https://careers.asbgroup.co.nz/search", "not a url"] });
  assert.deepEqual(boards, [{ name: "Acme", url: "https://careers.acme.com" }, { name: "Lever", url: "https://jobs.lever.co/xero" }, { name: "Asbgroup", url: "https://careers.asbgroup.co.nz/search" }]);
});
