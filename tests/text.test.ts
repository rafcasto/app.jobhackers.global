import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SECTIONS } from "../lib/compass/sections";
import { DEFAULT_TEMPLATES } from "../lib/access/inviteEmails";
import { RESET_TEMPLATE, renderResetEmail } from "../lib/access/passwordReset";
import { EMAILS, originalEmail, parseEmail } from "../lib/access/siteEmails";
import { FLOW, flowCrumb } from "../lib/flow/steps";
import { targetsForPrompt } from "../lib/intake/targets";
import { BATCH_PROMPT_MD, MODE_TEXT, SHARED_MD_FULL } from "../lib/modes/careerops/modes.generated";
import { NAV, allPages, sidebarItems, tabItems } from "../lib/nav";
import { STATE_LABEL, CONTACT_TYPE_LABEL } from "../lib/pipeline/stages";
import { MENU_TEXT, sayCrumb, sayPhone, sayRows, sayTabs } from "../lib/text/menu";
import { ALL_TEXT, applyEdit, applyEdits, findText, publishedOf, type TextEntries } from "../lib/text/registry";
import { LANDING_TEXT } from "../lib/text/landing";
import { fillTokens, original, parseText, sayFrom, textOf, tokensOf, type TextMap } from "../lib/text/types";
import { INVITE_PROBLEM } from "../lib/access/invites";
import { PAGES } from "../lib/compass/sections";
import { PITCH_SUBMIT } from "../lib/flow/steps";
import { sayPage, saySection } from "../lib/text/sections";
import { sayFlowPage, sayStep } from "../lib/text/steps";
import { Hero } from "../components/landing/Landing";
import { TextProvider } from "../components/text/TextProvider";
import LoginCard from "../components/access/LoginCard";

/** Every text reworded, placeholders kept. */
const ALL_CHANGED: TextEntries = Object.fromEntries(Object.entries(ALL_TEXT).map(([k, d], i) => [k, { live: [`X${i}`, ...tokensOf(d.original).map((t) => `{{${t}}}`)].join(" "), at: 1 }]));
const noop = () => {};
const login = (mode: "signin" | "reset", sent: boolean, text = {}) => {
  const card = createElement(LoginCard, { mode, sent, busy: false, notice: null, email: "a@b.co", password: "", onEmail: noop, onPassword: noop, onSubmit: noop, onGoogle: noop, onMode: noop, onAgain: noop });
  return renderToStaticMarkup(createElement(TextProvider as FunctionComponent<{ text: object }>, { text }, card));
};

test("with every text reworded, the prompts and the data behind them are identical", () => {
  const read = () => JSON.stringify([targetsForPrompt(), MODE_TEXT, SHARED_MD_FULL, BATCH_PROMPT_MD, SECTIONS, STATE_LABEL, CONTACT_TYPE_LABEL, FLOW, NAV.map((s) => [s.key, s.label, s.group, s.href, s.tabs?.map((t) => [t.key, t.label, t.href])])]);
  const before = read(), map = publishedOf(ALL_CHANGED), say = sayFrom(map);
  assert.equal(Object.keys(map).length, Object.keys(ALL_TEXT).length);
  const rows = sayRows(sidebarItems("/explore", true, true), say);
  sayPhone(tabItems("/explore"), say); allPages(true, true, say); NAV.forEach((s) => sayTabs(s.tabs ?? [], say)); login("signin", false, map); login("reset", true, map);
  assert.equal(rows.find((r) => r.key === "today")!.label, map["menu.row.today"]);
  assert.equal(read(), before);
});

test("only screens, the editor and the emails read reworded text: no prompt, mode or scoring file does", () => {
  const allowed = [/^lib\/text\//, /^lib\/nav\.ts$/, /^lib\/access\/(siteEmails|passwordReset)\.ts$/, /^lib\/server\/(siteText|siteEmails)\.ts$/, /^app\/(layout|page)\.tsx$/, /^app\/\(app\)\/settings\/page\.tsx$/, /^app\/api\/editor\//, /^app\/api\/admin\/invite-emails\//, /^components\//];
  const files = ["app", "lib", "components"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => join(d, f))).filter((f) => /\.(tsx?|mjs)$/.test(f));
  const readers = files.filter((f) => /from "[^"]*(\/text\/|\/siteText"|\/siteEmails")/.test(readFileSync(f, "utf8")));
  assert.deepEqual(readers.filter((f) => !allowed.some((a) => a.test(f))), []);
  assert.ok(readers.length > 10);
  // Components also build prompts, so a component that calls the AI, or writes the message another one sends, may not read reworded text.
  assert.deepEqual(readers.filter((f) => f.startsWith("components/") && /runMode|\/api\/(modes|evaluate|triage|drafts|intake)|<(DraftSheet|ConversationRunner)\b/.test(readFileSync(f, "utf8"))), []);
});

