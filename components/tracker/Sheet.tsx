"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";


// Shared bottom-sheet (mobile) / centred modal (desktop) used by every dialog on the portal:
// the tracker row, add application, contacts, the composer, every draft sheet.
//
// Anatomy — three parts so the title and the actions never scroll away:
//   header (sticky)  ← back · eyebrow · title · description · headerActions · ×
//   body   (scrolls)
//   footer (sticky)  SheetFooter: [danger ←] [secondary ghost] [primary]
//
// Behaviour:
//   • A module-level stack: only the TOP sheet handles Esc / Tab, only the BOTTOM
//     one paints the scrim, and the page stops scrolling while any sheet is open.
//     (Two sheets each listening on `document` was how Esc in "Edit job" used to
//     close the job detail underneath it as well.)
//   • `dirty` makes a backdrop click a no-op so a stray click can't discard a
//     half-filled form. Esc and × still close.
//   • Focus moves to the first field on open (and again whenever `viewKey`
//     changes, for sheets that swap views in place) and returns to the opener on close.
//   • `dvh` + safe-area padding so the footer sits above the iOS keyboard / home bar.

export type SheetSize = "sm" | "md" | "lg" | "xl";
export type SheetCloseReason = "esc" | "backdrop" | "button";

const SIZE: Record<SheetSize, string> = { sm: "sm:max-w-sm", md: "sm:max-w-md", lg: "sm:max-w-xl", xl: "sm:max-w-3xl" };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// ---- stack registry -----------------------------------------------------------
interface Entry { el: HTMLElement; close: (reason: SheetCloseReason) => void; lock: boolean }
const stack: Entry[] = [];
let keyBound = false;

