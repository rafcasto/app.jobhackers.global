"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, ExternalLink, FileCode, Upload } from "lucide-react";
import { paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { runMode } from "@/lib/modes/client";
import { extractJson } from "@/lib/pipeline/kit";
import { cvFileStem } from "@/lib/pdf/cvHtml";
import { hasCjk, patchTex, renderLatexCv, texManifest, type LatexBuild, type TexManifest } from "@/lib/pdf/latex";
import { checkCvFacts, type FactResult } from "@/lib/pdf/factGate";
import FactGate from "./kit/FactGate";
import Segmented from "@/components/shell/Segmented";
import { postingContext } from "./kit/DraftSheet";
import { EmptyState } from "./shared";
import { ToolsWord as Word } from "@/components/pipeline/Words";

type Tab = "latex" | "latex-tex";
type User = { getIdToken: () => Promise<string> };

// career-ops' LaTeX export, both modes. `latex` (modes/latex.md): the model tailors cv.md into the LaTeX payload, and
// upstream's build-cv-latex.mjs builders fill its .tex template. `latex-tex` (modes/latex-tex.md): upload the .tex you
// maintain; upstream's slot reader finds the bullets and skills it can edit, the model tailors only those, and upstream's
// patcher writes them back — your preamble, macros and spacing untouched. Either way you get the .tex: download it, or
// open it in Overleaf. There is no TeX engine on the server, and the CV fact gate does not run here.
export default function LatexView({ id }: { id: string }) {
  const p = usePipeline();
  const app = p.applications.find((a) => a.id === id) ?? null;
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const [tab, setTab] = useState<Tab>("latex");

  if (p.loading) return <p className="text-jh-mute animate-pulse"><Word k="tools.latex.loading" /></p>;
  if (!app) return <div className="card p-6"><EmptyState title={<Word k="tools.latex.this-application-isnt-on-your-tracker" />} body={<Word k="tools.latex.it-may-have-been-deleted-or" />} action={<Link href="/pipeline" className="btn-secondary btn-sm"><Word k="tools.latex.back-to-pipeline" /></Link>} /></div>;
  const stem = cvFileStem(workbook?.contact?.name ?? "", app.company, p.today);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={appHref(app.id, "kit")} className="quiet inline-flex items-center gap-1.5 text-sm"><ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.latex.back-to-the-kit" /></Link>
      <header>
        <p className="section-label"><Word k="tools.latex.latex-overleaf" /></p>
        <h1 className="mt-2 text-3xl">{app.company}</h1>
        <p className="mt-1 text-jh-mute">{app.role}</p>
        <p className="mt-3 max-w-prose text-sm text-jh-mute"><Word k="tools.latex.a-tailored-cv-as-a" />{" "}<span className="font-mono">.tex</span> file. Compile it on Overleaf or with tectonic — this app writes the file, it doesn&rsquo;t run a TeX engine.</p>
      </header>
      <Segmented items={[{ key: "latex" as Tab, label: "From your CV" }, { key: "latex-tex" as Tab, label: "Your own .tex" }]} value={tab} onChange={setTab} fill label="LaTeX source" />
      {tab === "latex"
        ? <FromCv app={app} workbook={workbook} user={p.user ?? null} uid={p.uid} stem={stem} />
        : <OwnTex app={app} workbook={workbook} user={p.user ?? null} uid={p.uid} stem={stem} />}
      {app.cvTex && <p className="text-xs text-jh-mute"><Word k="tools.latex.the-last-tex-is-saved-on" />{" "}<Link href={`/preparation?company=${encodeURIComponent(app.company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))}`} className="link text-xs"><Word k="tools.latex.preparation" /></Link>.</p>}
    </div>
  );
}

function Output({ tex, stem, cjk, warnings, facts, workbook, uid, app }: { tex: string; stem: string; cjk: boolean; warnings: string[]; facts: FactResult | null; workbook: Workbook | null; uid?: string; app: Application }) {
  // build-cv-latex.mjs / generate-latex.mjs: a blocked document is not written.
  const blocked = facts?.verdict === "block";
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([tex], { type: "application/x-tex;charset=utf-8" }));
    a.download = `${stem}.tex`; a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className="space-y-3">
      {warnings.length > 0 && <ul className="space-y-1 text-xs text-jh-mute">{warnings.map((w) => <li key={w}><Word k="tools.latex.warning" v={{ warning: w }} /></li>)}</ul>}
      {facts && <FactGate result={facts} workbook={workbook} uid={uid} app={app} />}
      {!blocked && <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={download} className="btn-primary btn-sm"><Download className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.latex.download-tex" /></button>
        {/* Overleaf's documented /docs endpoint: the file opens as a new project in your Overleaf account. */}
        <form action="https://www.overleaf.com/docs" method="post" target="_blank">
          <input type="hidden" name="encoded_snip" value={encodeURIComponent(tex)} />
          <input type="hidden" name="snip_name" value={`${stem}.tex`} />
          {cjk && <input type="hidden" name="engine" value="xelatex" />}
          <button type="submit" className="btn-secondary btn-sm"><ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.latex.open-in-overleaf" /></button>
        </form>
        <span className="text-xs text-jh-mute">Open in Overleaf sends this .tex to overleaf.com{cjk ? <>{" "}<Word k="tools.latex.and-sets-the-xelatex-compiler-the" /></> : ""}.</span>
      </div>}
      <pre className="max-h-96 overflow-auto rounded-sm border border-jh-line bg-jh-mist p-3 font-mono text-xs leading-relaxed text-jh-body">{tex}</pre>
    </div>
  );
}

