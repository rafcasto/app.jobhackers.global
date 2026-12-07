import { test } from "node:test";
import assert from "node:assert/strict";
import { closingSoon } from "../lib/pipeline/closingSoon";
import type { Application } from "../lib/pipeline/types";

const app = (id: string, o: Partial<Application>): Application => ({ id, company: `Co ${id}`, role: "Engineer", state: "evaluated", stateAt: "2026-12-01", discoveredAt: "2026-12-01", ...o });

test("closing-soon.mjs: notes first, the posting only without a marker, earliest date, overdue apart, unreadable dates listed", () => {
  const r = closingSoon([
    app("a", { notes: "Great fit. closes Dec 10" }),
    app("b", { notes: "deadline 2026-12-15, apply by 2026-12-09" }),
    app("c", { jd: "We are a deadline-driven team. Applications close... Closing date: December 20, 2026" }),
    app("d", { notes: "closes 2026-12-01" }),
    app("e", { notes: "deadline 04/05/2027" }),
    app("f", { notes: "closes Dec 11", state: "applied" }),
    app("g", { notes: "closes 2027-03-01" }),
  ], "2026-12-08");
  assert.deepEqual(r.closingSoon.map((x) => [x.app.id, x.closes, x.daysLeft, x.source]), [["b", "2026-12-09", 1, "notes"], ["a", "2026-12-10", 2, "notes"]]);
  assert.deepEqual(r.closingSoon.find((x) => x.app.id === "b")?.allDates, ["2026-12-09", "2026-12-15"]);
  assert.deepEqual(r.overdue.map((x) => [x.app.id, x.daysOverdue]), [["d", 7]]);
  assert.deepEqual(r.unparsed.map((x) => [x.app.id, x.reason]), [["e", "ambiguous MM/DD vs DD/MM"]]);
  assert.equal(r.rowsChecked, 6, "applied rows are outside upstream's default (Evaluated)");
  const wide = closingSoon([app("c", { jd: "Closing date: December 20, 2026" })], "2026-12-08", { within: 14 });
  assert.deepEqual(wide.closingSoon.map((x) => [x.source, x.daysLeft]), [["posting", 12]]);
});
