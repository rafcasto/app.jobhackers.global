"use client";

import Link from "next/link";
import { useMemo } from "react";
import SectionPanel from "@/components/compass/SectionPanel";
import StepStrip from "@/components/flow/StepStrip";
import StepSubmenu, { type SubmenuTool } from "@/components/flow/StepSubmenu";
import SectionsPage from "@/components/profile/SectionsPage";
import PageHeader from "@/components/shell/PageHeader";
import { useSay } from "@/components/text/TextProvider";
import { SCHEDULE_COPY } from "@/lib/compass/schedule";
import { PAGES, SECTIONS, sectionsFor } from "@/lib/compass/sections";
import { CV_TOOLS } from "@/lib/flow/cv";
import { PREP_TOOLS } from "@/lib/flow/interview";
import { OUTREACH_TOOLS } from "@/lib/flow/outreach";
import { FLOW, PITCH_SUBMIT, flowCrumb } from "@/lib/flow/steps";
import { ALL_TEXT } from "@/lib/text/registry";
import { sayPage, saySchedule, saySection } from "@/lib/text/sections";
import { sayFlowPage, sayStep, sayTools } from "@/lib/text/steps";
import { CalendarClock } from "lucide-react";

const noSave = async () => {};
const TABS: Record<string, readonly SubmenuTool<string>[]> = { outreach: OUTREACH_TOOLS, cv: CV_TOOLS, prep: PREP_TOOLS };

/** A kit page's heading, step strip and open step, without a role in it. */
export function StepPreview({ textKey }: { textKey: string }) {
  const say = useSay();
  const [, a, b, part] = textKey.split(".");
  const ofTool = a === "tool" ? Object.keys(TABS).find((k) => TABS[k].some((t) => t.key === b)) : a === "status" ? "outreach" : undefined;
  const page = FLOW.find((p) => (ofTool ? p.steps.some((s) => s.key === ofTool) : p.key === a))!;
  const steps = page.steps.map((s) => sayStep(page.key, part === "pitch-intro" && s.key === "submit" ? PITCH_SUBMIT : s, say));
  const step = steps.find((s) => s.key === (ofTool ?? b)) ?? steps[0], tools = TABS[step.key];
  const status = a === "status" ? { [tools[0].key]: { text: ALL_TEXT[textKey].original, done: false } } : undefined;
  return (
    <div className="space-y-6 p-6">
      <PageHeader eyebrow={flowCrumb(page.key, step.label)} title={sayFlowPage(page, say).label} />
      <StepStrip steps={steps} label="Steps" />
      <StepSubmenu num={steps.indexOf(step) + 1} heading={step.heading ?? step.label} intro={step.intro} tools={tools ?? [{ key: "one", label: "", body: "" }]} current={tools?.[0].key ?? "one"} status={status}>
        {part === "body" && <p className="text-sm text-jh-mute">Shown when the pointer rests on the tab: “{sayTools(tools, say).find((t) => t.key === b)?.body}”</p>}
      </StepSubmenu>
    </div>
  );
}

/** A True North or Artefacts page with nothing filled in: its list of sections, or one section open. */
export function SectionPreview({ textKey }: { textKey: string }) {
  const say = useSay();
  const [kind, key, part] = textKey.split(".");
  const section = SECTIONS.find((s) => s.key === key), schedule = kind === "sections" && !section;
  const original = PAGES.find((p) => p.key === (kind === "pages" ? key : schedule ? "companies" : section!.page))!;
  const page = sayPage(original, say);
  // Memoised for the same reason as on the page: a section's form resets when its definition changes.
  const sections = useMemo(() => sectionsFor(original.key).map((s) => saySection(s, say)), [original, say]);
  const items = [...sections, ...(original.key === "companies" ? [{ key: "schedule", ...saySchedule(SCHEDULE_COPY, say), icon: CalendarClock }] : [])]
    .map((s) => ({ key: s.key, label: s.label, title: s.title, ask: s.ask, href: "#", icon: s.icon }));
  const open = kind === "sections" && part !== "label" ? key : null;
  return (
    <div className="p-6">
      <SectionsPage id="preview" backHref="#" layout={original.group === "search" ? "rail" : "cards"} eyebrow="" title={page.title} intro={page.intro} items={items} active={open}
        rows={items.map((i) => ({ key: i.key, state: "empty" as const, summary: "Not set" }))}
        panel={(k) => { const s = sections.find((x) => x.key === k); return s ? <SectionPanel def={s} values={undefined} onSave={noSave} /> : null; }} />
    </div>
  );
}

