"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { paths, patchDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application } from "@/lib/pipeline/types";
import type { ConfirmResponse } from "@/app/api/confirm-employer/route";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

const VERDICT: Record<ConfirmResponse["verdict"], string> = {
  employer_url: "This is already the employer's own posting.",
  found: "Found on the employer's board.",
  board_without_role: "The employer's board doesn't list this role today.",
  no_board: "No employer board found.",
  unidentified: "The posting doesn't name the employer — that's a signal in itself; don't guess.",
};

// career-ops' "Aggregator Listings — Confirm at the Employer": before you evaluate or apply, find the role on the
// employer's own careers board (confirm-at-employer.mjs, zero tokens). A match is a candidate to compare, not proof.
export default function ConfirmAtEmployer({ app, pipeline: p }: { app: Application; pipeline: Pipeline }) {
  const tx = useText(BOARD_TEXT);
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ConfirmResponse | null>(null);
  const [error, setError] = useState("");
  if (!app.url) return null;

  async function check() {
    if (!p.user) return;
    setBusy(true); setError(""); setR(null);
    try {
      const res = await fetch("/api/confirm-employer", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await p.user.getIdToken()}` }, body: JSON.stringify({ url: app.url, company: app.company, title: app.role }) });
      if (!res.ok) throw new Error((await res.text()) || `The check answered ${res.status}.`);
      setR((await res.json()) as ConfirmResponse);
    } catch (e) { setError(e instanceof Error ? e.message : "The check failed."); }
    finally { setBusy(false); }
  }
  async function adoptUrl(url: string) {
    if (!p.uid) return;
    await patchDoc(paths.application(p.uid, app.id), { url, notes: [app.notes ?? "", `Was listed at ${app.url} (confirmed at the employer ${p.today})`].filter(Boolean).join("\n") });
  }

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void check()} disabled={busy || !p.user} className="btn-secondary btn-sm">{busy ? tx("board.confirm.checking-the-employers-board") : tx("board.confirm.confirm-at-the-employer")}</button>
        <span className="text-xs text-jh-mute">{tx("board.confirm.find-this-role-on-the-employers")}</span>
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {r && (
        <div className="space-y-1.5 rounded-sm border border-jh-line p-3" role="status">
          <p><span className="font-semibold text-jh-ink">{VERDICT[r.verdict]}</span>{r.live !== "unknown" ? <span className="text-jh-mute"> · {r.live === "open" ? "open" : "closed"}</span> : null}</p>
          <p className="text-xs text-jh-mute">{r.evidence}</p>
          {r.employerUrl && r.employerUrl !== app.url && (
            <p className="flex flex-wrap items-center gap-3">
              <a href={r.employerUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 text-sm">{tx("board.confirm.the-employers-posting")}{" "}<ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></a>
              <button type="button" onClick={() => void adoptUrl(r.employerUrl)} className="quiet text-xs">{tx("board.confirm.use-this-link-for-the-application")}</button>
            </p>
          )}
          {r.near.length > 0 && <p className="text-xs text-jh-body">{tx("board.confirm.nearest-titles-there")}{" "}{r.near.map((n, i) => <span key={n.url}>{i ? ", " : ""}<a href={n.url} target="_blank" rel="noopener noreferrer" className="link text-xs">{n.title}</a></span>)}{" "}{tx("board.confirm.renamed-or-gone")}</p>}
          {r.verdict === "board_without_role" && !r.complete && <p className="text-xs text-jh-mute">{tx("board.confirm.not-conclusive-a-board-was-read")}</p>}
        </div>
      )}
    </div>
  );
}
