import { keysAt, stopsOf } from "./journey";
import { ALL_TEXT } from "./registry";
import { SENTENCES } from "./sentences";

// How the editor lays out one page's texts: sections in the order they show, the pieces of a sentence kept together, and
// what members rarely see folded away. Only the editor reads this.

/** One text, or a sentence in pieces: text keys, and "=" words the app writes itself. */
export type Item = { key: string; line?: undefined } | { key: string; line: readonly string[]; keys: readonly string[] };
export interface Section { name: string; items: readonly Item[]; folded: boolean }
export const keysOf = (item: Item): readonly string[] => (item.line ? item.keys : [item.key]);
export const keysIn = (section: Section): string[] => section.items.flatMap(keysOf);

export type Kind = "Heading" | "Text" | "Button" | "Link" | "Label" | "Choice" | "Help" | "Hint on hover" | "Example in the field";
export function kindOf(key: string): Kind {
  const w = ALL_TEXT[key].where.toLowerCase();
  if (w.includes("example in the field")) return "Example in the field";
  if (w.includes("hint on hover")) return "Hint on hover";
  if (w.includes("line under the heading")) return "Text";
  if (w.includes("heading")) return "Heading";
  if (/field label|, label/.test(w)) return "Label";
  if (w.includes("button")) return "Button";
  if (/\blink\b/.test(w)) return "Link";
  if (w.includes("choice")) return "Choice";
  return w.includes("help") ? "Help" : "Text";
}

const triage = (...ends: string[]) => ends.map((e) => `jobs.triage.${e}`);
/** Pages ordered by hand from their screen. A sentence goes where its first listed piece is; what isn't listed follows by rule. */
const BY_HAND: Readonly<Record<string, readonly { name: string; folded?: boolean; keys: readonly string[] }[]>> = {
  triage: [
    { name: "Header", keys: triage("triage", "new-roles-with-a-quick-score", "scan-now", "add-a-job") },
    { name: "Line under the header", keys: triage("not-scanned-yet", "companies-schedule", "hunt-with-ai") },
    { name: "When there is nothing to scan", keys: triage("nothing-to-scan-yet", "add-your-tracked-companies-with-their", "tracked-companies", "target-roles") },
    { name: "New roles", keys: triage("new-roles-not-yet-scored", "quick-score-2", "selected", "skip-never-show-again", "skip-here-skip-on-the-quick") },
    { name: "Location notice", folded: true, keys: triage("no-location-set-so-youre-seeing", "roles-were-outside", "set-your-location", "hunt-in", "adding", "added-to-your") },
    { name: "While a scan runs", folded: true, keys: triage("scanning", "scan-again", "scanning-your-portals", "reading-in-your-browser", "now", "stop", "quick-score", "connect-the-extension-first-click-its", "read-the-extension-needs-your-ok") },
    { name: "Scan details", folded: true, keys: triage("scan-details", "without-a-url-not-scanned", "titles-from-your", "titles-matching-your", "no-target-roles-yet", "roles-in", "roles-from-anywhere", "posted-in-the-last-days", "any-posting-age", "hidden", "description-filters-hid",
      "scanning-the", "is-a-fast-first-read-of", "a-scan-you-run-here-is", "its-manual", "scanning-2", "not-scanned-yet-2", "match-your-titles", "job-boards-2", "readable-feeds-greenhouse-ashby-lever-workable") },
  ],
};
const HOME: Readonly<Record<string, string>> = { nav: "Top bar", hero: "Top of the page", how: "How it works", features: "Three tools", stories: "Member stories", faq: "Questions", closing: "Last section" };
/** Pages before sign-in are short: one list, except the home page. */
const ONE_LIST = new Set(["invite", "login", "password"]);
/** More open fields than this and the later sections start folded. */
const OPEN_FIELDS = 32, SPLIT_OVER = 16;

const EMPTY = "Empty, loading and error messages";
const isRare = (key: string) => !key.startsWith("steps.") && kindOf(key) !== "Example in the field" && /…$|^(couldn.t|can.t|no |nothing|not |something went)|try again|failed/i.test(ALL_TEXT[key].original);
const isHead = (key: string) => /^steps\.(apply|interview|close)\.|^pages\./.test(key);

function partOf(stop: string, key: string): string {
  if (stop === "home") return HOME[key.split(".")[1]] ?? "Buttons used all over the page";
  if (ONE_LIST.has(stop)) return "On the page";
  if (key.startsWith("steps.tool.")) return "Tabs";
  if (key.startsWith("steps.status.")) return "Where a draft stands";
  const { where } = ALL_TEXT[key];
  return key.startsWith("sections.") ? where.split(" › ")[1].split(",")[0] : where.split(/,| › /)[0];
}

