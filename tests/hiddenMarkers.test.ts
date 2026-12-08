import { test } from "node:test";
import assert from "node:assert/strict";
import { auditMarkers, cleanMarkers } from "../lib/pipeline/hiddenMarkers";

test("clean-markers.mjs: hidden characters found and removed; script joiners kept only where spelling needs them", () => {
  const dirty = "Dear team,​ I applied‮. Tag:\u{E0041}\u{E0042} — “thanks”­";
  const a = auditMarkers(dirty);
  assert.deepEqual(a.found, { "ZERO-WIDTH SPACE": 1, RLO: 1, "TAG U+E0041": 1, "TAG U+E0042": 1, "SOFT HYPHEN": 1 });
  assert.equal(a.total, 5);
  assert.equal(cleanMarkers(dirty), "Dear team, I applied. Tag: — “thanks”");
  assert.equal(cleanMarkers(dirty, { ascii: true }), 'Dear team, I applied. Tag: - "thanks"');
  const persian = "می‌خواهم";   // a ZWNJ between two Arabic-script letters is spelling
  const family = "👨‍👩‍👧";
  assert.equal(auditMarkers(persian).total, 1);
  assert.equal(auditMarkers(persian).joinersMatter, true);
  assert.equal(auditMarkers(persian, true).total, 0);
  assert.equal(cleanMarkers(persian + " x‌y", { keepJoiners: true }), persian + " xy", "a joiner between Latin letters is still stripped");
  assert.equal(auditMarkers(family, true).kept, 2);
  assert.equal(auditMarkers("plain text").total, 0);
});
