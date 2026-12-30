"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import TextField, { type FieldActions } from "@/components/editor/TextField";
import { groupTabs } from "@/components/shell/DesktopChrome";
import { NAV, sidebarItems, tabItems } from "@/lib/nav";
import { pathTo, stopsOf } from "@/lib/text/journey";
import { groupKey, phoneKey, rowKey, tabKey } from "@/lib/text/keys";
import { kindOf } from "@/lib/text/layout";
import { followersOf, isPhone, mentionsOf, placesOf } from "@/lib/text/menuPlaces";
import { ALL_TEXT, type TextEntries } from "@/lib/text/registry";
import { parseText, type Say } from "@/lib/text/types";

interface Props {
  /** The name being changed, or null. */
  active: string | null; onSelect: (key: string) => void;
  typed: Readonly<Record<string, string>>; entries: TextEntries; clashes: ReadonlySet<string>; busy: boolean;
  liveOf: (key: string) => string; valueOf: (key: string) => string; say: Say;
  actions: FieldActions; onOpen: (key: string) => void;
}
const FIRST_MENTIONS = 6;

/** The member's menu, drawn from the same list as the real one. Click a name to change it where it stands; beside it,
 *  the other places that name shows. Names only: order and links are lib/nav.ts's. */
export default function MenuEditor({ active, onSelect, typed, entries, clashes, busy, liveOf, valueOf, say, actions, onOpen }: Props) {
  // Which places follow the open name. Worked out when it is opened, then only by the ticks: while typing, a name can
  // match another place's by chance.
  const [follow, setFollow] = useState<{ key: string | null; keys: readonly string[] }>({ key: null, keys: [] });
  if (follow.key !== active) setFollow({ key: active, keys: active ? followersOf(active, valueOf) : [] });
  const [field, setField] = useState<string | null>(null);
  const [allMentions, setAllMentions] = useState<string | null>(null);
  const inPlace = useRef<HTMLInputElement>(null), panel = useRef<HTMLElement>(null), clicked = useRef(false);
  useEffect(() => { if (clicked.current) { clicked.current = false; inPlace.current?.focus(); inPlace.current?.select(); inPlace.current?.scrollIntoView({ block: "nearest" }); } }, [active]);

  const put = (key: string, value: string | undefined) => actions.type(key, value === (entries[key]?.draft ?? liveOf(key)) ? undefined : value);
  /** Undefined takes every place back to what is saved. */
  const rename = (key: string, value: string | undefined) => { for (const k of [key, ...follow.keys]) put(k, value); };
  const problemOf = (key: string) => { const p = parseText(ALL_TEXT[key], valueOf(key)); return "problem" in p ? p.problem : null; };
  function tick(place: string, on: boolean) {
    if (!active) return;
    setFollow((f) => ({ ...f, keys: on ? [...f.keys, place] : f.keys.filter((k) => k !== place) }));
    put(place, on ? valueOf(active) : undefined);
  }

  const name = (key: string, look: string, icon?: React.ReactNode) => (active === key ? (
    <input ref={inPlace} value={valueOf(key)} onChange={(e) => rename(key, e.target.value)} aria-label={`${ALL_TEXT[key].where}: ${ALL_TEXT[key].original}`} aria-invalid={!!problemOf(key)}
      className={`${look} min-w-0 scroll-mb-52 scroll-mt-6 !bg-white !text-jh-ink outline-none ring-2 ring-jh-red`} />
  ) : (
    <button type="button" onClick={() => { clicked.current = true; onSelect(key); }} title="Rename" className={`${look} cursor-text break-words ring-jh-line-2 hover:ring-1`}>
      {icon}{valueOf(key)}{(typed[key] !== undefined || entries[key]?.draft !== undefined) && <span className="ml-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-pill bg-jh-warn-dot align-middle"><span className="sr-only"> not published</span></span>}
    </button>
  ));
  const row = "block min-h-[36px] w-full rounded-sm px-2 py-1 text-left font-display text-sm font-medium text-jh-body lg:min-h-[32px]";
  const heading = "mt-3 block min-h-[32px] w-full rounded-sm px-2 py-1 text-left font-display text-[10px] font-semibold uppercase tracking-[0.08em] text-jh-mute lg:min-h-[24px]";
  const tab = "min-h-[36px] rounded-xs px-3 py-1.5 text-left font-display text-sm font-semibold text-jh-mute [field-sizing:content]";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <div>
          <p className="text-xs text-jh-mute">Anywhere</p>
          <h2 className="text-lg">Menu</h2>
          <p className="mt-1 text-sm text-jh-mute">This is the menu members see. Click a name and type. The order and the links stay as they are.</p>
        </div>
        {active && <button type="button" className="quiet min-h-[44px] lg:hidden" onClick={() => panel.current?.scrollIntoView({ block: "start" })}>Where “{valueOf(active)}” shows ↓</button>}
        <section aria-label="Sidebar" className="max-w-[260px] rounded-md border border-jh-line bg-white px-3 py-4">
          {name("menu.add-job", "mb-3 block min-h-[36px] w-full rounded-sm bg-jh-ink px-3 py-1.5 text-center font-display text-xs font-semibold text-white", <Plus className="mr-1.5 inline h-4 w-4" strokeWidth={2} aria-hidden />)}
          {groupTabs(sidebarItems("")).map(({ group, items }, i) => (
            <div key={group ?? i}>{group && name(groupKey(group), heading)}{items.map((r) => <div key={r.key}>{name(rowKey(r.key), row)}</div>)}</div>
          ))}
          <div className="mt-4 border-t border-jh-line pt-3">{name("menu.settings", row)}{name("menu.sign-out", row)}</div>
        </section>
        <section aria-label="Tabs above the pages" className="space-y-3">
          <h3 className="text-sm">Tabs above the pages</h3>
          {NAV.filter((s) => s.tabs).map((s) => (
            <div key={s.key} className="space-y-1">
              <p className="text-xs text-jh-mute">{valueOf(rowKey(s.key))}</p>
              <div className="inline-flex max-w-full flex-wrap rounded-sm bg-jh-mist p-1">{s.tabs!.map((t) => <div key={t.key} className="min-w-0">{name(tabKey(t.key), tab)}</div>)}</div>
            </div>
          ))}
        </section>
        <section aria-label="Phone, bottom bar" className="space-y-2">
          <h3 className="text-sm">Phone, bottom bar</h3>
          <div className="grid max-w-[390px] grid-cols-5 rounded-md border border-jh-line bg-white px-1 py-2">
            {tabItems("").map(({ key, icon: Icon }) => (
              <div key={key} className="min-w-0 text-center text-jh-mute"><Icon className="mx-auto h-5 w-5" strokeWidth={1.5} aria-hidden />{name(phoneKey(key), "block min-h-[36px] w-full rounded-sm px-0.5 py-1 text-center font-display text-xs font-semibold text-jh-mute")}</div>
            ))}
          </div>
        </section>
      </div>

      <aside ref={panel} aria-label="Where this name shows" className="card min-w-0 scroll-mt-6 space-y-5 p-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
        {active ? open(active) : <p className="text-sm text-jh-mute">Click a name in the menu. The other places it shows are listed here, so they can change with it.</p>}
      </aside>
    </div>
  );

  function open(key: string) {
    const { own, same } = placesOf(key), renaming: FieldActions = {
      ...actions, focus: setField, type: (k, v) => (k === key ? rename(k, v) : actions.type(k, v)),
      dropDraft: (...keys) => actions.dropDraft(...(keys[0] === key ? [key, ...follow.keys.filter((k) => entries[k]?.draft !== undefined)] : keys)),
    };
    const edit = (k: string) => <TextField key={k} k={k} typed={typed[k]} entry={entries[k]} live={liveOf(k)} clash={clashes.has(k)} active={field === k || (k === key && field === null)} busy={busy} actions={renaming} />;
    const label = (k: string) => (isPhone(k) ? "Phone, bottom bar" : own.includes(k) ? "Heading of the page" : `${pathTo(stopsOf(k)[0].id, say)}, ${kindOf(k).toLowerCase()}`);
    const place = (k: string) => {
      const on = follow.keys.includes(k), problem = on && !problemOf(key) ? problemOf(k) : null;
      return (
        <li key={k} className="space-y-2 py-2">
          <label className="flex min-h-[28px] cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-jh-ink" checked={on} onChange={(e) => tick(k, e.target.checked)} />
            <span className="min-w-0 break-words text-sm text-jh-ink">{label(k)}{!on && same.includes(k) && <span className="block text-xs text-jh-mute">Stays “{valueOf(k)}”</span>}</span>
          </label>
          {problem && <p role="alert" className="pl-7 text-sm text-jh-red">{problem} <button type="button" className="quiet !text-jh-red underline" onClick={() => tick(k, false)}>Give it its own name</button></p>}
          {((!on && own.includes(k)) || clashes.has(k)) && <div className="pl-7">{edit(k)}</div>}
        </li>
      );
    };
    const mentions = isPhone(key) ? [] : mentionsOf([ALL_TEXT[key].original, liveOf(key)], valueOf).filter((k) => !follow.keys.includes(k)), listed = allMentions === key ? mentions : mentions.slice(0, FIRST_MENTIONS);
    const follows = key.startsWith("menu.group.") ? "The trail above each page follows this name." : key.startsWith("menu.row.") ? "The trail above each page and the app’s search follow this name." : key.startsWith("menu.tab.") || ["menu.add-job", "menu.settings"].includes(key) ? "The app’s search follows this name." : null;
    return (
      <>
        {edit(key)}
        {own.length > 0 && <div><h3 className="text-sm">Use this name in</h3><ul className="rows mt-2">{own.map(place)}</ul></div>}
        {same.length > 0 && <div><h3 className="text-sm">The same word is also here</h3><p className="mt-0.5 text-xs text-jh-mute">Tick the ones that mean this page.</p><ul className="rows mt-2">{same.map(place)}</ul></div>}
        {follows && <p className="text-xs text-jh-mute">{follows}</p>}
        {mentions.length > 0 && (
          <div>
            <h3 className="text-sm">Longer texts that mention it <span className="font-body text-xs font-normal text-jh-mute">{mentions.length}</span></h3>
            <p className="mt-0.5 text-xs text-jh-mute">These don’t change by themselves. Open one to reword it.</p>
            <ul className="rows mt-2">
              {listed.map((k) => <li key={k}><button type="button" onClick={() => onOpen(k)} className="block min-h-[44px] w-full py-2 text-left hover:bg-jh-mist"><span className="block truncate text-sm text-jh-ink">{valueOf(k)}</span><span className="block truncate text-xs text-jh-mute">{pathTo(stopsOf(k)[0].id, say)}</span></button></li>)}
            </ul>
            {listed.length < mentions.length && <button type="button" className="quiet mt-2" onClick={() => setAllMentions(key)}>Show all {mentions.length}</button>}
          </div>
        )}
      </>
    );
  }
}