test("every original passes its own checks, and the menu's come from the menu", () => {
  for (const [k, d] of Object.entries(ALL_TEXT)) assert.deepEqual(parseText(d, d.original), { text: d.original }, k);
  assert.equal(MENU_TEXT["menu.row.board"].original, "Board");
  assert.equal(MENU_TEXT["menu.group.find-apply"].original, "Find & Apply");
  assert.equal(new Set(NAV.map((s) => s.group).filter(Boolean)).size, Object.keys(MENU_TEXT).filter((k) => k.startsWith("menu.group.")).length);
});

test("without edits the menu, palette, crumbs and sign-in page say what they always said", () => {
  const say = sayFrom({});
  assert.deepEqual(sayRows(sidebarItems("/today"), say), sidebarItems("/today"));
  assert.deepEqual(allPages(false, false, say), allPages());
  assert.equal(sayCrumb(flowCrumb("apply", "Tailor outreach"), say), "Find & Apply › Apply › Tailor outreach");
  const page = login("signin", false);
  for (const s of ["Apply better to fewer.", "Sign in", "Forgot password?", "Continue with Google", "For JobHackers Global members. New here? Open the invitation link you were sent."]) assert.ok(page.includes(s), s);
  assert.ok(login("reset", true).includes("If a@b.co has an account, the link is on its way. It works for 1 hour."));
});

test("a reworded menu item shows everywhere the menu names it, keeps its link, and is still found by its old name", () => {
  const say = sayFrom({ "menu.row.board": "My roles", "menu.group.find-apply": "Search", "menu.tab.triage": "New" });
  const row = sayRows(sidebarItems("/pipeline"), say).find((r) => r.key === "board")!;
  assert.deepEqual([row.label, row.href, row.active], ["My roles", "/pipeline", true]);
  assert.equal(sayCrumb(flowCrumb("board", "Board"), say), "Funnel › My roles");
  assert.equal(sayCrumb("Tailored CV — Board Games Ltd", say), "Tailored CV — Board Games Ltd");
  const page = allPages(false, false, say).find((p) => p.href === "/pipeline")!;
  assert.match(page.label, /^My roles \(Pipeline, Board\)$/);
});

test("an edit is refused when it is empty, too long, or loses or invents a placeholder", () => {
  const def = findText("login.sent")!;
  assert.ok("problem" in parseText(def, "  "));
  assert.ok("problem" in parseText(def, "Sent."));
  assert.ok("problem" in parseText(def, "Sent to {{email}} {{password}}"));
  assert.ok("problem" in parseText(def, `{{email}} ${"x".repeat(def.max)}`));
  assert.deepEqual(parseText(def, " Sent to\n {{email}}. "), { text: "Sent to {{email}}." });
  for (const k of ["toString", "__proto__", "prompt", 5, null]) assert.equal(findText(k), null);
  assert.equal(fillTokens("{{email}} {{toString}}", { email: "$& {{x}}" }), "$& {{x}} {{toString}}");
});

test("text is text: markup in an edit is shown, never run", () => {
  assert.ok(login("signin", false, { "login.title": "<img src=x onerror=alert(1)>" }).includes("&lt;img src=x"));
});

test("drafts stay private; publishing clears the draft; restoring leaves nothing stored", () => {
  const def = findText("login.title")!;
  const draft = applyEdit(def, undefined, "draft", "Welcome", 1)!;
  assert.deepEqual(publishedOf({ "login.title": draft }), {});
  const live = applyEdit(def, draft, "publish", "Welcome", 2)!;
  assert.deepEqual(live, { at: 2, live: "Welcome" });
  assert.deepEqual(publishedOf({ "login.title": live }), { "login.title": "Welcome" });
  assert.deepEqual(applyEdit(def, live, "draft", "Hello", 3), { at: 3, live: "Welcome", draft: "Hello" });
  assert.equal(applyEdit(def, live, "publish", null, 4), undefined);
  assert.equal(applyEdit(def, live, "publish", def.original, 4), undefined);
});

