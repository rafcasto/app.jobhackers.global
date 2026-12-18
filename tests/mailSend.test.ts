import { test } from "node:test";
import assert from "node:assert/strict";
import { attributeApplication } from "../lib/mail/attribute";
import { parseEmailDraft, plainText } from "../lib/mail/draft";
import { buildRfc822 } from "../lib/mail/mime";
import { attachmentType } from "../lib/mail/attachments";
import { buildMatcher } from "../lib/mail/match";
import { contactAppIds, linkPatch, unlinkPatch } from "../lib/pipeline/contacts";
import { markdownToHtml } from "../lib/pdf/coverHtml";

const apps = [
  { id: "pm", company: "Acme", role: "Product Manager" },
  { id: "de", company: "Acme", role: "Data Engineer" },
  { id: "b", company: "Beta Labs", role: "Product Manager" },
];

test("attribution: the thread wins, then the only role, then the one role named", () => {
  assert.deepEqual(attributeApplication({ threadAppId: "de", appIds: ["pm", "de"], apps, subject: "Product Manager", body: "" }), { applicationId: "de", reason: "thread" });
  assert.deepEqual(attributeApplication({ appIds: ["pm"], apps, subject: "hello", body: "" }), { applicationId: "pm", reason: "only" });
  assert.deepEqual(attributeApplication({ appIds: ["pm", "de"], apps, subject: "Next steps — Data Engineer", body: "" }), { applicationId: "de", reason: "named" });
  assert.deepEqual(attributeApplication({ appIds: ["pm", "b"], apps, subject: "Quick chat", body: "Thanks for your time at Beta Labs yesterday." }), { applicationId: "b", reason: "named" });
});

test("attribution: nothing named, or both named — the member picks", () => {
  assert.deepEqual(attributeApplication({ appIds: ["pm", "de"], apps, subject: "Catch up?", body: "Are you free Thursday?" }), { applicationId: null, reason: "none" });
  assert.deepEqual(attributeApplication({ appIds: ["pm", "de"], apps, subject: "Acme roles", body: "" }), { applicationId: null, reason: "none" });
  // A thread on a role the contact isn't on doesn't count.
  assert.deepEqual(attributeApplication({ threadAppId: "zzz", appIds: ["pm", "de"], apps, subject: "", body: "" }), { applicationId: null, reason: "none" });
});

test("contacts: old single link reads as a list; link and unlink keep both fields", () => {
  assert.deepEqual(contactAppIds({ applicationId: "a" }), ["a"]);
  assert.deepEqual(contactAppIds({ applicationId: "a", applicationIds: ["b", "a"] }), ["b", "a"]);
  assert.deepEqual(linkPatch({ applicationId: "a" }, "b"), { applicationIds: ["a", "b"], applicationId: "a" });
  assert.deepEqual(linkPatch({}, "b"), { applicationIds: ["b"], applicationId: "b" });
  assert.deepEqual(unlinkPatch({ applicationId: "a", applicationIds: ["a", "b"] }, "a"), { applicationIds: ["b"], applicationId: "b" });
  assert.deepEqual(unlinkPatch({ applicationId: "a" }, "a"), { applicationIds: [], applicationId: null });
});

test("draft: subject and body come out; the checklist stays behind", () => {
  const d = parseEmailDraft("Attach: CV (PDF) · cover letter\n\n**Subject:** Product Manager application — Jane Doe\n\nHi Sam,\n\nI'm applying for the **Product Manager** role.\n\nBest,\nJane");
  assert.equal(d.subject, "Product Manager application — Jane Doe");
  assert.equal(d.body, "Hi Sam,\n\nI'm applying for the Product Manager role.\n\nBest,\nJane");
  assert.equal(d.preface, "Attach: CV (PDF) · cover letter");
  assert.deepEqual(parseEmailDraft("Hi there"), { subject: "", body: "Hi there", preface: "" });
  assert.equal(plainText("See [my repo](https://x.dev/r) and _this_."), "See my repo (https://x.dev/r) and this.");
});

test("RFC 822 with attachments: multipart/mixed, the file as base64, safe names", () => {
  const msg = buildRfc822({ from: "me@x.com", to: "you@y.com", subject: "Hi", body: "Hello", attachments: [{ filename: 'cv "jane".pdf', contentType: "application/pdf", data: new Uint8Array([37, 80, 68, 70]) }, { filename: "réponse.pdf", contentType: "application/pdf", data: new Uint8Array([1]) }] }, "BOUND");
  assert.match(msg, /^Content-Type: multipart\/mixed; boundary="BOUND"$/m);
  assert.match(msg, /^Content-Disposition: attachment; filename="cv  jane .pdf"$/m);
  assert.match(msg, /filename\*=UTF-8''r%C3%A9ponse\.pdf/);
  assert.ok(msg.includes(Buffer.from("%PDF").toString("base64")));
  assert.ok(msg.trimEnd().endsWith("--BOUND--"));
  assert.doesNotMatch(buildRfc822({ from: "a@b.co", to: "c@d.co", subject: "s", body: "b" }), /multipart/);
});

test("attachment types come from the extension", () => {
  assert.equal(attachmentType("take-home.ZIP"), "application/zip");
  assert.equal(attachmentType("answers.docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.equal(attachmentType("run.exe"), null);
  assert.equal(attachmentType("noext"), null);
});

test("leads: hiring mail from a company not on the pipeline, only when asked", () => {
  const base = { me: "me@gmail.com", contacts: new Map(), apps: [], suggestDomains: new Map() };
  const meta = { direction: "in" as const, from: "sam@talentco.io", fromName: "Sam", recipients: ["me@gmail.com"], subject: "Senior PM opportunity", snippet: "Saw your profile", receivedAt: Date.now() };
  assert.equal(buildMatcher(base)(meta), null);
  const lead = buildMatcher({ ...base, leads: true });
  assert.deepEqual(lead(meta), { kind: "lead", domain: "talentco.io", counterpart: ["sam@talentco.io"] });
  assert.equal(lead({ ...meta, from: "newsletter@talentco.io" }), null);
  assert.equal(lead({ ...meta, from: "sam@gmail.com" }), null);
  assert.equal(lead({ ...meta, snippet: "Click here to unsubscribe" }), null);
  assert.equal(lead({ ...meta, subject: "Your invoice" }), null);
});

test("cover letter Markdown → escaped HTML", () => {
  assert.equal(markdownToHtml("Dear Sam,\n\nI **built** <script>x</script> things.\n\n- one\n- two"), "<p>Dear Sam,</p>\n<p>I <strong>built</strong> &lt;script&gt;x&lt;/script&gt; things.</p>\n<ul><li>one</li><li>two</li></ul>");
});