const SCREENS: [prefix: string, href: string, name: string][] = [
  ["today.", "/today", "Today"], ["jobs.evaluate.", "/evaluate", "Evaluate"], ["jobs.", "/explore", "Triage"], ["apply.", "/apply", "the Application kit"],
  ["followups.", "/followups", "Follow-ups"], ["interview.", "/interview", "the Interview kit"], ["close.", "/close", "Close the deal"],
  ["board.", "/pipeline", "the Board"], ["analytics.", "/analytics", "Analytics"], ["mail.", "/followups", "Follow-ups"],
  ["kit.plan.", "/interview", "the Interview kit"], ["kit.prep.", "/interview", "the Interview kit"], ["kit.practice.", "/interview", "the Interview kit"], ["kit.debrief.", "/interview", "the Interview kit"], ["kit.flags.", "/interview", "the Interview kit"],
  ["kit.salary.", "/close", "Close the deal"], ["kit.offer.", "/close", "Close the deal"], ["kit.", "/apply", "the Application kit"],
  ["tools.composer.", "/followups", "Follow-ups"], ["tools.reply.", "/followups", "Follow-ups"], ["tools.people.", "/apply", "the Application kit"], ["tools.studio.", "/apply", "the Application kit"], ["tools.latex.", "/pipeline", "the Board, then a role,"], ["tools.first.", "/today", "Today"], ["tools.", "/tools", "Career tools"],
  ["role.workspace.", "/workspace", "New application"], ["role.compare.", "/pipeline/compare", "Compare"], ["role.intros.", "/followups", "Follow-ups, then Contacts,"], ["role.", "/pipeline", "the Board, then a role,"],
  ["adding.evaluate.", "/pipeline/new", "Evaluate a posting"], ["adding.upload.", "/pipeline/new", "Evaluate a posting"], ["adding.manual.", "/pipeline", "the Board"], ["adding.invite.", "/followups", "Follow-ups"], ["adding.start.", "/today", "Today"], ["adding.capture.", "/capture", "Capture"], ["adding.", "/explore", "Triage"],
  ["records.documents.", "/documents", "Documents"], ["records.preparation.", "/preparation", "Preparation"], ["records.answers.", "/answers", "the Answer library"], ["records.scans.", "/profile/target-companies?section=schedule", "the daily scan"], ["records.", "/pipeline", "the Board, then a role,"],
  ["north.companies.", "/profile/target-companies", "Target companies"], ["north.", "/profile/targets", "Targets"],
  ["artefacts.cv.", "/cv", "the CV page"], ["artefacts.upload.", "/cv", "the CV page"], ["artefacts.", "/artefacts/import", "Import"], ["settings.", "/settings", "Settings"],
];

/** Screens made of a member's own roles can't be drawn here: the wording on its own, in its style, and a way to the screen. */
export function SamplePreview({ textKey }: { textKey: string }) {
  const say = useSay();
  const def = ALL_TEXT[textKey], text = say(textKey, def.original), partial = def.where.endsWith("part of a sentence");
  const is = (kind: string) => def.where.includes(`, ${kind}`);
  const [, href, name] = SCREENS.find(([p]) => textKey.startsWith(p))!;
  return (
    <div className="space-y-4">
      <div inert className="grid min-h-[120px] place-items-center overflow-hidden rounded-md border border-jh-line bg-jh-paper p-6 text-center">
        {is("button") ? <span className="btn-secondary">{text}</span>
          : is("heading") ? <p className="font-display text-lg font-semibold text-jh-ink">{text}</p>
          : is("link") ? <span className="link">{text}</span>
          : is("field label") ? <span className="label">{text}</span>
          : is("example in the field") ? <input className="field h-11 max-w-sm py-0" placeholder={text} aria-label="Example" readOnly />
          : <p className="max-w-prose text-sm text-jh-body">{partial ? `… ${text} …` : text}</p>}
      </div>
      <p className="text-xs text-jh-mute">This screen is made of each member’s own data, so the wording shows here by itself{partial ? ", as one piece of its sentence" : ""}. <Link href={href} target="_blank" className="link text-xs">Open {name}</Link> to see the published wording in place.</p>
    </div>
  );
}
