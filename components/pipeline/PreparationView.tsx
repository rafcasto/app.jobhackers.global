"use client";

import { Children, isValidElement, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronRight, Download, FileText, FileType, Folder, FolderOpen, PanelLeftClose, PanelLeftOpen, Plus, Trash2 } from "lucide-react";
import { paths, replaceDoc, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Workbook } from "@/lib/pipeline/types";
import { preparationFiles, printedPayload, type PrepFile } from "@/lib/pipeline/documents";
import { renderPdf } from "@/lib/pipeline/pdfClient";
import { renderCvHtml } from "@/lib/pdf/cvHtml";
import { MAX_TASK_TEXT, countDone, matchesCompany, normalizeProgress, parseTaskItems, pickForCompany, tickKey } from "@/lib/pipeline/careerops/web/prep.mjs";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

type Task = { id: string; text: string; done: boolean };
type Progress = { ticks: Record<string, boolean>; tasks: Record<string, Task[]> };
type TNode = { name: string; path: string; children: Map<string, TNode>; file?: PrepFile };

const plain = (n: ReactNode): string =>
  Children.toArray(n).map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement(c) ? plain((c.props as { children?: ReactNode }).children) : "")).join("");

function buildTree(files: PrepFile[]): TNode {
  const root: TNode = { name: "", path: "", children: new Map() };
  for (const f of files) {
    let n = root;
    f.path.split("/").forEach((part, i, a) => {
      const p = a.slice(0, i + 1).join("/");
      if (!n.children.has(part)) n.children.set(part, { name: part, path: p, children: new Map() });
      n = n.children.get(part)!;
      if (i === a.length - 1) n.file = f;
    });
  }
  return root;
}
const latest = (n: TNode): number => (n.file ? n.file.mtime : Math.max(0, ...[...n.children.values()].map(latest)));
// upstream: folders first (newest activity first), then files by name
const sorted = (n: TNode) => [...n.children.values()].sort((a, b) => (!!a.file === !!b.file ? (a.file ? a.name.localeCompare(b.name) : latest(b) - latest(a)) : a.file ? 1 : -1));

