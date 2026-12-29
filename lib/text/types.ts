// Editable text: what an editor may reword, and the checks every edit passes. Display only — the original wording stays
// in the code, and prompts, saved values and logic keep reading that. No I/O, so the browser and the server run the same checks.

export interface TextDef {
  /** Where a member sees it, as the editor lists it. */
  where: string;
  original: string;
  /** Longest wording that still fits. */
  max: number;
}
export type TextDefs<K extends string = string> = Readonly<Record<K, TextDef>>;
/** Published edits by key. A key that isn't here shows its original. */
export type TextMap = Readonly<Record<string, string>>;
/** The wording to show for a key: the published edit, or the original passed in. */
export type Say = (key: string, original: string) => string;

export const original: Say = (_key, text) => text;
export const sayFrom = (map: TextMap): Say => (key, text) => (Object.hasOwn(map, key) ? map[key] : text);

/** `t("login.title")` over one page's list, with {{placeholders}} filled in. */
export type T<K extends string> = (key: K, values?: Readonly<Record<string, string>>) => string;
export const textOf = <K extends string>(defs: Readonly<Record<K, TextDef>>, say: Say): T<K> =>
  (key, values = {}) => fillTokens(say(key, defs[key].original), values);

const TOKEN = /\{\{\s*(\w+)\s*\}\}/g;
/** The {{placeholders}} in a text, each once. */
export const tokensOf = (text: string): string[] => [...new Set([...text.matchAll(TOKEN)].map((m) => m[1]))];
export const fillTokens = (text: string, values: Readonly<Record<string, string>>): string =>
  text.replace(TOKEN, (whole, k: string) => (Object.hasOwn(values, k) ? values[k] : whole));

/** An edit, cleaned, or what to fix. The placeholders must be exactly the original's. */
export function parseText(def: TextDef, raw: unknown): { text: string } | { problem: string } {
  const text = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!text) return { problem: "This can't be empty." };
  if (text.length > def.max) return { problem: `This is over ${def.max} characters, the most that fits here.` };
  const allowed = tokensOf(def.original), used = tokensOf(text);
  const unknown = used.find((t) => !allowed.includes(t)), missing = allowed.find((t) => !used.includes(t));
  if (unknown) return { problem: `{{${unknown}}} isn't something the app can fill in here.` };
  if (missing) return { problem: `Keep {{${missing}}}: the app fills it in.` };
  return { text };
}
