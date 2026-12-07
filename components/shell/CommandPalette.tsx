"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { paletteItems, rankPalette } from "@/lib/shell/careerops/command-palette.mjs";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import { STATE_LABEL } from "@/lib/pipeline/stages";

const LIMIT = 50;
const noSubscribe = () => () => {};
type Page = { href: string; label: string };
type Item = { id: string; kind: "page" | "application"; label: string; detail: string; tag: string; href: string; search: string };

// career-ops' web command palette (components/command-palette.tsx; paletteItems / rankPalette and the company label,
// vendored verbatim): ⌘K / Ctrl K, or the Search row, jumps to a page, a company, a role or a #number. Your
// applications are read only while the palette is open.
export default function CommandPalette({ pages }: { pages: Page[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const canPortal = useSyncExternalStore(noSubscribe, () => true, () => false);
  const shortcut = useSyncExternalStore(noSubscribe, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"), () => "");

  function show() { setOpen(true); dialogRef.current?.showModal(); }
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (dialogRef.current?.open) dialogRef.current.close();
      else { setOpen(true); dialogRef.current?.showModal(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button type="button" onClick={show} aria-label="Search" aria-keyshortcuts="Control+K Meta+K"
        className="flex w-full items-center gap-3 rounded-sm border border-jh-line px-3 py-2 text-sm text-jh-mute transition-colors hover:bg-jh-mist hover:text-jh-ink">
        <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Search
        {shortcut && <kbd className="ml-auto rounded border border-jh-line px-1.5 py-0.5 font-mono text-[10px] text-jh-mute">{shortcut}</kbd>}
      </button>
      {canPortal && createPortal(
        <dialog ref={dialogRef} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
          className="mx-auto mt-[12vh] w-[36rem] max-w-[calc(100vw-2rem)] rounded-md border border-jh-line bg-white p-0 text-jh-ink shadow-xl backdrop:bg-black/40">
          {open && <Results pages={pages} onChoose={() => dialogRef.current?.close()} />}
        </dialog>,
        document.body,
      )}
    </>
  );
}

function Results({ pages, onChoose }: { pages: Page[]; onChoose: () => void }) {
  const router = useRouter();
  const { applications, loading } = usePipeline();
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const items = useMemo<Item[]>(() => {
    // upstream keys an application by its tracker number; here the row id carries the link, the report number the tag.
    const raw = paletteItems(pages, applications.map((a) => ({
      n: typeof a.reportNum === "number" ? String(a.reportNum) : "", company: a.company, via: a.summary?.via ?? "", role: a.role,
      status: STATE_LABEL[a.state], score: typeof a.score === "number" ? a.score.toFixed(1) : "",
    }))) as Item[];
    return raw.map((it, i) => {
      if (it.kind === "page") return it;
      const a = applications[i - pages.length];
      return { ...it, id: `application:${a.id}`, href: appHref(a.id), tag: typeof a.reportNum === "number" ? it.tag : "" };
    });
  }, [pages, applications]);
  const results = rankPalette(items, query, LIMIT) as Item[];
  const current = Math.min(active, results.length - 1);

  function choose(href: string) { onChoose(); router.push(href); }
  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [active, query]);

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (event.key === "Enter") { event.preventDefault(); choose(results[current].href); }
  }
  const optionId = (index: number) => `${listId}-${index}`;

  return (
    <>
      <div className="flex items-center gap-3 border-b border-jh-line px-4">
        <Search className="h-4 w-4 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />
        <input role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={results.length ? optionId(current) : undefined}
          aria-label="Jump to a page or application" placeholder="Jump to a page, company, role or #number" autoComplete="off" spellCheck={false} autoFocus
          value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onInputKeyDown}
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-jh-mute" />
      </div>
      <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[min(60vh,24rem)] overflow-y-auto p-1.5">
        {results.map((item, index) => (
          <li key={item.id} id={optionId(index)} role="option" aria-selected={index === current} onMouseMove={() => setActive(index)} onClick={() => choose(item.href)}
            className={`flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-sm ${index === current ? "bg-jh-mist text-jh-ink" : "text-jh-body"}`}>
            <span className="shrink-0">{item.label}</span>
            {item.detail && <span className="truncate text-xs text-jh-mute">{item.detail}</span>}
            <span className="ml-auto shrink-0 font-mono text-[10px] text-jh-mute">{item.tag}</span>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p className="px-4 pb-4 pt-1 text-sm text-jh-mute">No page or application matches {`"${query.trim()}"`}</p>}
      {loading && applications.length === 0 && <p className="px-4 pb-3 text-xs text-jh-mute">Loading applications</p>}
    </>
  );
}
