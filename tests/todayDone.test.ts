import { test } from "node:test";
import assert from "node:assert/strict";
import { doneToday, withDone, withoutDone } from "../lib/today/done";

test("only today's keys count", () => {
  assert.deepEqual([...doneToday({ day: "2026-12-16", keys: ["f:a"] }, "2026-12-17")], []);
  assert.deepEqual([...doneToday({ day: "2026-12-17", keys: ["f:a"] }, "2026-12-17")], ["f:a"]);
  assert.deepEqual([...doneToday(null, "2026-12-17")], []);
});

test("marking done drops yesterday and keeps today's", () => {
  assert.deepEqual(withDone({ day: "2026-12-16", keys: ["old"] }, "2026-12-17", "f:a"), { day: "2026-12-17", keys: ["f:a"] });
  assert.deepEqual(withDone({ day: "2026-12-17", keys: ["f:a"] }, "2026-12-17", "r:b").keys.sort(), ["f:a", "r:b"]);
  assert.deepEqual(withDone({ day: "2026-12-17", keys: ["f:a"] }, "2026-12-17", "f:a").keys, ["f:a"]);
});

test("undo one, or all", () => {
  const doc = { day: "2026-12-17", keys: ["f:a", "r:b"] };
  assert.deepEqual(withoutDone(doc, "2026-12-17", ["f:a"]).keys, ["r:b"]);
  assert.deepEqual(withoutDone(doc, "2026-12-17").keys, []);
});
