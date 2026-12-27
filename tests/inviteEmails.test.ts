import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TEMPLATES, STEPS, dueStep, nextEmailAt, parseTemplate, renderEmail, sampleData } from "../lib/access/inviteEmails";

const DAY = 86_400_000;
const inv = { createdAt: 0, expiresAt: 14 * DAY, emailStep: 0 };

test("five emails, on days 0, 4, 7, 11 and 13", () => {
  assert.deepEqual(STEPS.map((s) => s.day), [0, 4, 7, 11, 13]);
  assert.equal(dueStep({ ...inv, emailStep: -1 }, 1), 0);
  assert.equal(dueStep(inv, 4 * DAY - 1), null);
  STEPS.slice(1).forEach((s, n) => assert.equal(dueStep({ ...inv, emailStep: n }, s.day * DAY), n + 1));
  assert.equal(nextEmailAt(inv, 0), 4 * DAY);
  assert.equal(nextEmailAt(inv, 4), null);
});

test("the countdown stops on joining, cancelling, expiry or request; after an outage only the latest goes", () => {
  assert.equal(dueStep({ ...inv, usedAt: 5 }, 7 * DAY), null);
  assert.equal(dueStep({ ...inv, cancelledAt: 5 }, 7 * DAY), null);
  assert.equal(dueStep(inv, 14 * DAY), null);
  assert.equal(dueStep({ ...inv, remindersStoppedAt: 5 }, 7 * DAY), null);
  assert.equal(nextEmailAt({ createdAt: 0, remindersStoppedAt: 5 }, 0), null);
  assert.equal(dueStep(inv, 12 * DAY), 3);
});

test("every default is valid, and says the days left on its day", () => {
  for (const s of STEPS) {
    assert.deepEqual(parseTemplate(DEFAULT_TEMPLATES[s.key]), DEFAULT_TEMPLATES[s.key]);
    const m = renderEmail(DEFAULT_TEMPLATES[s.key], sampleData(s.key, "https://x.test", "a@b.co", 0), 60_000);
    assert.ok(m.html.includes(`>${14 - s.day} day${s.day === 13 ? "" : "s"}<`), s.key);
    assert.ok(!/\{\{/.test(m.subject + m.html + m.text), s.key);
  }
});

test("edited text can't break the email or inject markup; unknown fields are refused", () => {
  const t = { subject: "Hi", heading: "<b>x</b>", body: "Hi {{first_name}} **bold**", button: "Go" };
  const m = renderEmail(t, { ...sampleData("welcome", "https://x.test", "a@b.co", 0), firstName: "<script>" }, 0);
  assert.ok(!m.html.includes("<script>") && !m.html.includes("<b>x</b>") && /<strong[^>]*>bold<\/strong>/.test(m.html));
  assert.match(String(parseTemplate({ ...t, body: "Hi {{surname}}" })), /surname/);
  assert.match(String(parseTemplate({ ...t, subject: " " })), /subject/);
});
