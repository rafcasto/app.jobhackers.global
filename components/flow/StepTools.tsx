import Link from "next/link";

export interface StepToolRow { label: string; body: string; href: string }

// The current step's tools: one row each, a quiet "Open →" into the existing panel or route. Copy comes from the
// application page's KIT / INTERVIEW lists (lib/pipeline/kitTools.ts) through lib/flow/steps.ts.
export default function StepTools({ tools, heading, intro }: { tools: readonly StepToolRow[]; heading?: string; intro?: string }) {
  return (
    <section className="space-y-2" aria-label={heading ?? "Tools"}>
      {heading && <h2 className="text-lg leading-tight">{heading}</h2>}
      {intro && <p className="max-w-prose text-sm text-jh-mute">{intro}</p>}
      <ol className="rows">
        {tools.map((t) => (
          <li key={t.href + t.label} className="row grid-cols-[minmax(0,1fr)_auto] items-start">
            <span className="min-w-0">
              <span className="block font-display text-ui font-semibold text-jh-ink">{t.label}</span>
              <span className="block max-w-prose text-sm text-jh-mute">{t.body}</span>
            </span>
            <Link href={t.href} className="quiet whitespace-nowrap text-sm" aria-label={`Open ${t.label}`}>Open →</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