function FromCv({ app, workbook, user, uid, stem }: { app: Application; workbook: Workbook | null; user: User | null; uid?: string; stem: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [built, setBuilt] = useState<(LatexBuild & { cjk: boolean }) | null>(null);
  const hasCv = !!workbook?.["master-cv"]?.cv?.trim();

  async function build() {
    if (!user || !uid || busy) return;
    setBusy(true); setError("");
    try {
      const token = await user.getIdToken();
      const raw = await runMode({ token, mode: "tool", messages: [{ role: "user", content: `Build the LaTeX payload for my CV for this posting.\n${postingContext(app)}${app.factAllowAsk?.length ? `\nAsk-first cv.md entries approved for this application (--allow-ask): ${app.factAllowAsk.join(", ")}.` : ""}` }], context: workbook ?? {}, options: { toolId: "latex" } }, () => {});
      const payload = extractJson(raw);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("The model's answer held no tailored CV. Build again.");
      const cjk = hasCjk(JSON.stringify(payload));
      // upstream: CJK content needs the CJK template (XeTeX); the base pdfLaTeX template can't set it.
      const out = renderLatexCv(payload as Record<string, unknown>, { template: cjk ? "cjk" : "base", format: app.cvPdfFormat ?? "a4" });
      setBuilt({ ...out, cjk });
    } catch (e) { setError(e instanceof Error ? e.message : "The .tex didn't build."); }
    finally { setBusy(false); }
  }

  // build-cv-latex.mjs's structured gate on the payload's records; the .tex is kept on the row once it isn't blocked.
  const facts = useMemo(() => (built && hasCv ? checkCvFacts(built.factSurface, workbook, { label: `${stem}.tex`, voice: { text: built.tex, mode: "latex" }, allowAsk: app.factAllowAsk }) : null), [built, hasCv, workbook, stem, app.factAllowAsk]);
  useKeepTex(uid, app, built?.tex ?? null, facts);

  return (
    <section className="space-y-4">
      <p className="text-sm text-jh-body">Your CV tailored to this posting — keywords reordered and woven in, nothing invented — in a one-column ATS template. {app.cvPdfFormat === "letter" ? <Word k="tools.latex.us-letter" /> : "A4"}<Word k="tools.latex.as-your-cv-pdf" /></p>
      {!hasCv && <p className="text-sm text-jh-red"><Word k="tools.latex.add-your-cv-first" />{" "}<Link href="/cv" className="link text-sm"><Word k="tools.latex.cv" /></Link>.</p>}
      <button type="button" onClick={() => void build()} disabled={busy || !hasCv || !user} className="btn-secondary btn-sm"><FileCode className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? <Word k="tools.latex.tailoring" /> : built ? <Word k="tools.latex.build-again" /> : <Word k="tools.latex.build-the-tex" />}</button>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {built && (
        <>
          <p className="text-xs text-jh-mute"><Word k="tools.latex.roles-bullets-projects-education-skill-lines" v={{ experience: String(built.counts.experience), bullets: String(built.counts.bullets), projects: String(built.counts.projects), education: String(built.counts.education), skills: String(built.counts.skills) }} />{built.cjk ? <>{" "}<Word k="tools.latex.cjk-template-xelatex" /></> : ""}</p>
          <Output tex={built.tex} stem={stem} cjk={built.cjk} warnings={built.warnings} facts={facts} workbook={workbook} uid={uid} app={app} />
        </>
      )}
    </section>
  );
}