// The top-most sheet is the last one in DOCUMENT order (a sheet rendered inside
// another, or opened after it). Push order can't be trusted: React runs a child's
// effects before its parent's, so a nested sheet registers first.
function topEntry(): Entry | undefined {
  return stack.reduce<Entry | undefined>((best, e) =>
    !best || (best.el.compareDocumentPosition(e.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? e : best, undefined);
}
function isBottom(entry: Entry): boolean {
  return stack.every((e) => e === entry || (entry.el.compareDocumentPosition(e.el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
}

function onDocKey(e: KeyboardEvent) {
  const top = topEntry();
  if (!top) return;
  if (e.key === "Escape") { e.preventDefault(); top.close("esc"); return; }
  if (e.key !== "Tab") return;
  const nodes = Array.from(top.el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
  if (nodes.length === 0) return;
  const first = nodes[0], last = nodes[nodes.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !top.el.contains(active))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !top.el.contains(active))) { e.preventDefault(); first.focus(); }
}

// A docked sheet (a draft beside the tracker) leaves the page scrollable and interactive beside it.
const syncScrollLock = () => { document.body.style.overflow = stack.some((e) => e.lock) ? "hidden" : ""; };
function push(entry: Entry) {
  stack.push(entry);
  if (!keyBound) { document.addEventListener("keydown", onDocKey); keyBound = true; }
  syncScrollLock();
}
function pop(entry: Entry) {
  const i = stack.indexOf(entry);
  if (i >= 0) stack.splice(i, 1);
  if (stack.length === 0) { document.removeEventListener("keydown", onDocKey); keyBound = false; }
  syncScrollLock();
}

// ---- footer / dirty slot ----------------------------------------------------------
// A body view can own its footer and dirty flag (e.g. the job-detail sheet swaps
// between detail / edit / new-contact views in place; each view supplies its own
// footer through this slot instead of nesting a second sheet).
interface Slot { setFooter: (n: ReactNode) => void; setDirty: (d: boolean) => void }
const SlotCtx = createContext<Slot | null>(null);
export function useSheetSlot(footer: ReactNode, dirty: boolean) {
  const ctx = useContext(SlotCtx);
  useEffect(() => { ctx?.setFooter(footer); }, [ctx, footer]);
  useEffect(() => { ctx?.setDirty(dirty); }, [ctx, dirty]);
  useEffect(() => () => { ctx?.setFooter(null); ctx?.setDirty(false); }, [ctx]);
}

// ---- inline host -----------------------------------------------------------------
// Inside <SheetInline> a Sheet is not a dialog: it renders in the page's flow as a white panel — the same header,
// body and footer, no scrim, no stack, no scroll lock, the footer sticky at the bottom of the viewport. A long task
// (an evaluation, a draft, the CV) lives on the application's page this way instead of floating over it. A sheet
// opened from inside an inline one is a dialog again. `fixed`: the panel is the page's own content (a tab's view), so
// it has nothing to close back to and shows no ×.
const InlineCtx = createContext<false | "closable" | "fixed">(false);
export function SheetInline({ children, fixed = false }: { children: ReactNode; fixed?: boolean }) {
  return <InlineCtx.Provider value={fixed ? "fixed" : "closable"}>{children}</InlineCtx.Provider>;
}

/** True inside <SheetInline fixed>: the sheet is a tab's view, so a Cancel or Close has nothing to go back to. */
export const useSheetFixed = () => useContext(InlineCtx) === "fixed";

// ---- Sheet ----------------------------------------------------------------------
export function Sheet({
  title, onClose, children, size = "md", eyebrow, description, onBack, headerActions, footer, dirty = false, viewKey, bodyClassName = "", dock,
}: {
  title: ReactNode;
  /** Called with why — Esc, a backdrop click, or the × — so a caller can step back instead of closing. */
  onClose: (reason: SheetCloseReason) => void;
  children: ReactNode;
  /** sm 24rem (confirm) · md 28rem (forms) · lg 36rem (detail, import) · xl 48rem (a report with tables). One size per flow. */
  size?: SheetSize;
  /** Small uppercase line above the title — a step ("Step 1 of 3") or a parent record (company). */
  eyebrow?: string;
  description?: ReactNode;
  /** Renders a ← button; use when the sheet swaps views in place instead of nesting. */
  onBack?: () => void;
  headerActions?: ReactNode;
  footer?: ReactNode;
  /** When true a backdrop click does nothing (Esc and × still close). */
  dirty?: boolean;
  /** Change to re-run focus-in, e.g. when the sheet switches from detail to an edit view. */
  viewKey?: string;
  bodyClassName?: string;
  /**
   * "right": docked to the right edge on sm+ — full height, 440 px, no scrim, no scroll
   * lock, the page stays interactive beside it.
   * "wide": the same sheet expanded to the whole viewport on sm+ —
   * the page is covered, so the body stops scrolling while it is wide; switching between the two
   * on a mounted sheet keeps everything inside it (a streaming turn included).
   * Below sm both are the same full-height bottom sheet as every dialog.
   */
  dock?: "right" | "wide";
}) {

  const inline = useContext(InlineCtx);
  const docked = dock === "right" || dock === "wide";
  const wide = dock === "wide";
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  // Only the bottom sheet paints the scrim. Read at first render (a sheet opened over
  // an existing one sees it in the stack) and confirmed once registered.
  const [bottom, setBottom] = useState(() => stack.length === 0);
  const [slotFooter, setSlotFooter] = useState<ReactNode>(null);
  const [slotDirty, setSlotDirty] = useState(false);
  const slot = useMemo<Slot>(() => ({ setFooter: setSlotFooter, setDirty: setSlotDirty }), []);
  const isDirty = dirty || slotDirty;
  const footerNode = footer ?? slotFooter;

  // Latest callbacks without re-registering the entry.
  const closeRef = useRef<(r: SheetCloseReason) => void>(() => {});
  useEffect(() => {
    closeRef.current = (reason) => {
      if (reason === "backdrop" && isDirty) return;
      onClose(reason);
    };
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || inline) return;
    const opener = document.activeElement as HTMLElement | null;
    const entry: Entry = { el, close: (r) => closeRef.current(r), lock: !docked };
    push(entry);
    setBottom(isBottom(entry));
    return () => {
      pop(entry);
      opener?.focus?.({ preventScroll: true });
    };
    // Registered once per mount; `docked` does not change for a mounted sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A wide sheet covers the page: lock the body while it is wide, and hand back to the stack's rule after.
  useEffect(() => {
    if (!wide || inline) return;
    document.body.style.overflow = "hidden";
    return () => syncScrollLock();
  }, [wide, inline]);

  // Focus the first field on open and whenever the view inside the sheet changes.
  useEffect(() => {
    const el = ref.current;
    if (!el || inline) return;
    const first = el.querySelector<HTMLElement>("input, select, textarea") ?? el;
    if (first === el) el.setAttribute("tabindex", "-1");
    if (!el.contains(document.activeElement) || viewKey !== undefined) first.focus({ preventScroll: true });
  }, [viewKey, inline]);

  if (inline) {
    return (
      <section ref={ref} aria-labelledby={titleId} aria-describedby={description ? descId : undefined} className="card flex flex-col px-5 sm:px-8">
        <header className="flex items-start gap-3 border-b border-jh-line pb-5 pt-6">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Back" className="icon-btn icon-btn-tight -ml-2">
              <ArrowLeft className="h-5 w-5" strokeWidth={1.5} aria-hidden />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-xl leading-tight md:text-2xl">{title}</h2>
            {description && <p id={descId} className="mt-2 max-w-prose text-sm leading-relaxed text-jh-mute">{description}</p>}
          </div>
          {headerActions && <div className="flex shrink-0 items-center gap-1">{headerActions}</div>}
          {inline !== "fixed" && (
            <button type="button" onClick={() => closeRef.current("button")} aria-label="Close" className="icon-btn icon-btn-tight -mr-2">
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </header>
        <SlotCtx.Provider value={slot}>
          <InlineCtx.Provider value={false}>
            <div className={`min-w-0 py-6 ${bodyClassName}`}>{children}</div>
          </InlineCtx.Provider>
        </SlotCtx.Provider>
        {footerNode && (
          // Sticky above the phone's tab bar; at the viewport's foot on desktop.
          <footer className="sticky bottom-[calc(58px+env(safe-area-inset-bottom,0px))] z-10 -mx-5 rounded-b-md border-t border-jh-line bg-white px-5 py-4 sm:-mx-8 sm:px-8 md:bottom-0">
            {footerNode}
          </footer>
        )}
      </section>
    );
  }

  return (
    <div
      data-dock={dock}
      className={wide
        ? `fixed inset-0 z-50 grid place-items-end ${bottom ? "bg-jh-ink/60" : "bg-transparent"} sm:block sm:bg-white`
        : docked
        ? `fixed inset-0 z-50 grid place-items-end ${bottom ? "bg-jh-ink/60" : "bg-transparent"} sm:inset-auto sm:inset-y-0 sm:right-0 sm:block sm:w-[440px] sm:bg-transparent`
        : `fixed inset-0 z-50 grid place-items-end sm:place-items-center sm:p-4 ${bottom ? "bg-jh-ink/60" : "bg-transparent"}`}
      onClick={() => closeRef.current("backdrop")}>
      <div ref={ref} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal={docked && !wide ? undefined : "true"}
        aria-labelledby={titleId} aria-describedby={description ? descId : undefined}
        className={wide
          ? "flex w-full max-h-[92dvh] flex-col rounded-t-lg bg-white shadow-jh-3 motion-safe:animate-sheet-in sm:h-full sm:max-h-none sm:rounded-none sm:shadow-none"
          : docked
          ? "flex w-full max-h-[92dvh] flex-col rounded-t-lg bg-white shadow-jh-3 motion-safe:animate-sheet-in sm:h-full sm:max-h-none sm:rounded-none sm:border-l sm:border-jh-line"
          : `flex w-full max-h-[92dvh] flex-col rounded-t-lg bg-white shadow-jh-3 motion-safe:animate-sheet-in sm:rounded-lg ${SIZE[size]}`}>
        {/* Drag-handle affordance on the bottom sheet only */}
        <span className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-pill bg-jh-line-2 sm:hidden" aria-hidden />

        <header className="flex items-start gap-2 border-b border-jh-line px-6 pb-4 pt-4 sm:pt-5">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Back" className="icon-btn icon-btn-tight -ml-2 mt-0">
              <ArrowLeft className="h-5 w-5" strokeWidth={1.5} aria-hidden />
            </button>
          )}
          <div className="min-w-0 flex-1">
            {eyebrow && <p className="section-label mb-1 truncate">{eyebrow}</p>}
            <h3 id={titleId} className="text-lg leading-snug">{title}</h3>
            {description && <p id={descId} className="mt-1 text-sm leading-relaxed text-jh-mute">{description}</p>}
          </div>
          {headerActions && <div className="flex shrink-0 items-center gap-1 -mr-1">{headerActions}</div>}
          <button type="button" onClick={() => closeRef.current("button")} aria-label="Close" className="icon-btn icon-btn-tight -mr-2">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <SlotCtx.Provider value={slot}>
          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5 ${bodyClassName}`}>{children}</div>
        </SlotCtx.Provider>

        {footerNode && (
          <footer className="min-h-0 max-h-[70dvh] overflow-y-auto overscroll-contain border-t border-jh-line bg-white px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footerNode}
          </footer>
        )}
      </div>
    </div>
  );
}

// ---- Footer ---------------------------------------------------------------------
// ONE footer system: primary on the right (top on mobile), secondary as a ghost,
// optional destructive action pushed to the far left. The primary can submit a form
// that lives in the body via `form={id}` so it stays sticky.
export interface FooterAction { label: ReactNode; onClick?: () => void; disabled?: boolean }
export interface FooterPrimary extends FooterAction { form?: string; busy?: boolean; busyLabel?: ReactNode }

export function SheetFooter({ primary, secondary, danger }: {
  primary: FooterPrimary; secondary?: FooterAction; danger?: FooterAction;
}) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
      {danger && (
        <button type="button" onClick={danger.onClick} disabled={danger.disabled}
          className="btn-ghost text-jh-red sm:mr-auto">{danger.label}</button>
      )}
      {secondary && (
        <button type="button" onClick={secondary.onClick} disabled={secondary.disabled}
          className={`btn-ghost text-jh-ink hover:bg-jh-mist hover:text-jh-ink ${danger ? "" : "sm:ml-auto"}`}>{secondary.label}</button>
      )}
      <button type={primary.form ? "submit" : "button"} form={primary.form} onClick={primary.onClick}
        disabled={primary.disabled || primary.busy}
        className={`btn-primary ${secondary || danger ? "" : "sm:ml-auto"}`}>
        {primary.busy ? (primary.busyLabel ?? primary.label) : primary.label}
      </button>
    </div>
  );
}

// ---- Inline confirm --------------------------------------------------------------
// Destructive confirmation stays INSIDE the sheet as a band (no modal-on-modal).
export function ConfirmBand({ text, confirmLabel, cancelLabel, onConfirm, onCancel, busy }: {
  text: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  return (
    <div role="alertdialog" aria-label={text} className="flex flex-col gap-3 rounded-sm bg-jh-red-soft p-4 sm:flex-row sm:items-center">
      <p className="flex-1 text-sm font-medium text-jh-ink">{text}</p>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn-secondary btn-sm flex-1 sm:flex-none">{cancelLabel}</button>
        <button type="button" onClick={onConfirm} disabled={busy} autoFocus
          className="btn btn-sm flex-1 bg-jh-red text-white hover:bg-jh-red-hover sm:flex-none">{confirmLabel}</button>
      </div>
    </div>
  );
}
