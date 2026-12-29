import { INVITE_TEXT, PASSWORD_TEXT } from "./entry";
import { LANDING_TEXT } from "./landing";
import { LOGIN_TEXT } from "./login";
import { MENU_TEXT } from "./menu";
import { parseText, type TextDef, type TextDefs, type TextMap } from "./types";

// Everything an editor may reword, by page. Text that isn't listed can't be edited: the server refuses the key.
export const TEXT_PAGES = [
  { key: "menu", label: "Menu", defs: MENU_TEXT as TextDefs },
  { key: "login", label: "Sign-in page", defs: LOGIN_TEXT as TextDefs },
  { key: "landing", label: "Home page", defs: LANDING_TEXT as TextDefs },
  { key: "invite", label: "Invitation pages", defs: INVITE_TEXT as TextDefs },
  { key: "password", label: "New-password page", defs: PASSWORD_TEXT as TextDefs },
] as const;
export type TextPageKey = (typeof TEXT_PAGES)[number]["key"];

export const ALL_TEXT: TextDefs = Object.assign({}, ...TEXT_PAGES.map((p) => p.defs));
export const findText = (key: unknown): TextDef | null => (typeof key === "string" && Object.hasOwn(ALL_TEXT, key) ? ALL_TEXT[key] : null);

/** One text's saved edits. `live` is published; `draft` is seen by editors only. */
export interface TextEntry { live?: string; draft?: string; at: number }
export type TextEntries = Record<string, TextEntry>;

/** What members get: published edits that are still listed and still pass the checks. Anything else shows its original. */
export function publishedOf(entries: TextEntries): TextMap {
  const out: Record<string, string> = {};
  for (const [key, e] of Object.entries(entries)) {
    const def = findText(key);
    if (!def || e?.live === undefined) continue;
    const r = parseText(def, e.live);
    if ("text" in r && r.text !== def.original) out[key] = r.text;
  }
  return out;
}

export type TextAction = "draft" | "publish";
/** One change to one entry. Null text drops the draft, or (publish) puts the original back. No entry left = nothing to store. */
export function applyEdit(def: TextDef, entry: TextEntry | undefined, action: TextAction, text: string | null, now: number): TextEntry | undefined {
  const live = action === "publish" ? (text === null || text === def.original ? undefined : text) : entry?.live;
  const draft = action === "draft" && text !== null && text !== (live ?? def.original) ? text : undefined;
  if (live === undefined && draft === undefined) return undefined;
  return { at: now, ...(live !== undefined && { live }), ...(draft !== undefined && { draft }) };
}