function Row({ n, depth, sel, onSel }: { n: TNode; depth: number; sel: string | null; onSel: (p: string) => void }) {
  const [open, setOpen] = useState(!!sel && sel.startsWith(n.path + "/"));
  const pad = { paddingLeft: 8 + depth * 14 };
  if (n.file) {
    const Icon = n.file.kind === "pdf" ? FileType : FileText;
    return (
      <button type="button" onClick={() => onSel(n.path)} style={pad} title={n.path}
        className={`flex w-full items-center gap-1.5 rounded py-1 pr-2 text-left text-sm hover:bg-jh-mist ${sel === n.path ? "bg-jh-mist font-medium text-jh-ink" : "text-jh-body"}`}>
        <Icon className="h-4 w-4 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
        <span className="truncate">{n.name}</span>
      </button>
    );
  }
  const Icon = open ? FolderOpen : Folder;
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} style={pad} aria-expanded={open} className="flex w-full items-center gap-1.5 rounded py-1 pr-2 text-left text-sm text-jh-body hover:bg-jh-mist">
        <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-jh-mute transition-transform ${open ? "rotate-90" : ""}`} strokeWidth={1.5} aria-hidden />
        <Icon className="h-4 w-4 shrink-0 text-jh-ink" strokeWidth={1.5} aria-hidden />
        <span className="truncate">{n.name}</span>
      </button>
      {open && sorted(n).map((c) => <Row key={c.path} n={c} depth={depth + 1} sel={sel} onSel={onSel} />)}
    </div>
  );
}

// career-ops' web Preparation page (/output, components/output-viewer.tsx; prep.mjs vendored verbatim): every draft
// saved on your applications as the file career-ops writes — output/<company>/<role>/interview-prep.md, evaluation.md,
// the cover letter, the CV PDF… — in a tree, a viewer whose Markdown checklists you can tick, and "My prep tasks" per
// company. Ticks and tasks are saved apart from the drafts (career-ops' data/prep-progress.json), so ticking a box
// never rewrites a draft. ?company=<slug> opens that company's most useful file: its interview prep, then its evaluation.
export default function PreparationView({ company: requested }: { company: string | null }) {
  const tx = useText(RECORDS_TEXT);
  const p = usePipeline();
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const saved = useLiveDoc<Record<string, unknown>>(p.uid ? paths.prepProgress(p.uid) : null);
  const files = useMemo(() => preparationFiles(p.applications), [p.applications]);
  const tree = useMemo(() => buildTree(files), [files]);
  const [picked, setPicked] = useState<string | null>(null);
  const [showTree, setShowTree] = useState(true);
  const [newTask, setNewTask] = useState("");
  const [busy, setBusy] = useState(false);
  const [progError, setProgError] = useState("");
  const [rendering, setRendering] = useState(false);
  const pending = useRef<Progress | null>(null); // the newest state while a write is in flight

  const fromLink = requested ? pickForCompany(files.map((f) => f.path), requested) : null;
  const sel = picked ?? fromLink;
  const file = files.find((f) => f.path === sel) ?? null;
  const missing = requested && !fromLink && !p.loading ? requested : "";
  const parts = sel?.split("/") ?? [];
  const company = parts[0] === "output" && parts.length > 2 ? parts[1] : requested && sel && matchesCompany(sel, requested) ? requested : null;

  const prog = normalizeProgress(saved.data ?? {}) as Progress;
  const canEdit = !!p.uid && !saved.loading;
  const mutate = (fn: (cur: Progress) => Progress): Promise<boolean> => {
    if (!p.uid || !canEdit) return Promise.resolve(false);
    const next = fn(pending.current ?? prog);
    pending.current = next;
    return replaceDoc(paths.prepProgress(p.uid), next).then(
      () => { setProgError(""); if (pending.current === next) pending.current = null; return true; },
      () => { setProgError("Could not save your progress."); if (pending.current === next) pending.current = null; return false; },
    );
  };
  const isDone = (f: string, t: string, mark: boolean) => prog.ticks[tickKey(f, t)] ?? mark;
  const toggleTick = (f: string, t: string, to: boolean) => mutate((cur) => ({ ...cur, ticks: { ...cur.ticks, [tickKey(f, t)]: to } }));
  const own = company && Object.hasOwn(prog.tasks, company) ? prog.tasks[company] : null;
  const myTasks = Array.isArray(own) ? own : [];
  const setTasks = (list: Task[]) => (company ? mutate((cur) => ({ ...cur, tasks: { ...cur.tasks, [company]: list } })) : Promise.resolve(false));
  const text = file?.text ?? "";
  const items = parseTaskItems(text);
  const itemsDone = sel ? countDone(sel, items, prog.ticks) : 0;

  const app = file ? p.applications.find((a) => a.id === file.appId) ?? null : null;
  const cvHtml = (() => {
    if (file?.kind !== "pdf" || !app) return null;
    const payload = printedPayload(app, workbook?.["master-cv"]?.cv ?? "");
    try { return payload ? renderCvHtml(payload, { format: app.cvPdfFormat ?? "a4" }).html : null; } catch { return null; }
  })();

  async function download() {
    if (!file || !sel) return;
    const name = sel.split("/").pop()!;
    let blob: Blob;
    if (file.kind === "md") blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    else if (file.kind === "text") blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    else {
      const payload = app ? printedPayload(app, workbook?.["master-cv"]?.cv ?? "") : null;
      if (!payload || !p.user || !app) return;
      setRendering(true);
      try { blob = await renderPdf(p.user, payload, app.cvPdfFormat ?? "a4", name); }
      catch (e) { setProgError(e instanceof Error ? e.message : "The PDF didn't render."); return; }
      finally { setRendering(false); }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    const t = newTask.trim();
    if (!t || !company || busy) return;
    setBusy(true);
    const id = crypto.randomUUID().slice(0, 40);
    const ok = await setTasks([...myTasks, { id, text: t, done: false }]).finally(() => setBusy(false));
    if (ok) setNewTask((cur) => (cur.trim() === t ? "" : cur)); // the box clears only once the save worked
  }

  return (
    <div className="space-y-4">
      <header>
        <span className="eyebrow">{tx("records.preparation.artefacts")}</span>
        <h1 className="mt-1 text-3xl">{tx("records.preparation.preparation")}</h1>
        <p className="mt-1 text-jh-mute">{tx("records.preparation.everything-you-generated-cvs-letters-prep")}</p>
        <p className="mt-1 text-sm text-jh-mute">{tx("records.preparation.preparation-every-draft-saved-on-your")}</p>
      </header>
      <div className="flex min-h-[32rem] flex-col gap-4 md:h-[calc(100vh-12rem)] md:flex-row">
        {showTree && (
          <div className="flex shrink-0 flex-col gap-3 overflow-y-auto md:w-72">
            <div className="rounded-sm border border-jh-line p-2">
              {sorted(tree).map((n) => <Row key={n.path} n={n} depth={0} sel={sel} onSel={setPicked} />)}
              {!files.length && !p.loading && <p className="p-2 text-sm text-jh-mute">{tx("records.preparation.no-preparation-files-yet-evaluate-a")}</p>}
            </div>
            {company && (
              <div className="rounded-sm border border-jh-line p-2">
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-jh-mute">{tx("records.preparation.my-prep-tasks")}{" "}{company}</p>
                {myTasks.map((t) => (
                  <label key={t.id} className="group flex items-start gap-2 py-0.5 text-sm">
                    <input type="checkbox" checked={t.done} disabled={!canEdit} className="mt-1"
                      onChange={(e) => void setTasks(myTasks.map((x) => (x.id === t.id ? { ...x, done: e.target.checked } : x)))} />
                    <span className={`flex-1 ${t.done ? "text-jh-mute line-through" : "text-jh-body"}`}>{t.text}</span>
                    <button type="button" onClick={() => void setTasks(myTasks.filter((x) => x.id !== t.id))} className="text-jh-mute opacity-0 hover:text-jh-ink focus:opacity-100 group-hover:opacity-100" title={tx("records.preparation.remove")} aria-label={`Remove task ${t.text}`}>
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
                    </button>
                  </label>
                ))}
                {!!myTasks.length && <p className="mt-1 text-xs text-jh-mute">{tx("records.preparation.done", { count: String(myTasks.filter((t) => t.done).length), count2: String(myTasks.length) })}</p>}
                <form className="mt-1 flex gap-1" onSubmit={addTask}>
                  <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder={tx("records.preparation.add-a-task")} aria-label="New prep task" maxLength={MAX_TASK_TEXT} disabled={!canEdit || busy}
                    className="field min-w-0 flex-1 py-1 text-xs" />
                  <button type="submit" className="rounded-sm border border-jh-line px-1.5 text-jh-mute hover:text-jh-ink" title={tx("records.preparation.add")} aria-label="Add task" disabled={!canEdit || busy}><Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></button>
                </form>
              </div>
            )}
            {progError && <p role="alert" className="text-xs text-jh-red">{progError}</p>}
          </div>
        )}
        <div className="flex min-h-[24rem] min-w-0 flex-1 flex-col overflow-hidden rounded-sm border border-jh-line">
          <div className="flex items-center justify-between gap-2 border-b border-jh-line px-3 py-1.5 text-xs text-jh-mute">
            <button type="button" onClick={() => setShowTree(!showTree)} title={showTree ? tx("records.preparation.hide-file-list") : tx("records.preparation.show-file-list")} aria-label={showTree ? "Hide file list" : "Show file list"} className="hover:text-jh-ink">
              {showTree ? <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} aria-hidden /> : <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden />}
            </button>
            <span className="min-w-0 flex-1 truncate font-mono">{sel}</span>
            {file?.kind === "md" && items.length > 0 && <span className="rounded-full border border-jh-line bg-jh-mist px-2 py-0.5 text-jh-ink">{tx("records.preparation.checklist")}{" "}{itemsDone}/{items.length}</span>}
            {file && (
              <button type="button" onClick={() => void download()} disabled={rendering} className="flex items-center gap-1 hover:text-jh-ink">
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{rendering ? tx("records.preparation.rendering") : tx("records.preparation.download")}
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!file ? (
              <p className="p-4 text-sm text-jh-mute">{missing ? tx("records.preparation.no-preparation-files-found-for-generate", { missing }) : tx("records.preparation.open-a-folder-and-pick-a")}</p>
            ) : file.kind === "text" ? (
              <pre className="whitespace-pre-wrap p-4 font-mono text-xs text-jh-body">{text}</pre>
            ) : file.kind === "pdf" ? (
              cvHtml ? <iframe srcDoc={cvHtml} title={sel ?? tx("records.preparation.cv")} sandbox="" className="h-full min-h-[24rem] w-full bg-white" /> : <p className="p-4 text-sm text-jh-mute">{tx("records.preparation.this-cv-could-not-be-rendered")}</p>
            ) : (
              <div className="prose prose-sm max-w-none p-6 text-jh-body prose-headings:font-display prose-headings:text-jh-ink prose-strong:text-jh-ink">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                  img: () => null,
                  li: ({ node, className, children, ...rest }) => {
                    void node;
                    if (!String(className ?? "").includes("task-list-item")) return <li className={className} {...rest}>{children}</li>;
                    const kids = Children.toArray(children);
                    const box = kids.find((c) => isValidElement(c) && (c.props as { type?: string }).type === "checkbox") as ReactElement<{ checked?: boolean }> | undefined;
                    const body = kids.filter((c) => c !== box);
                    const t = plain(body);
                    const done = isDone(sel!, t, !!box?.props.checked);
                    return (
                      <li className={`${className} -ml-5 list-none`} {...rest}>
                        <input type="checkbox" checked={done} disabled={!canEdit} onChange={(e) => void toggleTick(sel!, t, e.target.checked)} className="mr-2" aria-label={t} />
                        <span className={done ? "text-jh-mute line-through" : ""}>{body}</span>
                      </li>
                    );
                  },
                }}>{text}</ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
