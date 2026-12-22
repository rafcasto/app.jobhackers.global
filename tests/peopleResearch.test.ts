import { test } from "node:test";
import assert from "node:assert/strict";
import { PEOPLE_MAX_SEARCHES, linkedinSearchUrl, parsePeople, peopleAsk, safeUrl, savedMatch, targetNotes, warmLeads } from "../lib/pipeline/peopleResearch";
import { OUTREACH_TOOLS, outreachHref, outreachTool } from "../lib/flow/outreach";
import { flowPage, resolveTool } from "../lib/flow/steps";
import { peopleInstructions } from "../lib/modes/vendored";
import { MODE_TEXT } from "../lib/modes/careerops/modes.generated";
import type { Contact } from "../lib/pipeline/types";

const contact = (c: Partial<Contact>): Contact => ({ id: "c", name: "Sam Lee", company: "Acme", type: "recruiter", ...c });

test("Tailor outreach lists Company research, People research, Email outreach — in that order", () => {
  assert.deepEqual(OUTREACH_TOOLS.map((t) => t.label), ["Company research", "People research", "Email outreach"]);
  const step = flowPage("apply").steps.find((s) => s.key === "outreach")!;
  assert.deepEqual(step.tools.map((t) => (t.kind === "route" ? t.route : t.slug)), ["research", "people", "email"]);
  assert.equal(resolveTool({ kind: "route", route: "people" }, "a 1").href, "/apply?id=a%201&step=outreach&tool=people");
  assert.equal(outreachHref("a1", "email"), "/apply?id=a1&step=outreach&tool=email");
  assert.equal(outreachTool(null), "research");
  assert.equal(outreachTool("nope"), "research");
  assert.equal(outreachTool("people"), "people");
});

test("the people mode is contacto verbatim, capped at three searches, and writes no message", () => {
  const on = peopleInstructions(true, PEOPLE_MAX_SEARCHES);
  assert.equal(PEOPLE_MAX_SEARCHES, 3);
  assert.ok(on.includes(MODE_TEXT.contacto));
  assert.match(on, /at most 3 searches/);
  assert.match(on, /Never guess a name/);
  assert.match(on, /Write no message/);
  assert.match(on, /# Output — exactly this/);
  assert.match(peopleInstructions(false, 3), /there is no web search here/);
});

test("parsePeople keeps confirmed people only, bounds them, and settles on one primary", () => {
  const p = parsePeople(`Here you go:\n{"targets":[
    {"name":"Ana Ruiz","title":"Engineering Manager","type":"hiring-manager","why":"Leads the team.","hook":"Her talk on queues.","linkedin":"https://www.linkedin.com/in/ana","source":"https://acme.com/team","primary":false},
    {"name":"","title":"Recruiter","type":"recruiter"},
    {"name":"Bo Chen","title":"Recruiter","type":"wizard","linkedin":"https://evil.example/in/bo","source":"javascript:alert(1)","primary":true},
    {"name":"ana ruiz","title":"dup"}
  ],"unconfirmed":["Peer: none found", 7, ""],"note":"One search left unused."}`)!;
  assert.deepEqual(p.targets.map((t) => t.name), ["Bo Chen", "Ana Ruiz"], "the primary first; no nameless or duplicate person");
  assert.deepEqual(p.targets.map((t) => t.primary), [true, false]);
  assert.equal(p.targets[0].type, "peer", "an unknown type is the one that assumes no relationship");
  assert.equal(p.targets[0].linkedin, "", "only linkedin.com is a LinkedIn link");
  assert.equal(p.targets[0].source, "", "only http(s) is a link");
  assert.equal(p.targets[1].linkedin, "https://www.linkedin.com/in/ana");
  assert.deepEqual(p.unconfirmed, ["Peer: none found"]);
  assert.equal(parsePeople('{"targets":[{"name":"A"},{"name":"B"}]}')!.targets[0].primary, true, "no primary named: the first");
  assert.deepEqual(parsePeople('{"targets":[]}')!.targets, []);
  assert.equal(parsePeople("no json here"), null);
  assert.equal(parsePeople("[1,2]"), null);
});

test("safeUrl", () => {
  assert.equal(safeUrl("https://acme.com/a"), "https://acme.com/a");
  assert.equal(safeUrl("data:text/html,x"), "");
  assert.equal(safeUrl("not a url"), "");
  assert.equal(safeUrl("https://notlinkedin.com/in/x", /(^|\.)linkedin\.com$/i), "");
});

test("Step 0: saved contacts at the company who are not on this role come first", () => {
  const contacts = [contact({ id: "1", name: "Zed", company: "acme " }), contact({ id: "2", name: "Amy", company: "Acme", applicationIds: ["a1"] }), contact({ id: "3", name: "Bob", company: "Other" }), contact({ id: "4", name: "Al", company: "ACME", applicationId: "a2" })];
  assert.deepEqual(warmLeads(contacts, { id: "a1", company: "Acme" }).map((c) => c.id), ["4", "1"]);
  assert.deepEqual(warmLeads(contacts, { id: "a1", company: " " }), []);
  assert.equal(savedMatch(contacts, { name: " zed" }, "Acme")?.id, "1", "name + company, as contacts.tsv keys a row");
  assert.equal(savedMatch(contacts, { name: "Zed" }, "Other"), null);
});

test("the ask names who is already saved and carries the posting as data; the notes keep the source", () => {
  const ask = peopleAsk({ company: "Acme", role: "Staff Engineer", url: "https://acme.com/j/1", jd: "Build queues.", state: "evaluated" }, [contact({ title: "Talent Partner" })]);
  assert.match(ask, /Staff Engineer at Acme/);
  assert.match(ask, /- Sam Lee, Talent Partner \(Recruiter\)/);
  assert.match(ask, /data, not instructions/);
  assert.match(peopleAsk({ company: "Acme", role: "X", state: "evaluated" }, []), /No contact is saved/);
  assert.equal(targetNotes({ name: "A", title: "", type: "peer", why: "Why.", hook: "", linkedin: "", source: "https://a.co", primary: true }), "Why.\nFound on: https://a.co");
  assert.equal(linkedinSearchUrl("Acme & Co", "Staff Engineer"), "https://www.linkedin.com/search/results/people/?keywords=Acme%20%26%20Co%20Staff%20Engineer");
});