function OwnTex({ app, workbook, user, uid, stem }: { app: Application; workbook: Workbook | null; user: User | null; uid?: string; stem: string }) {
  const [source, setSource] = useState<{ name: string; tex: string; manifest: TexManifest } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [out, setOut] = useState<{ tex: string; patched: number } | null>(null);

  async function load(file: File) {
    setError(""); setOut(null);
    if (!/\.tex$/i.test(file.name)) { setError("Choose a .tex file."); return; }
    const tex = await file.text().catch(() => "");
    if (!tex.trim()) { setError("That file is empty."); return; }
    setSource({ name: file.name, tex, manifest: texManifest(file.name, tex) });
  }

  async function tailor() {
    if (!user || !uid || !source || busy) return;
    setBusy(true); setError("");
    try {
      const token = await user.getIdToken();
      const slots = source.manifest.slots.map((s) => ({ id: s.id, kind: s.kind, text: s.text }));
      const raw = await runMode({ token, mode: "tool", messages: [{ role: "user", content: `Tailor my .tex (${source.manifest.family}) for this posting.\n${postingContext(app)}\n\nThe slots (extract manifest):\n\n${JSON.stringify({ slots }, null, 1)}` }], context: workbook ?? {}, options: { toolId: "latex-tex" } }, () => {});
      const j = extractJson(raw) as { patches?: unknown } | null;
      const patches = (Array.isArray(j?.patches) ? j!.patches : []).filter((x): x is { id: string; text: string } => !!x && typeof (x as { id?: unknown }).id === "string" && typeof (x as { text?: unknown }).text === "string");
      if (patches.length === 0) throw new Error("The model proposed no changes. Tailor again.");
      const tex = patchTex(source.name, source.tex, source.manifest.slots, patches);
      setOut({ tex, patched: patches.length });
    } catch (e) { setError(e instanceof Error ? e.message : "The .tex didn't patch."); }
    finally { setBusy(false); }
  }

  // generate-latex.mjs's gate on the patched .tex, with your own .tex counted as a source (latex-tex's --source).
  const hasCv = !!workbook?.["master-cv"]?.cv?.trim();
  const facts = useMemo(() => (out && source && hasCv ? checkCvFacts(out.tex, workbook, { label: `${stem}.tex`, extraSources: { "source.tex": source.tex }, voice: { text: out.tex, mode: "latex" }, allowAsk: app.factAllowAsk }) : null), [out, source, hasCv, workbook, stem, app.factAllowAsk]);
  useKeepTex(uid, app, out?.tex ?? null, facts);

  return (
    <section className="space-y-4">
      <p className="text-sm text-jh-body"><Word k="tools.latex.for-a-cv-you-keep-in" />{" "}<span className="font-mono">\resumeSubheading</span> / <span className="font-mono">\resumeItem</span>{" "}<Word k="tools.latex.jakes-resume-and-its-relatives-and" />{" "}<span className="font-mono">tabularx</span> + <span className="font-mono">itemize</span>.</p>
      <label className="btn-secondary btn-sm inline-flex cursor-pointer"><Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {source ? <Word k="tools.latex.choose-another-tex" /> : <Word k="tools.latex.choose-your-tex" />}
        <input type="file" accept=".tex,text/x-tex" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} />
      </label>
      {source && !source.manifest.supported && <p role="alert" className="text-sm text-jh-red">{source.manifest.error} {source.manifest.hint ? <span className="text-jh-mute">{source.manifest.hint}</span> : null}</p>}
      {source?.manifest.supported && (
        <div className="space-y-3">
          <p className="text-sm text-jh-mute"><span className="font-mono text-jh-ink">{source.name}</span> · layout <span className="font-mono">{source.manifest.family}</span> · {source.manifest.slots.length} editable slot{source.manifest.slots.length === 1 ? "" : "s"}</p>
          <button type="button" onClick={() => void tailor()} disabled={busy || !user} className="btn-secondary btn-sm"><FileCode className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? <Word k="tools.latex.tailoring" /> : out ? <Word k="tools.latex.tailor-again" /> : <Word k="tools.latex.tailor-for-this-posting" />}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {out && (
        <>
          <p className="text-xs text-jh-mute">{out.patched} slot{out.patched === 1 ? "" : "s"} changed.</p>
          <Output tex={out.tex} stem={stem} cjk={hasCjk(out.tex)} warnings={[]} facts={facts} workbook={workbook} uid={uid} app={app} />
        </>
      )}
    </section>
  );
}

/** Keep the last .tex on the row (Preparation lists it) — only once the fact gate doesn't block it. */
function useKeepTex(uid: string | undefined, app: Application, tex: string | null, facts: FactResult | null) {
  const verdict = facts?.verdict ?? null;
  useEffect(() => {
    if (!uid || !tex || verdict === "block" || app.cvTex === tex) return; // no cv.md: upstream skips the gate and writes
    void patchDoc(paths.application(uid, app.id), { cvTex: tex });
  }, [uid, app.id, app.cvTex, tex, verdict]);
}
