"use client";

import { useMemo, useState, type DragEvent } from "react";
import Link from "next/link";
import type { Application } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { STATE_DESCRIPTION, STATE_LABEL, type ApplicationState, type ExitState } from "@/lib/pipeline/stages";
import { BOARD_COLUMNS, BOARD_COLUMN_LABEL, BOARD_EXITS, boardColumnOf, columnState, type BoardColumn } from "@/lib/pipeline/market";
import { useLocalPref } from "@/lib/pipeline/localPref";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { Mono, ScoreMark } from "./shared";
import MarketTag, { marketStripe } from "./MarketTag";

const EMPTY: Record<BoardColumn, string> = {
  evaluated: STATE_DESCRIPTION.evaluated, applied: STATE_DESCRIPTION.applied, responded: STATE_DESCRIPTION.responded,
  assessment: STATE_DESCRIPTION.assessment, interview: STATE_DESCRIPTION.interview, offer: "Offers land here", hired: STATE_DESCRIPTION.hired,
  closed: "Rejected, Discarded and SKIP land here",
};
/** Which flow section feeds each column — a caption only; columns, order and drag are unchanged. */
const FED_BY: Record<BoardColumn, string> = {
  evaluated: "Find jobs", applied: "Apply", responded: "Meet & convince", assessment: "Meet & convince", interview: "Meet & convince",
  offer: "Close the deal", hired: "Close the deal", closed: "Exits",
};
const COLLAPSED_KEY = "jh:pipeline-board-collapsed";
const parseCollapsed = (raw: string | null): BoardColumn[] => { try { const v = JSON.parse(raw ?? "[]"); return Array.isArray(v) ? v.filter((x) => (BOARD_COLUMNS as string[]).includes(x)) : []; } catch { return []; } };

