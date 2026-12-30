"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/shell/PageHeader";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { addPitch } from "@/lib/pipeline/pitchWrites";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { TOOLS } from "@/lib/modes/tools";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import ToolRunner from "./ToolRunner";
import ConversationRunner from "./ConversationRunner";
import { ToolsWord as Word } from "@/components/pipeline/Words";

/** The gap and requirement sections of a report, for upskill's read across the pipeline. */
function gapsOf(report: string): string {
  const m = report.match(/^## B\)[^\n]*\n([\s\S]*?)(?=^## [A-Z]\)|\n## )/m);
  return (m ? m[1] : "").trim().slice(0, 1800);
}

// career-ops' remaining modes, one page: the CV interview (one question at a time), adjacent titles, skill gaps across the pipeline, course and project
// evaluation, CV additions, missing competencies, a profile review, freelance proposals, the create-a-role pitch and
// the EU software-engineering calibration. Each runs career-ops' own mode text; nothing is written for you.
const GROUPS = [
  { key: "position", label: "Position yourself", ids: ["titles", "master-profile", "interview", "eu-swe"] },
  { key: "grow", label: "Grow", ids: ["upskill", "expand", "add", "training", "project"] },
  { key: "pitch", label: "Pitch", ids: ["gambit", "proposal"] },
];

export default function ToolsView() {
  const p = usePipeline();
  const router = useRouter();
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const [open, setOpen] = useState<string | null>(null);
  const [pitch, setPitch] = useState({ company: "", role: "" });
  const general = TOOLS.filter((t) => t.scope === "general");
  // Display groups only — the tools themselves (modes, prompts) are unchanged. A tool not named here lands in the last group.
  const grouped = GROUPS.map((g, i) => ({ ...g, tools: general.filter((t) => g.ids.includes(t.id) || (i === GROUPS.length - 1 && !GROUPS.some((x) => x.ids.includes(t.id)))) })).filter((g) => g.tools.length);

  const evaluated = p.applications.filter((a: Application) => a.report && typeof a.score === "number").slice(0, 20);
  const askFor = (id: string) => (input: string) => {
    if (id === "upskill") return [`My evaluated applications (${evaluated.length}), with each report's requirements and gaps:`, ...evaluated.map((a) => `\n### ${a.company} — ${a.role} · ${a.score}/5 · ${a.state}\n${gapsOf(a.report ?? "") || "(no requirements section found)"}`)].join("\n");
    return input || "Run it on my profile and CV.";
  };

  // The pitch lands in Triage (Inbox), as career-ops' gambit has it: Speculative only once it's sent. The drafted text stays on the row.
  async function trackPitch(text: string) {
    if (!p.uid || !pitch.company.trim()) return;
    const id = await addPitch(p.uid, { company: pitch.company, role: pitch.role, today: p.today, email: text });
    router.push(appHref(id));
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="You › Career tools" title={<Word k="tools.list.career-tools" />} intro="Each tool reads your profile and CV and answers in one go. Anything it proposes for your CV is yours to confirm and paste in." />
      {grouped.map((g) => (
      <section key={g.key} className="space-y-3" aria-labelledby={`tools-${g.key}`}>
        <h2 id={`tools-${g.key}`} className="section-label flex items-baseline gap-2">{g.label} <span className="font-mono text-xs font-normal normal-case tracking-normal text-jh-mute">{g.tools.length}</span></h2>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {g.tools.map((t) => (
          <li key={t.id} className={`card p-4 ${open === t.id ? "sm:col-span-2 lg:col-span-3" : ""}`}>
            <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id} className="w-full text-left">
              <span className="block font-display text-ui font-semibold text-jh-ink">{t.label}</span>
              <span className="block text-sm text-jh-mute">{t.description}</span>
            </button>
            {open === t.id && (
              <div className="mt-4">
                {t.id === "upskill" && <p className="mb-3 text-sm text-jh-mute">Reads {evaluated.length} evaluated application{evaluated.length === 1 ? "" : "s"}{evaluated.length === 0 ? <>{" "}<Word k="tools.list.evaluate-a-few-first" /></> : ""}.</p>}
                {t.conversation ? <ConversationRunner tool={t} user={p.user ?? null} workbook={workbook ?? null} /> : <ToolRunner tool={t} user={p.user ?? null} workbook={workbook ?? null} buildAsk={askFor(t.id)}
                  after={t.id === "gambit" ? (text) => (
                    <div className="flex flex-wrap items-end gap-2">
                      <div><label className="label" htmlFor="g-co"><Word k="tools.list.company" /></label><input id="g-co" className="field h-9 py-0" value={pitch.company} onChange={(e) => setPitch({ ...pitch, company: e.target.value })} /></div>
                      <div><label className="label" htmlFor="g-ro"><Word k="tools.list.role-you-pitched" /></label><input id="g-ro" className="field h-9 py-0" value={pitch.role} onChange={(e) => setPitch({ ...pitch, role: e.target.value })} /></div>
                      <button type="button" onClick={() => trackPitch(text)} disabled={!pitch.company.trim()} className="btn-primary btn-sm"><Word k="tools.list.add-to-triage" /></button>
                    </div>
                  ) : undefined} />}
              </div>
            )}
          </li>
        ))}
      </ol>
      </section>
      ))}
    </div>
  );
}