test("several edits are saved together or not at all", () => {
  const before: TextEntries = { "login.title": { live: "Hi", draft: "Hey", at: 5 }, "login.email": { live: "Mail", at: 6 } };
  const edits = [{ key: "login.title", text: "Welcome", seen: 5 }, { key: "login.email", text: null, seen: 6 }, { key: "login.submit", text: "Go", seen: 0 }];
  const done = applyEdits(before, edits, "publish", 9);
  assert.deepEqual(done.entries, { "login.title": { live: "Welcome", at: 9 }, "login.submit": { live: "Go", at: 9 } });
  assert.deepEqual(done.published, [{ key: "login.title", from: "Hi", to: "Welcome" }, { key: "login.email", from: "Mail", to: null }, { key: "login.submit", from: null, to: "Go" }]);
  // One text moved on since it was loaded: nothing at all is saved, and it is named.
  const clash = applyEdits(before, edits.map((e) => (e.key === "login.email" ? { ...e, seen: 1 } : e)), "publish", 9);
  assert.deepEqual([clash.conflicts, clash.published], [["login.email"], []]);
  assert.equal(clash.entries, before);
  const draft = applyEdits(before, edits.slice(0, 1), "draft", 9);
  assert.deepEqual([draft.entries["login.title"], draft.published], [{ live: "Hi", draft: "Welcome", at: 9 }, []]);
});

test("a stored edit that is no longer valid or listed falls back to the original", () => {
  assert.deepEqual(publishedOf({ "login.sent": { live: "No placeholder", at: 1 }, "gone.key": { live: "x", at: 1 }, "login.title": { live: "", at: 1 } }), {});
  assert.equal(original("any", "As written"), "As written");
});

test("emails: originals are valid, placeholders in use must stay, and the reset link's facts can't be edited away", () => {
  for (const { key } of EMAILS) assert.deepEqual(parseEmail(key, originalEmail(key), originalEmail(key)), originalEmail(key), key);
  const t = DEFAULT_TEMPLATES.welcome;
  assert.match(String(parseEmail("welcome", { ...t, body: "Hello, {{days_left}}" }, t)), /first_name/);
  // An admin already dropped it: a further edit isn't blocked for that.
  assert.ok(typeof parseEmail("welcome", { ...t, body: "Hi {{days_left}}" }, { ...t, body: "Hello {{days_left}}" }) !== "string");
  assert.match(String(parseEmail("reset", { ...RESET_TEMPLATE, body: "Hi {{first_name}} {{days_left}}" }, RESET_TEMPLATE)), /days_left/);
  const link = "https://x.test/reset-password?oobCode=abc";
  const m = renderResetEmail({ firstName: "Al", email: "a@b.co", link, origin: "https://x.test" }, { subject: "S", heading: "H", body: "Hey {{first_name}}", button: "B" });
  assert.ok(m.subject === "S" && m.text.includes("Hey Al") && m.text.includes(`B: ${link}`) && m.text.includes("expires in 1 hour") && m.html.includes("Hey Al"));
});

test("the statements about Gmail, data and whose the stories are can't be edited, and are on the page", () => {
  const editable = Object.values(ALL_TEXT).map((d) => d.original).join("\n"), page = readFileSync("components/landing/Landing.tsx", "utf8");
  for (const s of ["never sold", "Google API Services User Data Policy", "Connecting Gmail is optional", "Do I have to connect my email?", "What happens to my data?", "Stories from members of the programme, in their own words", "Results from JobHackers Global members", "results vary"]) {
    assert.ok(page.includes(s), s);
    assert.ok(!editable.includes(s), s);
  }
  for (const s of ["you agree to", "At least 8 characters", "expire after an hour", "with Google", ...Object.values(INVITE_PROBLEM)]) assert.ok(!editable.includes(s), s);
});

test("the home page says what it is given, and its original otherwise", () => {
  const draw = (map: TextMap) => renderToStaticMarkup(createElement(Hero, { t: textOf(LANDING_TEXT, sayFrom(map)) }));
  assert.ok(draw({}).includes("Stop applying everywhere."));
  const page = draw({ "landing.hero.title": "Fewer, better." });
  assert.ok(page.includes("Fewer, better.") && !page.includes("Stop applying everywhere.") && page.includes("Start landing interviews."));
});

