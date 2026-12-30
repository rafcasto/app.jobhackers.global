"use client";

import { JOURNEY, keysAt, mapName, type Stop } from "@/lib/text/journey";
import type { Say } from "@/lib/text/types";

interface Props {
  /** The open page, or null while a search or filter looks across all of them. */
  at: string | null;
  onGo: (id: string) => void;
  say: Say;
  /** Texts not published yet: saved drafts and unsaved typing. */
  isPending: (key: string) => boolean;
}

const waiting = (stop: Stop, isPending: Props["isPending"]) => keysAt(stop.id).filter(isPending).length;

/** Every page of the app in the order members meet it, named as the menu names it. Wide screens only: see JourneySelect. */
export default function JourneyMap({ at, onGo, say, isPending }: Props) {
  return (
    <nav aria-label="Pages, in the order members meet them" className="space-y-4">
      {JOURNEY.map((g, gi) => (
        <div key={gi}>
          {mapName(g, say) && <p className="fl-eyebrow px-2 pb-1">{mapName(g, say)}</p>}
          {g.rows.map((r, ri) => (
            <div key={ri}>
              {r.menu && <p className="px-2 pb-0.5 pt-1.5 text-xs text-jh-mute">{mapName(r, say)}</p>}
              <ul>
                {r.stops.map((s) => {
                  const n = waiting(s, isPending), on = at === s.id;
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => onGo(s.id)} aria-current={on ? "page" : undefined}
                        className={`flex min-h-[32px] w-full items-center gap-2 rounded-sm py-1 pr-2 text-left font-display text-sm transition-colors duration-200 ease-out ${s.kid ? "pl-6" : "pl-2"} ${on ? "bg-jh-red-tint font-semibold text-jh-red-deep" : "font-medium text-jh-body hover:bg-jh-mist hover:text-jh-ink"}`}>
                        <span className="min-w-0 flex-1 break-words">{mapName(s, say)}</span>
                        {n > 0 && <span className="pill-neutral shrink-0 !px-2 !py-0.5">{n}<span className="sr-only"> not published</span></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** The same map as one field, where there is no room for the list. */
export function JourneySelect({ at, onGo, say, isPending }: Props) {
  return (
    <select aria-label="Page" className="field h-11 cursor-pointer py-0" value={at ?? ""} onChange={(e) => onGo(e.target.value)}>
      {at === null && <option value="" disabled>All pages</option>}
      {JOURNEY.map((g, gi) => {
        const options = g.rows.flatMap((r) => r.stops.map((s) => {
          const n = waiting(s, isPending), row = r.menu ? `${mapName(r, say)} › ` : "";
          return <option key={s.id} value={s.id}>{`${s.kid ? "\u2003" : row}${mapName(s, say)}${n ? ` (${n} not published)` : ""}`}</option>;
        }));
        return mapName(g, say) ? <optgroup key={gi} label={mapName(g, say)}>{options}</optgroup> : options;
      })}
    </select>
  );
}