// The Pipeline as a board: one column per career-ops stage after the inbox (Evaluated → Hired), then Closed for the
// exits. Dragging a card sets its status the same way the list's "Set status…" does; a drop on Closed asks which exit.
// Every column folds to a thin strip with its count. Cards keep the row's link, so a click still opens the application.
export default function PipelineBoard({ rows, onMove }: { rows: Application[]; onMove: (app: Application, state: ApplicationState) => Promise<void> }) {
  const [collapsed, setCollapsed] = useLocalPref<BoardColumn[]>(COLLAPSED_KEY, parseCollapsed, (v) => JSON.stringify(v));
  const [over, setOver] = useState<BoardColumn | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [exitFor, setExitFor] = useState<Application | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const byColumn = useMemo(() => {
    const m = new Map<BoardColumn, Application[]>(BOARD_COLUMNS.map((c) => [c, []]));
    for (const a of rows) { const c = boardColumnOf(a.state); if (c) m.get(c)!.push(a); }
    return m;
  }, [rows]);

  const isCollapsed = (c: BoardColumn) => collapsed.includes(c) && !(c === "closed" && exitFor);
  const toggle = (c: BoardColumn) => setCollapsed(collapsed.includes(c) ? collapsed.filter((x) => x !== c) : [...collapsed, c]);
  const anyOpen = BOARD_COLUMNS.some((c) => !collapsed.includes(c));

  async function move(app: Application, state: ApplicationState) {
    setBusy(app.id); setNote(null);
    try { await onMove(app, state); setNote(`${app.company} → ${STATE_LABEL[state]}.`); }
    catch { setNote(`${app.company} wasn't saved. Try again.`); }
    finally { setBusy(null); }
  }

  function onDrop(e: DragEvent, c: BoardColumn) {
    e.preventDefault(); setOver(null);
    const app = rows.find((a) => a.id === e.dataTransfer.getData("text/plain"));
    setDragId(null);
    if (!app || boardColumnOf(app.state) === c) return;
    if (c === "closed") { setExitFor(app); return; }
    void move(app, columnState(c));
  }
  const dropProps = (c: BoardColumn) => ({
    onDragOver: (e: DragEvent) => { if (dragId) { e.preventDefault(); setOver(c); } },
    onDragLeave: () => setOver((o) => (o === c ? null : o)),
    onDrop: (e: DragEvent) => onDrop(e, c),
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-4 text-sm">
        <button type="button" className="quiet" onClick={() => setCollapsed(BOARD_COLUMNS.filter((c) => (byColumn.get(c) ?? []).length === 0))}>Collapse empty</button>
        <button type="button" className="quiet" onClick={() => setCollapsed(anyOpen ? [...BOARD_COLUMNS] : [])}>{anyOpen ? "Collapse all" : "Expand all"}</button>
      </div>
      {note && <p className="text-sm text-jh-mute" role="status">{note}</p>}

      <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 md:mx-0 md:px-0" aria-label="Pipeline board">
        {BOARD_COLUMNS.map((c) => {
          const cards = byColumn.get(c) ?? [];
          const label = BOARD_COLUMN_LABEL[c];
          const exit = c === "closed";
          const ring = over === c ? "outline-dashed outline-2 -outline-offset-2 outline-jh-line-2 bg-jh-line/50" : "";
          if (isCollapsed(c)) return (
            <button key={c} type="button" onClick={() => toggle(c)} aria-expanded={false} aria-label={`Show ${label}, ${cards.length}`} {...dropProps(c)}
              className={`flex w-11 shrink-0 snap-start flex-col items-center rounded-md py-3 transition-colors duration-200 ease-out hover:bg-jh-line/60 ${exit ? "border border-dashed border-jh-line-2 bg-white" : "bg-jh-mist"} ${ring}`}>
              <span className="font-display text-label font-semibold text-jh-mute [writing-mode:vertical-rl]">{label} <Mono>{cards.length}</Mono></span>
            </button>
          );
          return (
            <section key={c} aria-label={`${label}, ${cards.length}`} {...dropProps(c)}
              className={`flex min-h-[22rem] w-[78vw] shrink-0 snap-start flex-col gap-2 rounded-md p-2 transition-colors duration-200 ease-out sm:w-48 lg:w-auto lg:min-w-[10.5rem] lg:flex-1 ${exit ? "border border-dashed border-jh-line-2 bg-white" : "bg-jh-mist"} ${ring}`}>
              <header className="flex items-baseline justify-between gap-2 px-1 pb-1">
                <h3 className="font-display text-label font-semibold text-jh-ink">{label} <span className="block text-xs font-normal text-jh-mute">{FED_BY[c]}</span></h3>
                <span className="flex items-baseline gap-2"><Mono className="text-xs text-jh-mute">{cards.length}</Mono>
                  <button type="button" onClick={() => toggle(c)} aria-expanded aria-label={`Collapse ${label}`} className="text-xs text-jh-mute hover:text-jh-ink">Hide</button></span>
              </header>

              {exit && exitFor && (
                <div className="rounded-sm border border-jh-line-2 bg-white p-3 shadow-jh-2" role="group" aria-label={`Close ${exitFor.company}`}>
                  <p className="font-display text-label font-semibold text-jh-ink">Why is {exitFor.company} closed?</p>
                  {BOARD_EXITS.map((s: ExitState) => (
                    <button key={s} type="button" disabled={busy === exitFor.id} onClick={() => { const a = exitFor; setExitFor(null); void move(a, s); }}
                      className="mt-2 block w-full rounded-sm border border-jh-line bg-white px-3 py-2 text-left hover:bg-jh-mist disabled:opacity-60">
                      <span className="block font-display text-label font-semibold text-jh-ink">{STATE_LABEL[s]}</span>
                      <span className="block text-xs text-jh-mute">{STATE_DESCRIPTION[s]}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => setExitFor(null)} className="quiet mt-2 text-xs">Cancel</button>
                </div>
              )}

              {cards.length === 0 ? <p className="rounded-sm border border-dashed border-jh-line-2 px-2 py-4 text-center text-xs text-jh-mute">{EMPTY[c]}</p>
                : cards.map((a) => {
                  const showState = exit || (c === "evaluated" && a.state !== "evaluated");
                  return (
                    <Link key={a.id} href={appHref(a.id)} draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", a.id); e.dataTransfer.effectAllowed = "move"; setDragId(a.id); }}
                      onDragEnd={() => { setDragId(null); setOver(null); }}
                      title="Drag to change status · click to open"
                      className={`block cursor-grab rounded-sm border border-jh-line border-l-4 ${marketStripe(a)} bg-white p-3 shadow-sm transition-[box-shadow,opacity] duration-200 ease-out hover:shadow-jh-2 ${dragId === a.id || busy === a.id ? "opacity-50" : ""} ${exit ? "bg-jh-paper" : ""}`}>
                      <span className="flex min-w-0 items-center gap-2 font-display text-sm font-semibold text-jh-ink"><CompanyLogo name={a.company} size={16} /><span className="truncate">{a.company}</span></span>
                      <span className="mt-0.5 block text-sm leading-snug text-jh-body">{a.role}</span>
                      <span className="mt-2 flex min-w-0 items-center justify-between gap-2"><MarketTag app={a} />{typeof a.score === "number" && <ScoreMark score={a.score} />}</span>
                      {showState && <span className="mt-2 inline-block rounded-pill bg-jh-mist px-2 py-0.5 text-xs text-jh-ink">{STATE_LABEL[a.state]}</span>}
                    </Link>
                  );
                })}
            </section>
          );
        })}
      </div>
      <p className="text-xs text-jh-mute">Drag a card to change its status. A drop on Closed asks why. On a phone, open the card and change the status there.</p>
    </div>
  );
}
