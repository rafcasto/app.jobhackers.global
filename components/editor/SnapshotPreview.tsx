"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ALL_TEXT } from "@/lib/text/registry";
import { fillTokens, type TextMap } from "@/lib/text/types";

interface Preview { keys: string[]; home: number[]; shots: { name: string; html: string }[] }
type Page = "board" | "kit" | "followups";
// The app's own screens, drawn once with a made-up member by scripts/previews and kept as plain HTML with each text
// marked. Nothing in them runs, reads or saves. Fetched only when an editor opens one of these pages.
const FILES: Record<Page, () => Promise<Preview>> = {
  board: () => import("@/lib/text/previews/board.json").then((m) => m.default),
  kit: () => import("@/lib/text/previews/kit.json").then((m) => m.default),
  followups: () => import("@/lib/text/previews/followups.json").then((m) => m.default),
};
/** The editor's pages that have drawn screens. */
const PAGE_AT: Readonly<Record<string, Page>> = { board: "board", kit: "kit", outreach: "kit", "cv-step": "kit", cover: "kit", submit: "kit", drafts: "kit", followups: "followups" };
export const hasSnapshots = (stop: string) => Object.hasOwn(PAGE_AT, stop);

const MARK = ["outline", "outline-2", "outline-offset-2", "outline-jh-red", "rounded-xs"];

/** The screen this text is on, in the current wording, scrolled to it. Click any other text to edit that one.
 *  `fallback` is shown for a text no drawn screen has. */
export default function SnapshotPreview({ stop, textKey, text, onPick, fallback }: { stop: string; textKey: string; text: TextMap; onPick?: (key: string) => void; fallback: React.ReactNode }) {
  const page = PAGE_AT[stop];
  const [loaded, setLoaded] = useState<{ page: Page; preview: Preview | null } | null>(null);
  const [large, setLarge] = useState(false);
  const frame = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let live = true;
    FILES[page]().then((preview) => live && setLoaded({ page, preview }), () => live && setLoaded({ page, preview: null }));
    return () => { live = false; };
  }, [page]);
  const preview = loaded?.page === page ? loaded.preview : undefined;
  const at = preview ? preview.keys.indexOf(textKey) : -1, shot = preview && at >= 0 ? preview.shots[preview.home[at]] : undefined;
  const hint = !!shot && !shot.html.includes(`data-t="${at}"`) && !shot.html.includes(`data-p="${at}"`);

  // The words go in as text, never as HTML.
  useLayoutEffect(() => {
    if (!preview || !root.current) return;
    for (const el of root.current.querySelectorAll<HTMLElement>("[data-t], [data-p]")) {
      const field = el.dataset.t === undefined, key = preview.keys[Number(field ? el.dataset.p : el.dataset.t)];
      const words = fillTokens(text[key] ?? ALL_TEXT[key].original, el.dataset.v ? JSON.parse(el.dataset.v) : {});
      if (field) el.setAttribute("placeholder", words); else if (el.textContent !== words) el.textContent = words;
    }
  }, [preview, shot, text]);

  useLayoutEffect(() => {
    const box = frame.current, all = root.current;
    if (!box || !all || at < 0) return;
    const el = all.querySelector<HTMLElement>(`[data-t="${at}"]`) ?? all.querySelector<HTMLElement>(`[data-p="${at}"], [data-h="${at}"]`);
    if (!el) return;
    for (let up = el.parentElement; up && up !== all; up = up.parentElement) if (up instanceof HTMLDetailsElement) up.open = true;
    if (el instanceof HTMLOptionElement) el.selected = true;
    const seen = el instanceof HTMLOptionElement ? el.closest("select")! : el;
    seen.classList.add(...MARK);
    const a = seen.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTo({ top: box.scrollTop + a.top - b.top - box.clientHeight / 3, left: box.scrollLeft + a.left - b.left - box.clientWidth / 3 });
    return () => seen.classList.remove(...MARK);
  }, [shot, at, large]);

  if (preview === undefined) return <p className="animate-pulse p-6 text-sm text-jh-mute">Loading…</p>;
  if (!shot) return <>{fallback}</>;
  function pick(e: React.MouseEvent) {
    e.preventDefault();
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-t], [data-p], [data-h]") ?? (e.target as HTMLElement).closest("button, a, label, summary, select")?.querySelector<HTMLElement>("[data-t]");
    const n = el?.dataset.t ?? el?.dataset.p ?? el?.dataset.h;
    if (n !== undefined) onPick?.(preview!.keys[Number(n)]);
  }
  return (
    <div className="space-y-2">
      {/* For the eye and the pointer: the same texts are the fields beside it, so it is hidden from screen readers and the Tab key. */}
      <div ref={frame} aria-hidden onClick={pick} className={`max-h-[70vh] overflow-auto rounded-md border border-jh-line bg-jh-paper ${onPick ? "[&_[data-p]]:cursor-pointer [&_[data-t]:hover]:bg-jh-red-tint [&_[data-t]]:cursor-pointer" : ""}`}>
        <div ref={root} key={shot.name} className={`p-6 lg:w-[880px] ${large ? "lg:[zoom:0.85]" : "lg:[zoom:0.5]"}`} dangerouslySetInnerHTML={{ __html: shot.html }} />
      </div>
      <button type="button" className="quiet hidden !text-xs lg:inline-block" aria-pressed={large} onClick={() => setLarge(!large)}>{large ? "Smaller" : "Larger"}</button>
      <p className="text-xs text-jh-mute">{shot.name}, with made-up data.{hint ? ` This text shows when the pointer rests on the outlined part: “${text[textKey] ?? ALL_TEXT[textKey].original}”` : onPick ? " Click any text to edit it. Words that don’t light up can’t be edited here." : ""}</p>
    </div>
  );
}
