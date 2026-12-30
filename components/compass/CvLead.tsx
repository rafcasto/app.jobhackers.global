"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ARTEFACTS_IMPORT_HREF } from "@/lib/nav";
import { GraduationCap, TriangleAlert, Upload } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import { fmtReportNum } from "@/lib/pipeline/reportLabel";
import type { Workbook } from "@/lib/pipeline/types";
import { analyzeSkillGaps } from "@/lib/pipeline/skillGaps";
import { barPct, blockerText, skillGapModel, type SkillGapModel } from "@/lib/pipeline/careerops/skills/skill-gaps.mjs";
import CvIngest from "./CvIngest";
import { useText } from "@/components/text/TextProvider";
import { ARTEFACTS_TEXT } from "@/lib/text/artefacts";


const TIER_CLASS: Record<string, string> = { Critical: "text-jh-red", High: "text-jh-ink font-medium", Medium: "text-jh-body", Low: "text-jh-mute" };

// The CV page's lead, as upstream's CV page has it: Upload PDF / TeX (components/cv/cv-ingest.tsx) and "What keeps
// costing you roles" (components/skill-gaps.tsx — the panel model, skill-gaps.mjs, vendored verbatim; the map from
// upskill.mjs's own code over the reports on your applications, lib/pipeline/skillGaps.ts).
export default function CvLead({ workbook }: { workbook: Workbook | null }) {
  const tx = useText(ARTEFACTS_TEXT);
  const { user } = useAuth();
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const current = workbook?.["master-cv"]?.cv ?? "";
  return (
    <div className="space-y-6">
      <div>
        <button type="button" onClick={() => setImporting(!importing)} aria-expanded={importing} aria-controls="cv-import" disabled={!user} className="btn-secondary btn-sm">
          <Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {importing ? tx("artefacts.cv.close-upload") : tx("artefacts.cv.upload-pdf-tex")}
        </button>
        {imported && !importing && (
          <p role="status" className="mt-3 text-sm text-jh-body">{tx("artefacts.cv.cv-saved")}{" "}<Link href={`${ARTEFACTS_IMPORT_HREF}?from=cv`} className="link text-sm">{tx("artefacts.cv.fill-your-targets-and-profile-from")}</Link>{" "}{tx("artefacts.cv.your-role-level-and-more-each")}</p>
        )}
        {importing && user && (
          <section id="cv-import" aria-label="Import CV" className="mt-4">
            <CvIngest uid={user.uid} user={user} current={current} workbook={workbook} onDone={() => { setImporting(false); setImported(true); }} />
          </section>
        )}
      </div>
      <SkillGaps workbook={workbook} />
    </div>
  );
}

// "Nothing here is added to your CV": upskill.mjs never adds a claim to cv.md, and neither does this panel. It
// recomputes whenever the CV or a report changes, so the map always describes the CV as it is now.
function SkillGaps({ workbook }: { workbook: Workbook | null }) {
  const tx = useText(ARTEFACTS_TEXT);
  const p = usePipeline();
  const data = useMemo(() => (p.loading ? null : analyzeSkillGaps(p.applications, workbook)), [p.loading, p.applications, workbook]);
  if (!data) return <section className="card p-4" aria-busy><div className="h-5 w-48 animate-pulse rounded bg-jh-mist" aria-hidden /><div className="mt-3 h-24 w-full animate-pulse rounded bg-jh-mist" aria-hidden /></section>;
  const model: SkillGapModel = skillGapModel({ available: true, reason: null, data });
  const appIds = data.appIds;
  const reportLink = (n: number) => appIds[String(n)] ? <Link key={n} href={appHref(appIds[String(n)])} className="underline-offset-2 hover:underline">{n > 0 ? fmtReportNum(n) : tx("artefacts.cv.report")}</Link> : null;

  return (
    <section className="card p-4" aria-label="What keeps costing you roles">
      <div className="flex flex-wrap items-center gap-2">
        <GraduationCap className="h-4 w-4 text-jh-ink" strokeWidth={1.5} aria-hidden />
        <h2 className="font-display text-base text-jh-ink">{tx("artefacts.cv.what-keeps-costing-you-roles")}</h2>
        <span className="text-xs text-jh-mute">{tx("artefacts.cv.across-your-tracked-evaluations")}</span>
      </div>
      {model.gaps.length === 0 && (
        <p className="mt-2 text-sm text-jh-mute">{tx("artefacts.cv.no-recurring-gaps-yet-these-are")}{"error" in data && data.error ? ` ${data.error}` : ""}</p>
      )}
      {model.caveats.map((c) => (
        <p key={c.kind} className="mt-2 flex items-start gap-2 text-xs text-jh-mute"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden /><span>{c.text}</span></p>
      ))}
      {model.gaps.length > 0 && (
        <>
          <div className="mt-4 grid gap-2.5">
            {model.gaps.map((g) => (
              <div key={g.skill} className="flex items-center gap-3">
                <span className="w-36 shrink-0 truncate text-sm text-jh-ink" title={g.skill}>{g.skill}</span>
                <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-jh-mist"><div className="h-full rounded-full bg-jh-ink/60" style={{ width: `${barPct(g, model.gaps)}%` }} /></div>
                <span className={`w-16 shrink-0 text-right text-xs tabular-nums ${TIER_CLASS[g.tier] ?? "text-jh-mute"}`}>{g.tier ?? "—"}</span>
                <span className="w-24 shrink-0 text-right text-xs tabular-nums text-jh-mute">{g.reports} report{g.reports === 1 ? "" : "s"}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-jh-mute">{tx("artefacts.cv.weighted-by-fit-a-low-scoring")}{" "}<Link href="/pipeline" className="underline-offset-2 hover:underline">{tx("artefacts.cv.see-the-reports")}</Link></p>
        </>
      )}
      {model.blockers.length > 0 && (
        <div className="mt-5 border-t border-jh-line pt-4">
          <h3 className="text-sm text-jh-ink">{tx("artefacts.cv.what-blocked-your-last-skips", { skips: String(model.skips) })}</h3>
          <p className="mt-0.5 text-xs text-jh-mute">{tx("artefacts.cv.critical-or-high-requirements-the-evaluator")}</p>
          <ul className="mt-3 grid gap-3">
            {model.blockers.map((b) => {
              const { verdict, nudge } = blockerText(b) as { verdict: string; nudge: string };
              return (
                <li key={b.label}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-sm text-jh-ink">{b.label}</span>
                    <span className="text-xs tabular-nums text-jh-ink">{b.skips} of {model.skips}</span>
                    <span className="text-xs text-jh-mute">{verdict}</span>
                    <span className="ml-auto flex gap-2 text-xs tabular-nums text-jh-mute">{b.reports.slice(0, 3).map(reportLink)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-jh-mute">{nudge}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
