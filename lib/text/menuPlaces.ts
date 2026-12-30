import { STOPS, keysAt } from "./journey";
import { kindOf } from "./layout";
import { ALL_TEXT } from "./registry";

// Where a menu name shows besides the menu, so renaming it in one place can rename the rest. Only the editor reads this.
// Names only: which rows there are, their order and where they lead are lib/nav.ts's.

/** A sidebar name's twin in the phone's bottom bar. */
const PHONE: Readonly<Record<string, string>> = {
  "menu.row.today": "menu.phone.today", "menu.row.find": "menu.phone.find", "menu.add-job": "menu.phone.add",
  "menu.group.funnel": "menu.phone.pipeline", "menu.group.you": "menu.phone.you",
};
export const isMenu = (key: string) => key.startsWith("menu.");
export const isPhone = (key: string) => key.startsWith("menu.phone.");
type Read = (key: string) => string;

/** `own`: the phone's name for it and the heading of its page. `same`: other texts that are the same word, whatever they
 *  mean by it ("Evaluate" is also a button). A phone name stands alone: it is short because it has to be. */
export function placesOf(key: string): { own: readonly string[]; same: readonly string[] } {
  if (isPhone(key)) return { own: [], same: [] };
  const word = ALL_TEXT[key].original, stop = STOPS.find((s) => s.menu === key);
  const heading = stop && keysAt(stop.id).find((k) => kindOf(k) === "Heading" && ALL_TEXT[k].original === word);
  const own = [PHONE[key], heading].filter((k): k is string => !!k);
  return { own, same: Object.keys(ALL_TEXT).filter((k) => !isMenu(k) && ALL_TEXT[k].original === word && !own.includes(k)) };
}

/** The places that start out following the name: its own that read the same now, and others already renamed along with it. */
export function followersOf(key: string, read: Read): string[] {
  const { own, same } = placesOf(key), now = read(key);
  return [...own.filter((k) => read(k) === now), ...same.filter((k) => read(k) === now && now !== ALL_TEXT[key].original)];
}

/** Longer texts that still name it by `names` (what it was called first, and what members see now), as a whole word. */
export function mentionsOf(names: readonly string[], read: Read): string[] {
  const words = [...new Set(names)].map((n) => new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u"));
  return Object.keys(ALL_TEXT).filter((k) => { const text = read(k); return !isMenu(k) && !names.includes(text) && words.some((w) => w.test(text)); });
}
