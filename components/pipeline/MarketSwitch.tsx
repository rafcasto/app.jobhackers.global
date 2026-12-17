"use client";

import Segmented from "@/components/shell/Segmented";
import { MARKET_LABEL, MARKET_MEANING, type Market } from "@/lib/pipeline/market";

/** Visible or hidden market for one row. A role can be advertised and still reach you through a person: the member decides. */
export default function MarketSwitch({ value, onChange, hint = false }: { value: Market; onChange: (m: Market) => void; hint?: boolean }) {
  return (
    <span className="inline-flex flex-col gap-1">
      <Segmented<Market> size="sm" label="Market" value={value} onChange={onChange} items={[
        { key: "visible", label: "Visible", swatch: "bg-mkt-vis" },
        { key: "hidden", label: "Hidden", swatch: "bg-mkt-hid" },
      ]} />
      {hint && <span className="text-xs text-jh-mute">{MARKET_LABEL[value]}: {MARKET_MEANING[value].toLowerCase()}.</span>}
    </span>
  );
}
