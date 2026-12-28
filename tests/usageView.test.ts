import { test } from "node:test";
import assert from "node:assert/strict";
import { fillDays, money, moneyExact, shareLabel } from "../lib/access/usageView";

test("costs keep two decimals, and a real cost under a cent never reads as zero", () => {
  assert.equal(money(0), "$0.00");
  assert.equal(money(0.004), "<$0.01");
  assert.equal(money(1234.5), "$1,234.50");
  assert.equal(moneyExact(0.0312), "$0.0312");
});

test("shares are whole percents of the total", () => {
  assert.equal(shareLabel(0, 10), "0%");
  assert.equal(shareLabel(0.01, 10), "<1%");
  assert.equal(shareLabel(2.5, 10), "25%");
  assert.equal(shareLabel(0, 0), "0%");
});

test("the daily chart has every day of the window, empty ones at zero", () => {
  const byDay = [{ day: "2026-02-28", calls: 2, costUsd: 1 }];
  const window = { from: "2026-02-27T10:00:00.000Z", to: "2026-03-01T10:00:00.000Z", byDay };
  assert.deepEqual(fillDays({ ...window, truncated: false }).map((d) => [d.day, d.costUsd]), [["2026-02-27", 0], ["2026-02-28", 1], ["2026-03-01", 0]]);
  assert.deepEqual(fillDays({ ...window, truncated: true }).map((d) => d.day), ["2026-02-28", "2026-03-01"], "days that weren't read are left out, not shown as free");
});
