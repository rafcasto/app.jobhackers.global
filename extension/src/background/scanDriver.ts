// The scan's hands: Chrome/Firefox tabs, optional host permissions, the settle script, the API. Everything the
// orchestrator (scan.ts) needs from a browser, behind the ScanDriver interface so the orchestrator stays testable.

import { ext } from "../shared/browser";
import { settleAndSnapshot } from "../content/settle";
import { SCAN_DEFAULTS } from "../../../lib/extension/contract";
import { capture, readBoards } from "./api";
import type { PageSnapshot, ScanDriver } from "./scan";

const pattern = (origin: string) => `${origin}/*`;

/** Wait for this tab to finish loading its next page, or time out. */
function waitForComplete(tabId: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ext.tabs.onUpdated.removeListener(on); ext.tabs.onRemoved.removeListener(gone); reject(new Error("the page took too long to load")); }, timeoutMs);
    const on = (id: number, info: chrome.tabs.OnUpdatedInfo) => { if (id === tabId && info.status === "complete") { clearTimeout(timer); ext.tabs.onUpdated.removeListener(on); ext.tabs.onRemoved.removeListener(gone); resolve(); } };
    const gone = (id: number) => { if (id === tabId) { clearTimeout(timer); ext.tabs.onUpdated.removeListener(on); ext.tabs.onRemoved.removeListener(gone); reject(new Error("the tab was closed")); } };
    ext.tabs.onUpdated.addListener(on);
    ext.tabs.onRemoved.addListener(gone);
  });
}

export function browserDriver({ gesture = false }: { gesture?: boolean } = {}): ScanDriver {
  return {
    hasPermission: (origin) => ext.permissions.contains({ origins: [pattern(origin)] }),
    // permissions.request needs a user gesture; a scheduled scan has none and must not try.
    requestPermission: gesture ? (origin) => ext.permissions.request({ origins: [pattern(origin)] }) : undefined,
    openTab: async () => {
      const tab = await ext.tabs.create({ url: "about:blank", active: false });
      if (tab.id === undefined) throw new Error("couldn't open a tab");
      return tab.id;
    },
    closeTab: (tabId) => ext.tabs.remove(tabId),
    goTo: async (tabId, url, timeoutMs) => {
      const t0 = Date.now();
      const loaded = waitForComplete(tabId, timeoutMs);
      await ext.tabs.update(tabId, { url });
      await loaded;
      const left = Math.max(1_000, timeoutMs - (Date.now() - t0));
      const [r] = await ext.scripting.executeScript({ target: { tabId }, func: settleAndSnapshot, args: [SCAN_DEFAULTS.quietMs, Math.min(SCAN_DEFAULTS.settleMaxMs, left)] });
      const page = r?.result as PageSnapshot | undefined;
      if (!page?.html) throw new Error("couldn't read the page once it loaded");
      return page;
    },
    capture,
    readApi: readBoards,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}
