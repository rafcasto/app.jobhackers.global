import Link from "next/link";
import { useText } from "@/components/text/TextProvider";
import { APPLY_TEXT } from "@/lib/text/apply";

export interface StepToolRow { label: string; body: string; href: string }

// The current step's tools: a numbered heading, one line of help, then one row per tool inside a single surface, each
// with a quiet "Open →" into the existing panel or route. Copy comes from the application page's KIT / INTERVIEW lists
// (lib/pipeline/kitTools.ts) through lib/flow/steps.ts.
export default function StepTools({ tools, heading, intro, num }: { tools: readonly StepToolRow[]; heading?: string; intro?: string; num?: number }) {
  const tx = useText(APPLY_TEXT);
  return (
    <section aria-label={heading ?? "Tools"}>
      {heading && (
        <div className={`flex items-baseline gap-2 ${intro ? "mb-1" : "mb-3"}`}>
          {num !== undefined && <span className="fl-num">{String(num).padStart(2, "0")}</span>}
          <h2 className="text-base font-semibold leading-tight md:text-base">{heading}</h2>
        </div>
      )}
      {intro && <p className="mb-3 text-sm text-jh-mute">{intro}</p>}
      <ol className="fl-tools">
        {tools.map((t) => (
          <li key={t.href + t.label} className="fl-tool">
            <span className="min-w-0 flex-1">
              <span className="block font-display text-sm font-medium leading-tight text-jh-ink">{t.label}</span>
              <span className="mt-0.5 block text-xs text-jh-mute">{t.body}</span>
            </span>
            <Link href={t.href} className="fl-link" aria-label={`Open ${t.label}`}>{tx("apply.kit.open")}</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
