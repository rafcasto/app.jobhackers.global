"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useSay } from "@/components/text/TextProvider";
import { sayStatus, sayTools } from "@/lib/text/steps";
import { useFlowParams } from "./useFlowParams";

/** The URL param that names a step's open tool. Each step reads it against its own tools; the step strip drops it. */
export const TOOL_PARAM = "tool";

export interface SubmenuTool<K extends string> { key: K; label: string; body: string }
export interface SubmenuStatus { text: string; done: boolean }

/** The tool `?tool=` names among a step's tools, or the first. */
export function pickTool<K extends string>(tools: readonly SubmenuTool<K>[], param: string | null | undefined): K {
  return tools.find((t) => t.key === param)?.key ?? tools[0].key;
}

// A step with one tool has no tabs: the tool's standing sits beside the heading and the tool opens under it.
// A kit step as a submenu: the numbered heading, one line of help, then the step's tools as numbered tabs in the order
// you use them, each saying where it stands, and the open tool in the page under them (?tool=). Tailor outreach and
// Tailor CV share it, so a step never sends you off to the application's own page and back.
export default function StepSubmenu<K extends string>({ num, heading, intro, tools: named, current, status, children }: {
  num: number; heading: string; intro?: string;
  tools: readonly SubmenuTool<K>[]; current: K; status?: Partial<Record<K, SubmenuStatus>>;
  children: ReactNode;
}) {
  const { hrefWith } = useFlowParams();
  const say = useSay();
  const tools = sayTools(named, say);
  const standing = (key: K) => { const s = status?.[key]; return s && sayStatus(s, say); };
  const single = tools.length === 1;
  const only = single ? standing(tools[0].key) : undefined;
  return (
    <section aria-label={heading}>
      <div className={`flex items-baseline gap-2 ${intro ? "mb-1" : "mb-4"}`}>
        <span className="fl-num">{String(num).padStart(2, "0")}</span>
        <h2 className="text-base font-semibold leading-tight md:text-base">{heading}</h2>
        {single && only && <span className={`ml-auto flex items-center gap-1 text-xs ${only.done ? "text-rb-green-dark" : "text-jh-mute"}`}>{only.done && <Check className="h-3 w-3" strokeWidth={2} aria-hidden />}{only.text}</span>}
      </div>
      {intro && <p className="mb-4 text-sm text-jh-mute">{intro}</p>}
      {!single && <nav aria-label={`${heading} tools`} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
        <ol className="flex min-w-max gap-6 border-b border-jh-line md:min-w-0">
          {tools.map((t, i) => {
            const on = t.key === current;
            const s = standing(t.key);
            return (
              <li key={t.key}>
                <Link href={hrefWith({ [TOOL_PARAM]: t.key })} aria-current={on ? "page" : undefined} title={t.body}
                  className={`-mb-px flex flex-col gap-0.5 border-b-2 pb-3 pt-1 transition-colors duration-200 ease-out ${on ? "border-jh-red" : "border-transparent hover:border-jh-line-2"}`}>
                  <span className={`flex items-baseline gap-1.5 font-display text-sm ${on ? "font-semibold text-jh-ink" : "font-medium text-jh-body"}`}>
                    <span className="fl-num">{i + 1}</span>{t.label}
                  </span>
                  {s && <span className={`flex items-center gap-1 text-xs ${s.done ? "text-rb-green-dark" : "text-jh-mute"}`}>
                    {s.done && <Check className="h-3 w-3" strokeWidth={2} aria-hidden />}{s.text}
                  </span>}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>}
      <div className={single ? "" : "mt-6"}>{children}</div>
    </section>
  );
}
