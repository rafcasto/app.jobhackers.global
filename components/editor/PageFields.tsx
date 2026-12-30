"use client";

import TextField, { type FieldActions } from "@/components/editor/TextField";
import { keysAt } from "@/lib/text/journey";
import { keysIn, sectionsAt } from "@/lib/text/layout";
import type { TextEntries } from "@/lib/text/registry";
import type { TextMap } from "@/lib/text/types";

export const sectionId = (stop: string, n: number) => `${stop}:${n}`;
/** The section a text sits in, to open it before going there. */
export const sectionOf = (stop: string, key: string) => sectionId(stop, sectionsAt(stop).findIndex((s) => keysIn(s).includes(key)));

/** Every text on one page, in sections, all open for editing at once. */
export default function PageFields({ stop, path, typed, entries, liveOf, valueOf, clashes, active, busy, turned, onTurn, actions, words }: {
  stop: string; path: string; typed: Readonly<Record<string, string>>; entries: TextEntries; liveOf: (key: string) => string; valueOf: (key: string) => string;
  clashes: ReadonlySet<string>; active: string | null; busy: boolean;
  /** Sections opened or closed by hand, by id; the rest are as the layout starts them. */
  turned: Readonly<Record<string, boolean>>; onTurn: (id: string, open: boolean) => void; actions: FieldActions; words: TextMap;
}) {
  const names = path.split(" › ");
  const field = (k: string) => <TextField key={k} k={k} typed={typed[k]} entry={entries[k]} live={liveOf(k)} clash={clashes.has(k)} active={active === k} busy={busy} actions={actions} words={active === k ? words : undefined} stop={stop} />;
  // Enter goes to the next field: a text is one line, so there is nothing else for it to do.
  function onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target instanceof HTMLTextAreaElement)) return;
    e.preventDefault();
    const fields = [...e.currentTarget.querySelectorAll<HTMLTextAreaElement>("textarea[data-text-field]")].filter((f) => f.offsetParent);
    fields[fields.indexOf(e.target) + 1]?.focus();
  }
  return (
    <div className="space-y-6" onKeyDown={onKeyDown}>
      <div>
        {names.length > 1 && <p className="text-xs text-jh-mute">{names.slice(0, -1).join(" › ")}</p>}
        <h2 className="text-lg">{names.at(-1)}</h2>
        <p className="mt-1 text-sm text-jh-mute">{keysAt(stop).length} texts. Change as many as you like, then publish them together. Enter goes to the next one.</p>
      </div>
      {sectionsAt(stop).map((s, n) => {
        const id = sectionId(stop, n), open = turned[id] ?? !s.folded, keys = keysIn(s), waiting = keys.filter((k) => typed[k] !== undefined || entries[k]?.draft !== undefined).length;
        return (
          <section key={id} aria-label={s.name} className="border-t border-jh-line pt-2">
            <h3>
              <button type="button" aria-expanded={open} onClick={() => onTurn(id, !open)} className="flex min-h-[44px] w-full items-center gap-2 text-left font-display text-base font-semibold text-jh-ink">
                <span className={`text-jh-mute transition-transform duration-200 ease-out ${open ? "rotate-90" : ""}`} aria-hidden>›</span>
                <span className="min-w-0 flex-1">{s.name} <span className="font-body text-xs font-normal text-jh-mute">{keys.length}</span></span>
                {waiting > 0 && <span className="pill-neutral shrink-0 !py-0.5">{waiting} not published</span>}
              </button>
            </h3>
            {open && (
              <div className="space-y-4 pb-4 pt-2">
                {s.items.map((i) => (!i.line ? field(i.key) : (
                  <div key={i.key} className="space-y-3 border-l-2 border-jh-line-2 pl-4">
                    <div>
                      <p className="text-xs text-jh-mute">One sentence, in pieces</p>
                      <p className="break-words text-sm text-jh-ink">{i.line.map((p, at) => (p[0] === "=" ? <span key={at} className="text-jh-mute">{p.slice(1)}</span> : <span key={at} className={active === p ? "rounded-xs bg-jh-red-tint" : undefined}>{valueOf(p)}</span>))}</p>
                    </div>
                    {i.keys.map(field)}
                  </div>
                )))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
