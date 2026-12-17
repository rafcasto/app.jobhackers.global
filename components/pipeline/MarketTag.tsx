import { Radar, UsersRound } from "lucide-react";
import type { Application } from "@/lib/pipeline/types";
import { MARKET_LABEL, marketLabel, marketOf } from "@/lib/pipeline/market";

type MarketApp = Pick<Application, "state" | "source" | "market" | "url">;

/** Where a role came from: blue (visible market) or amber (hidden market), always with an icon and words. */
export default function MarketTag({ app, className = "" }: { app: MarketApp; className?: string }) {
  const m = marketOf(app);
  const Icon = m === "hidden" ? UsersRound : Radar;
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
