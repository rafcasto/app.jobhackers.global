"use client";

import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { LucideProps } from "lucide-react";
import { MoreHorizontal } from "lucide-react";

export interface MoreItem { key: string; label: string; icon?: ComponentType<LucideProps>; onSelect: () => void; disabled?: boolean; tone?: "danger" }

// "More" / ⋯ menu: rarely-used actions with text labels, out of the way of the page's one main action. Opens on click,
// closes on Esc, an outside click or a pick; arrow keys move between items; focus returns to the button.
export default function MoreMenu({ items, label = "More", iconOnly = false, align = "right", trigger, buttonClassName }: {
  items: MoreItem[]; label?: string; iconOnly?: boolean; align?: "left" | "right"; trigger?: ReactNode;
  /** The trigger's classes, when a page draws its buttons differently (the flow pages' small buttons). */
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const live = items.filter((i) => !i.disabled);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  }

  if (items.length === 0) return null;
  return (
    <div ref={root} className="relative inline-block">
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined}
        className={buttonClassName ?? (iconOnly ? "icon-btn" : "btn-secondary btn-sm")}>
        {trigger ?? <><MoreHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden />{!iconOnly && ` ${label}`}</>}
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} onKeyDown={onMenuKey}
          className={`absolute z-30 mt-1 min-w-[13rem] rounded-sm border border-jh-line bg-white p-1 shadow-jh-2 ${align === "right" ? "right-0" : "left-0"}`}>
          {items.map(({ key, label: text, icon: Icon, onSelect, disabled, tone }) => (
            <button key={key} type="button" role="menuitem" disabled={disabled} onClick={() => { setOpen(false); onSelect(); }}
              className={`flex w-full items-center gap-2 rounded-xs px-3 py-2 text-left text-sm transition-colors duration-200 ease-out hover:bg-jh-mist focus:bg-jh-mist focus:outline-none disabled:opacity-50 ${tone === "danger" ? "text-jh-red" : "text-jh-ink"}`}>
              {Icon && <Icon className="h-4 w-4 shrink-0 text-jh-mute" strokeWidth={1.5} aria-hidden />}{text}
            </button>
          ))}
          {live.length === 0 && <p className="px-3 py-2 text-sm text-jh-mute">Nothing available</p>}
        </div>
      )}
    </div>
  );
}
