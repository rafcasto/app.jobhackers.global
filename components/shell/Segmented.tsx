"use client";

import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";

export interface SegmentedItem<K extends string> {
  key: K;
  label: string;
  icon?: ComponentType<LucideProps>;
  /** Small count. `alert` is the only red allowed here (open reminders). */
  badge?: { n: number; tone?: "neutral" | "alert" };
  /** A small colour square before the label (a background class, e.g. the market colours). */
  swatch?: string;
}

// Segmented control: white active pill on a mist track. Shared by the Progress
// view switch and the Performance period toggle so both tabs use the same one.
// 4px inner radius inside an 8px track with 4px padding — nested radii stay ≤ outer − padding.
export default function Segmented<K extends string>({ items, value, onChange, fill = false, size = "md", label }: {
  items: SegmentedItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** Stretch to the container and give every segment equal width. */
  fill?: boolean;
  /** "sm": the compact toolbar size. */
  size?: "md" | "sm";
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className={`${fill ? "flex w-full" : "inline-flex"} rounded-sm bg-jh-mist p-1`}>
      {items.map(({ key, label: text, icon: Icon, badge, swatch }) => {
        const active = key === value;
        return (
          <button key={key} type="button" onClick={() => onChange(key)} aria-pressed={active}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xs font-display font-semibold ${size === "sm" ? "min-h-[30px] px-2.5 py-1 text-xs" : "min-h-[36px] px-3 py-1.5 text-sm"} transition-colors duration-200 ease-out
              ${fill ? "flex-1" : ""} ${active ? "bg-white text-jh-ink" : "text-jh-mute hover:text-jh-ink"}`}>
            {swatch && <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] ${swatch}`} aria-hidden />}
            {Icon && <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />}
            {text}
            {badge && (
              <span className={`ml-0.5 min-w-5 rounded-pill px-1.5 text-center text-xs leading-5
                ${badge.tone === "alert" ? "bg-jh-red text-white" : "bg-jh-line text-jh-mute"}`}>
                {badge.n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
