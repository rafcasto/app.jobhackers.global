import type { TabItem } from "@/components/shell/MobileChrome";
import { ADD_JOB_LABEL, NAV, SETTINGS_LABEL, tabItems, type NavTab } from "@/lib/nav";
import { groupKey, phoneKey, rowKey, tabKey } from "./keys";
import type { Say, TextDef, TextDefs } from "./types";

// The menu's editable text. The originals are read from lib/nav.ts, so the two can't drift apart.

const defs: Record<string, TextDef> = {};
for (const s of NAV) {
  if (s.group) defs[groupKey(s.group)] ??= { where: "Sidebar heading", original: s.group, max: 26 };
  defs[rowKey(s.key)] = { where: "Sidebar item", original: s.label, max: 26 };
}
for (const s of NAV) for (const t of s.tabs ?? []) defs[tabKey(t.key)] = { where: `Tab under ${s.label}`, original: t.label, max: 24 };
for (const t of tabItems("")) defs[phoneKey(t.key)] = { where: "Phone bottom bar", original: t.label, max: 10 };
defs["menu.add-job"] = { where: "Sidebar button", original: ADD_JOB_LABEL, max: 24 };
defs["menu.settings"] = { where: "Sidebar, bottom", original: SETTINGS_LABEL, max: 26 };
defs["menu.sign-out"] = { where: "Sidebar, bottom", original: "Sign out", max: 26 };

export const MENU_TEXT: TextDefs = defs;

export const sayRows = (items: readonly TabItem[], say: Say): TabItem[] =>
  items.map((i) => ({ ...i, label: say(rowKey(i.key), i.label), group: i.group && say(groupKey(i.group), i.group) }));
export const sayPhone = (items: readonly TabItem[], say: Say): TabItem[] => items.map((i) => ({ ...i, label: say(phoneKey(i.key), i.label) }));
export const sayTabs = <T extends NavTab>(tabs: readonly T[], say: Say): T[] => tabs.map((t) => ({ ...t, label: say(tabKey(t.key), t.label) }));

// A page header's crumb ("Find & Apply › Apply › Tailor outreach") names the same groups and rows, so it follows them.
const CRUMB = new Map<string, string>(NAV.flatMap((s) => [[s.label, rowKey(s.key)], ...(s.group ? [[s.group, groupKey(s.group)]] : [])] as [string, string][]));
export const sayCrumb = (crumb: string, say: Say): string =>
  crumb.split(" › ").map((part) => { const key = CRUMB.get(part); return key ? say(key, part) : part; }).join(" › ");
