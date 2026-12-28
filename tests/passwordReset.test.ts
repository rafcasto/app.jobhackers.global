import { test } from "node:test";
import assert from "node:assert/strict";
import { allowReset, renderResetEmail, resetLink } from "../lib/access/passwordReset";

const MIN = 60_000;

test("the emailed link opens our page with Firebase's code", () => {
  const link = resetLink("https://p.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=a-B_1%2B&apiKey=k&lang=en", "https://x.test");
  assert.equal(link, "https://x.test/reset-password?mode=resetPassword&oobCode=a-B_1%2B");
  assert.throws(() => resetLink("https://p.firebaseapp.com/__/auth/action?mode=resetPassword", "https://x.test"));
});

test("one email a minute, five an hour", () => {
  const now = 100 * MIN;
  assert.deepEqual(allowReset([], now), [now]);
  assert.equal(allowReset([now - MIN + 1], now), null);
  assert.deepEqual(allowReset([now - MIN], now), [now - MIN, now]);
  assert.equal(allowReset([50, 60, 70, 80, 90].map((m) => m * MIN), now), null);
  assert.deepEqual(allowReset([40, 60, 70, 80, 90].map((m) => m * MIN), now)?.length, 5);
});

test("the email carries the link in both versions, and a name can't inject markup", () => {
  const link = "https://x.test/reset-password?mode=resetPassword&oobCode=abc";
  const m = renderResetEmail({ firstName: "<b>**Al**\n\nx", email: "a@b.co", link, origin: "https://x.test" });
  assert.ok(m.text.includes(link) && m.html.includes(`href="${link.replace("&", "&amp;")}"`));
  assert.ok(!m.html.includes("<b>") && m.html.includes("Hi &lt;b&gt; Al x,"));
  assert.match(renderResetEmail({ firstName: " ", email: "a@b.co", link, origin: "https://x.test" }).text, /Hi there,/);
});
