import { ADDING_TEXT } from "./adding";
import { ANALYTICS_TEXT } from "./analytics";
import { APPLY_TEXT } from "./apply";
import { ARTEFACTS_TEXT } from "./artefacts";
import { BOARD_TEXT } from "./board";
import { CLOSE_TEXT } from "./close";
import { INVITE_TEXT, PASSWORD_TEXT } from "./entry";
import { FOLLOWUPS_TEXT } from "./followups";
import { INTERVIEW_TEXT } from "./interview";
import { JOBS_TEXT } from "./jobs";
import { LANDING_TEXT } from "./landing";
import { LOGIN_TEXT } from "./login";
import { MAIL_TEXT } from "./mail";
import { MENU_TEXT } from "./menu";
import { NORTH_TEXT } from "./north";
import { ARTEFACT_SECTIONS, NORTH_SECTIONS } from "./sections";
import { RECORDS_TEXT } from "./records";
import { ROLE_TEXT } from "./role";
import { SETTINGS_TEXT } from "./settings";
import { STEP_TEXT } from "./steps";
import { TODAY_TEXT } from "./today";
import { KIT_TEXT } from "./kit";
import { TOOLS_TEXT } from "./tools";
import { parseText, type TextDef, type TextDefs, type TextMap } from "./types";

// Everything an editor may reword, by page. Text that isn't listed can't be edited: the server refuses the key.
export const TEXT_PAGES = [
  { key: "menu", label: "Menu", defs: MENU_TEXT as TextDefs },
  { key: "login", label: "Sign-in page", defs: LOGIN_TEXT as TextDefs },
  { key: "landing", label: "Home page", defs: LANDING_TEXT as TextDefs },
  { key: "invite", label: "Invitation pages", defs: INVITE_TEXT as TextDefs },
  { key: "password", label: "New-password page", defs: PASSWORD_TEXT as TextDefs },
  { key: "today", label: "Today", defs: TODAY_TEXT as TextDefs },
  { key: "jobs", label: "Triage and Evaluate", defs: JOBS_TEXT as TextDefs },
  { key: "steps", label: "Steps in the kits", defs: STEP_TEXT },
  { key: "apply", label: "Application kit", defs: APPLY_TEXT as TextDefs },
  { key: "followups", label: "Follow-ups", defs: FOLLOWUPS_TEXT as TextDefs },
  { key: "interview", label: "Interview kit", defs: INTERVIEW_TEXT as TextDefs },
  { key: "close", label: "Close the deal", defs: CLOSE_TEXT as TextDefs },
  { key: "board", label: "Board and roles", defs: BOARD_TEXT as TextDefs },
  { key: "role", label: "Role page and Compare", defs: ROLE_TEXT as TextDefs },
  { key: "adding", label: "Adding and scoring roles", defs: ADDING_TEXT as TextDefs },
  { key: "kit", label: "Kit drafting forms", defs: KIT_TEXT as TextDefs },
  { key: "tools", label: "Messages, CV studio and tools", defs: TOOLS_TEXT as TextDefs },
  { key: "analytics", label: "Analytics", defs: ANALYTICS_TEXT as TextDefs },
  { key: "mail", label: "Mail and follow-up forms", defs: MAIL_TEXT as TextDefs },
  { key: "records", label: "Documents and checklists", defs: RECORDS_TEXT as TextDefs },
  { key: "north", label: "True North", defs: { ...NORTH_SECTIONS, ...NORTH_TEXT } as TextDefs },
  { key: "artefacts", label: "Artefacts", defs: { ...ARTEFACT_SECTIONS, ...ARTEFACTS_TEXT } as TextDefs },
  { key: "settings", label: "Settings", defs: SETTINGS_TEXT as TextDefs },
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

/** One text to change. `seen`: the entry's `at` when the editor loaded it, so nobody's newer wording is overwritten. */
export interface TextChange { key: string; text: string | null; seen: number }
/** The most texts one save takes. */
export const MAX_CHANGES = 200;
export interface Applied { entries: TextEntries; conflicts: string[]; published: { key: string; from: string | null; to: string | null }[] }
/** Several changes at once, all or none: when someone else changed any of these texts, nothing changes and `conflicts` names them. */
export function applyEdits(entries: TextEntries, changes: readonly TextChange[], action: TextAction, now: number): Applied {
  const conflicts = changes.filter((c) => (entries[c.key]?.at ?? 0) !== c.seen).map((c) => c.key);
  if (conflicts.length) return { entries, conflicts, published: [] };
  const next = { ...entries }, published: Applied["published"] = [];
  for (const { key, text } of changes) {
    const before = entries[key], after = applyEdit(ALL_TEXT[key], before, action, text, now);
    if (after) next[key] = after; else delete next[key];
    if (action === "publish" && before?.live !== after?.live) published.push({ key, from: before?.live ?? null, to: after?.live ?? null });
  }
  return { entries: next, conflicts, published };
}
