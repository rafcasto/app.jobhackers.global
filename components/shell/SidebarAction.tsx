"use client";

import { Plus } from "lucide-react";

/** The sidebar's one button (Add a job). Ink, not red: the page keeps the one red button. */
export default function SidebarAction({ label, onClick, current = false }: { label: string; onClick?: () => void; current?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-haspopup="dialog" aria-current={current ? "page" : undefined}
      className="flex min-h-[32px] w-full items-center justify-center gap-2 rounded-sm bg-jh-ink px-3 font-display text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-jh-body">
      <Plus className="h-4 w-4" strokeWidth={2} aria-hidden /> {label}</button>
  );
}
