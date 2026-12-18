import { Radar, UsersRound } from "lucide-react";
import type { Application } from "@/lib/pipeline/types";
import { MARKET_LABEL, marketLabel, marketOf } from "@/lib/pipeline/market";

type MarketApp = Pick<Application, "state" | "source" | "market" | "url">;

/** Where a role came from: blue (visible market) or amber (hidden market), always with an icon and words.
 * `quiet`: icon in the market colour, words in grey, no fill — for list rows, where the row's stripe already carries the colour. */
export default function MarketTag({ app, className = "", quiet = false }: { app: MarketApp; className?: string; quiet?: boolean }) {
  const m = marketOf(app);
  const Icon = m === "hidden" ? UsersRound : Radar;
  if (quiet) return (
    <span title={MARKET_LABEL[m]} className={`inline-flex min-w-0 max-w-full items-center gap-1 text-xs text-jh-mute ${className}`}>
      <Icon className={`h-3 w-3 shrink-0 ${m === "hidden" ? "text-mkt-hid-ink" : "text-mkt-vis"}`} strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{MARKET_LABEL[m]}: </span>
      <span className="truncate">{marketLabel(app)}</span>
    </span>
  );
  return (
    <span title={MARKET_LABEL[m]}
      className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-medium ${m === "hidden" ? "bg-mkt-hid-soft text-mkt-hid-ink" : "bg-mkt-vis-soft text-mkt-vis"} ${className}`}>
      <Icon className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{MARKET_LABEL[m]}: </span>
      <span className="truncate">{marketLabel(app)}</span>
    </span>
  );
}

/** The left stripe colour for a row or card. */
export const marketStripe = (app: MarketApp) => (marketOf(app) === "hidden" ? "border-l-mkt-hid" : "border-l-mkt-vis");