test("every screen that calls the AI, or writes what it is sent, can place reworded text but never hold it as a string", () => {
  for (const n of ["ApplicationPage", "WorkspaceView", "CompareView", "EvaluateSheet", "PitchEvaluateSheet", "AddApplicationSheet", "InboxView", "AiHunt", "JdUpload",
    "kit/DraftSheet", "kit/EmailSheet", "kit/PdfSheet", "kit/CoverSheet", "kit/AnswersSheet", "kit/FactGate", "kit/MarkerAudit", "kit/InterviewPlanSheet", "kit/InterviewPrepSheet", "kit/PracticeSheet", "kit/DebriefSheet", "kit/RedFlagSheet", "kit/SalaryGapSheet", "kit/OfferPrepSheet", "kit/ResearchSheet", "TailorSheet",
    "ComposerSheet", "ReplySheet", "PeopleResearchPanel", "CvStudioView", "CvStudioParts", "LatexView", "ToolsView", "ToolRunner", "ConversationRunner"]) {
    const src = readFileSync(`components/pipeline/${n}.tsx`, "utf8");
    assert.match(src, /as Word } from "@\/components\/pipeline\/Words"/, n);
    assert.doesNotMatch(src, /useText|useSay|TextProvider|Word\(|renderToString/, n);
  }
  assert.equal(readFileSync("components/pipeline/Words.tsx", "utf8").match(/return <>\{useText/g)?.length, 4);
});

test("the CV upload and Import can place reworded text on screen but never hold it as a string", () => {
  for (const f of ["components/compass/CvIngest.tsx", "components/intake/IntakeView.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /from "@\/components\/intake\/Word"/);
    assert.doesNotMatch(src, /useText|useSay|TextProvider|Word\(/, f);
  }
  assert.match(readFileSync("components/intake/Word.tsx", "utf8"), /return <>/);
});

test("steps and sections: without edits they are the originals; with edits only the wording differs", () => {
  const none = sayFrom({}), all = sayFrom(publishedOf(ALL_CHANGED));
  for (const p of PAGES) assert.deepEqual(sayPage(p, none), p);
  for (const s of SECTIONS) {
    assert.deepEqual(saySection(s, none), s);
    const x = saySection(s, all);
    assert.notEqual(x.ask, s.ask);
    const bones = (d: typeof s) => [d.key, d.page, d.summaryField, d.storedIn, d.noIntake, d.fields.map((f) => [f.key, f.kind, f.rows, f.limit])];
    assert.deepEqual(bones(x), bones(s));
  }
  for (const p of FLOW) {
    assert.deepEqual(sayFlowPage(p, none), p);
    for (const s of [...p.steps, PITCH_SUBMIT]) {
      assert.deepEqual(sayStep(p.key, s, none), s);
      const { key, sets, tools } = sayStep(p.key, s, all);
      assert.deepEqual([key, sets, tools], [s.key, s.sets, s.tools]);
    }
  }
});

test("inside the app, what it promises about a member's data can't be edited", () => {
  const editable = Object.values(ALL_TEXT).map((d) => d.original).join("\n");
  for (const [f, s] of [["components/flow/FillFormPanel.tsx", "It never presses Submit"], ["components/settings/ExtensionCard.tsx", "keeps nothing itself"], ["components/settings/MailboxCard.tsx", "stored encrypted"],
    ["components/settings/MailboxCard.tsx", "Nothing is sent until you press Send"], ["components/compass/CvIngest.tsx", "the file is not kept"], ["components/pipeline/MessagingView.tsx", "Nothing sends until you press Send"], ["components/pipeline/DiscoverView.tsx", "no tokens are spent"], ["components/pipeline/ContactSheet.tsx", "never enter a prompt"], ["components/pipeline/AssessmentsPanel.tsx", "Nothing is submitted from here"]]) {
    assert.ok(readFileSync(f, "utf8").includes(s), s);
    assert.ok(!editable.includes(s), s);
  }
});

test("notes the app saves on a role are fixed wording", () => {
  const editable = new Set(Object.values(ALL_TEXT).map((d) => d.original));
  for (const [f, s] of [["OutcomePanel", "note: `Outcome: ${OUTCOME_MAP[type].note}"], ["ApplyChecklistView", 'note: "Marked applied from the apply checklist"'], ["MailView", 'note: "Tracked from an email"'], ["WorkspaceView", 'note: "Marked applied from New application"'], ["InboxView", 'note: "Skipped from the inbox"']]) assert.ok(readFileSync(`components/pipeline/${f}.tsx`, "utf8").includes(s), s);
  for (const s of ["Marked applied from the apply checklist", "Tracked from an email", "Marked applied from New application", "Skipped from the inbox", "Untitled posting"]) assert.ok(!editable.has(s), s);
});

test("a choice's reworded text is never the value it sends", () => {
  const files = readdirSync("components", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
  for (const f of files) for (const [tag] of readFileSync(`components/${f}`, "utf8").matchAll(/<option\b(?:[^>]|=>)*>\s*(?:<Word|\{(?:tx|say)\()/g)) assert.match(tag, /value=/, `${f}: ${tag}`);
});
