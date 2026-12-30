import { STOPS, keysAt, pathTo, stopsOf } from "./journey";
import { mark } from "./marks";
import { followersOf, isMenu } from "./menuPlaces";
import { ALL_TEXT, type TextEntries } from "./registry";
import { parseText, type Say, type TextMap } from "./types";

// Editing text where it stands. Only the editor loads this.

const KEYS = Object.keys(ALL_TEXT), AT = new Map(KEYS.map((k, i) => [k, i]));
export const keyAt = (n: number): string | undefined => KEYS[n];

/** Pages an editor can't open while signed in: their text is on the Editor page only. Everything else gets a pencil, so no
 *  screen may save, send, copy or compare the wording it shows: while editing it carries marks (tests/inPlace.test.ts). */
const SIGNED_OUT = ["landing.", "invite.", "login.", "password."];
export const hasPencil = (key: string) => !SIGNED_OUT.some((p) => key.startsWith(p));

/** What the app says while its text is edited: `words` over the published wording, marked so the pencils find it. */
export const markedSay = (words: TextMap): Say => (key, shown) => {
  const n = AT.get(key);
  return n === undefined || !hasPencil(key) ? shown : mark(n, Object.hasOwn(words, key) ? words[key] : shown);
};

/** The saved drafts that pass the checks. */
export function draftsOf(entries: TextEntries): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, e] of Object.entries(entries)) {
    const p = e.draft !== undefined && Object.hasOwn(ALL_TEXT, k) ? parseText(ALL_TEXT[k], e.draft) : null;
    if (p && "text" in p) out[k] = p.text;
  }
  return out;
}

/** The other places a menu name shows that read the same now, so they can change with it. */
export const twinsOf = (key: string, read: (key: string) => string): string[] => (isMenu(key) ? followersOf(key, read) : []);
/** Which of them a new name fits: the phone's bar is short. */
export const fitting = (keys: readonly string[], name: string) => keys.filter((k) => "text" in parseText(ALL_TEXT[k], name));

/** Every saved draft that changes something, in the order members meet the pages. */
export function waitingOf(entries: TextEntries, live: (key: string) => string, mine: ReadonlySet<string>, say: Say) {
  return STOPS.flatMap((s) => keysAt(s.id).filter((k) => stopsOf(k)[0] === s && entries[k]?.draft !== undefined)).map((key) => {
    const draft = entries[key].draft!, p = parseText(ALL_TEXT[key], draft);
    return { key, path: pathTo(stopsOf(key)[0].id, say), from: live(key), to: "text" in p ? p.text : draft, problem: "problem" in p ? p.problem : null, mine: mine.has(key) };
  }).filter((r) => r.to !== r.from);
}
