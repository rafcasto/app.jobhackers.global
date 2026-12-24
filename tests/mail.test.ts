import { test } from "node:test";
import assert from "node:assert/strict";
import { addressOf, addressesIn, buildRawMessage, dayIn, htmlToText, isEmail, replySubject, stripQuoted } from "../lib/mail/mime";
import { connectedAccounts, sendingAccount, type MailboxSettings } from "../lib/mail/types";

test("addressOf reads the address out of a From header", () => {
  assert.equal(addressOf("Jane Doe <Jane@Acme.com>"), "jane@acme.com");
  assert.equal(addressOf("jane@acme.com"), "jane@acme.com");
  assert.equal(addressOf(null), "");
});

test("isEmail", () => {
  assert.ok(isEmail("a@b.co"));
  assert.ok(!isEmail("a@b"));
  assert.ok(!isEmail("Jane <a@b.co>"));
});

test("replySubject adds Re: once", () => {
  assert.equal(replySubject("Head of AI — following up"), "Re: Head of AI — following up");
  assert.equal(replySubject("RE: Head of AI"), "RE: Head of AI");
});

test("buildRawMessage: headers, threading, UTF-8 subject and body, no header injection", () => {
  const raw = buildRawMessage({ from: "me@x.com", to: "you@y.com\r\nBcc: evil@z.com", subject: "Café ☕", body: "Hola,\nqué tal", inReplyTo: "<abc@mail.gmail.com>" });
  const msg = Buffer.from(raw, "base64url").toString("utf8");
  const [head, body] = msg.split("\r\n\r\n");
  assert.match(head, /^From: me@x\.com$/m);
  assert.match(head, /^To: you@y\.com Bcc: evil@z\.com$/m);
  assert.doesNotMatch(head, /^Bcc:/m);
  assert.match(head, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(head, /^In-Reply-To: <abc@mail\.gmail\.com>$/m);
  assert.match(head, /^References: <abc@mail\.gmail\.com>$/m);
  assert.equal(Buffer.from(body.replace(/\r\n/g, ""), "base64").toString("utf8"), "Hola,\r\nqué tal");
});

test("stripQuoted keeps only what the person wrote", () => {
  assert.equal(stripQuoted("Thanks — let's talk Tuesday.\n\nOn Mon, 7 Dec 2026 at 09:00, Me <me@x.com> wrote:\n> Hi Jane"), "Thanks — let's talk Tuesday.");
  assert.equal(stripQuoted("Sounds good\r\n\r\nFrom: Me <me@x.com>\r\nSent: Monday"), "Sounds good");
  assert.equal(stripQuoted("Yes!\n> quoted\n> more"), "Yes!");
  assert.equal(stripQuoted("> only quotes"), "> only quotes");
});

test("htmlToText", () => {
  assert.equal(htmlToText("<p>Hi&nbsp;there</p><p>Bye &amp; thanks<br>J</p><style>x{}</style>"), "Hi there\nBye & thanks\nJ");
});

test("dayIn uses the member's zone", () => {
  const ms = Date.UTC(2026, 11, 8, 2, 0); // 02:00 UTC
  assert.equal(dayIn(ms, "UTC"), "2026-12-08");
  assert.equal(dayIn(ms, "America/Los_Angeles"), "2026-12-07");
  assert.equal(dayIn(ms, "Not/AZone"), "2026-12-08");
});

test("sendingAccount: default when linked and healthy, else the first linked", () => {
  const s: MailboxSettings = { accounts: { gmail: { email: "a@gmail.com", connectedAt: 1 }, outlook: { email: "a@outlook.com", connectedAt: 2 } }, defaultProvider: "outlook" };
  assert.equal(connectedAccounts(s).length, 2);
  assert.equal(sendingAccount(s)?.provider, "outlook");
  assert.equal(sendingAccount({ ...s, accounts: { ...s.accounts, outlook: { email: "a@outlook.com", connectedAt: 2, needsReconnect: true } } })?.provider, "gmail");
  assert.equal(sendingAccount({}), null);
});

test("addressesIn reads every address in a To/Cc list", () => {
  assert.deepEqual(addressesIn('"Doe, Jane" <Jane@Acme.com>, bob@y.io; <bob@y.io>'), ["jane@acme.com", "bob@y.io"]);
  assert.deepEqual(addressesIn(""), []);
});

test("only Gmail can be linked unless NEXT_PUBLIC_MAIL_PROVIDERS says otherwise", { skip: !!process.env.NEXT_PUBLIC_MAIL_PROVIDERS }, async () => {
  const { providerOffered } = await import("../lib/mail/types");
  assert.deepEqual((["gmail", "outlook", "imap"] as const).filter(providerOffered), ["gmail"]);
});
