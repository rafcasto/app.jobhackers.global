"use client";

import Segmented from "@/components/shell/Segmented";
import { MARKET_LABEL, MARKET_MEANING, type Market } from "@/lib/pipeline/market";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

/** Visible or hidden market for one row. A role can be advertised and still reach you through a person: the member decides. */
export default function MarketSwitch({ value, onChange, hint = false }: { value: Market; onChange: (m: Market) => void; hint?: boolean }) {
  const tx = useText(BOARD_TEXT);
  return (
    <span className="inline-flex flex-col gap-1">
      <Segmented<Market> size="sm" label={tx("board.row.market")} value={value} onChange={onChange} items={[
        { key: "visible", label: tx("board.row.visible"), swatch: "bg-mkt-vis" },
        { key: "hidden", label: tx("board.row.hidden"), swatch: "bg-mkt-hid" },
      ]} />
      {hint && <span className="text-xs text-jh-mute">{MARKET_LABEL[value]}: {MARKET_MEANING[value].toLowerCase()}.</span>}
    </span>
  );
}