/** The page's texts as items: each piece joins the first sentence that names it. A whole text used in several sentences
 *  ("Tracked companies") keeps its own field, and those sentences only quote it. */
function itemsAt(keys: readonly string[]): Item[] {
  const here = new Set(keys), used = new Set<string>(), items: Item[] = [];
  const lines = SENTENCES.filter((l) => l.some((p) => here.has(p)));
  const isPiece = (key: string) => ALL_TEXT[key].where.endsWith("part of a sentence");
  const joins = (key: string) => isPiece(key) || lines.filter((l) => l.includes(key)).length === 1;
  for (const key of keys) {
    if (used.has(key)) continue;
    const line = joins(key) ? lines.find((l) => l.includes(key)) : undefined;
    const own = line ? [...new Set(line.filter((p) => here.has(p) && !used.has(p) && joins(p)))] : [key];
    own.forEach((k) => used.add(k));
    items.push(line ? { key, line, keys: own } : { key });
  }
  return items;
}

function build(stop: string): Section[] {
  const left = itemsAt(keysAt(stop)), out: Section[] = [];
  const take = (test: (i: Item) => boolean) => { const got = left.filter(test); got.forEach((i) => left.splice(left.indexOf(i), 1)); return got; };
  const put = (name: string, items: readonly Item[], folded = false) => { if (items.length) out.push({ name, items, folded }); };

  const hand = BY_HAND[stop];
  for (const s of hand ?? []) put(s.name, s.keys.flatMap((k) => take((i) => keysOf(i).includes(k))), s.folded);
  if (!hand && stop !== "home" && !ONE_LIST.has(stop) && stop !== "menu") {
    let head = take((i) => isHead(i.key));
    if (!head.length) {
      // The page's own heading is the first one listed; the line after it is its intro.
      const at = left.findIndex((i) => kindOf(i.key) === "Heading" && !isRare(i.key)), next = left[at + 1];
      if (at >= 0) head = take((i) => i === left[at] || (i === next && !i.line && kindOf(i.key) === "Text"));
    }
    put("Header", head);
  }
  const rare = left.length > 8 && stop !== "home" && !ONE_LIST.has(stop) ? take((i) => !i.line && isRare(i.key)) : [];
  const parts = new Map<string, Item[]>();
  for (const i of left) { const name = partOf(stop, i.key); parts.set(name, [...(parts.get(name) ?? []), i]); }
  for (const [name, items] of parts) {
    if (items.length <= SPLIT_OVER) { put(name, items); continue; }
    const text = (i: Item) => !!i.line || ["Heading", "Text", "Help"].includes(kindOf(i.key)), action = (i: Item) => !text(i) && ["Button", "Link"].includes(kindOf(i.key));
    put(`${name}: headings and text`, items.filter(text));
    put(`${name}: buttons and links`, items.filter(action));
    put(`${name}: labels, choices and hints`, items.filter((i) => !text(i) && !action(i)));
  }
  put(EMPTY, rare, true);

  // The first two sections are always open. From the first one that would make the page too long, all start folded.
  let open = 0, full = false;
  return out.map((s, n) => {
    open += keysIn(s).length;
    full ||= hand ? n >= hand.length : n > 1 && open > OPEN_FIELDS;
    return { ...s, folded: s.folded || full };
  });
}

const built = new Map<string, Section[]>();
export function sectionsAt(stop: string): readonly Section[] {
  if (!built.has(stop)) built.set(stop, build(stop));
  return built.get(stop)!;
}

/** What a field is called on its page, where the section already says which part it is in. */
export function fieldLabel(key: string): string {
  const label = nameIt(key);
  return label[0].toUpperCase() + label.slice(1);
}
function nameIt(key: string): string {
  const { where } = ALL_TEXT[key], stop = stopsOf(key)[0].id;
  if (stop === "home" || stop === "menu" || ONE_LIST.has(stop)) return where;
  if (key.startsWith("steps.tool.")) return key.endsWith(".body") ? `Hint on hover: ${ALL_TEXT[key.replace(/body$/, "label")].original}` : "Tab";
  if (key.startsWith("steps.status.")) return "Where it stands";
  if (isHead(key)) return where.split(", ").slice(1).join(", ").replace(/^step \d+, /, "");
  if (key.startsWith("sections.")) return where.split(" › ").length > 2 ? where.split(" › ").slice(2).join(", ") : where.split(", ").slice(1).join(", ");
  const header = sectionsAt(stop)[0];
  if (header.name === "Header" && header.items[1]?.key === key && kindOf(key) === "Text") return "Line under the heading";
  return `${kindOf(key)}${where.endsWith("part of a sentence") ? ", part of a sentence" : ""}`;
}
