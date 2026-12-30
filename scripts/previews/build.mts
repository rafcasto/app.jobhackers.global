// Draws the real screens with a made-up member's data and keeps the result as plain HTML, every editable text marked.
// The editor fills in the current wording (components/editor/SnapshotPreview.tsx). Nothing here runs in the app, and the
// screens' own code isn't changed for it. Run after changing one of these screens: npm run sync:previews
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { ALL_TEXT } from "../../lib/text/registry";
import { TODAY } from "./sample";
import type { Page } from "./scenes";

const ROOT = resolve(import.meta.dirname, "../.."), STUBS = join(ROOT, "scripts/previews/stubs.tsx");
/** Modules that reach outside, by how they are imported. */
const OUTSIDE = /^(firebase\/.*|next\/(navigation|link|image)|.*\/(AuthProvider|firestore\/db|firebase\/client|extension\/bridge))$/;

/** `keys`: the texts a page's shots hold, by the number they are marked with. `home`: the shot that shows each. */
export interface Preview { keys: string[]; home: number[]; shots: { name: string; html: string }[] }
export const PAGES = ["board", "kit", "followups"] as const satisfies readonly Page[];
export const fileOf = (p: Page) => join(ROOT, `lib/text/previews/${p}.json`);

type Local = Record<string, (locale?: unknown, o?: unknown) => string>;
const LOCAL: [Local, string][] = [...["toLocaleString", "toLocaleDateString", "toLocaleTimeString"].map((n): [Local, string] => [Date.prototype as unknown as Local, n]), [Number.prototype as unknown as Local, "toLocaleString"]];

// Private-use characters around each text and each value the app fills in, so they survive being joined into sentences.
const OPEN = "\uE000", BODY = "\uE001", CLOSE = "\uE002", VALUE = "\uE003", IS = "\uE004", END = "\uE005";
const KEYS = Object.keys(ALL_TEXT);
const NAMES = [...new Set(KEYS.flatMap((k) => [...ALL_TEXT[k].original.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1])))];
const marked = Object.fromEntries(KEYS.map((k, i) => [k, `${OPEN}${i}${BODY}${ALL_TEXT[k].original.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, n: string) => `${VALUE}${NAMES.indexOf(n)}${IS}${whole}${END}`)}${CLOSE}`]));
const bare = (s: string) => s.replace(/[\uE000\uE003]\d+[\uE001\uE004]|[\uE002\uE005]/g, "");
/** A value can itself be an editable text (a step's name in "Next: …"). It is that text's to mark, elsewhere. */
const flat = (s: string) => s.replace(new RegExp(`(${VALUE}\\d+${IS})([^${END}]*)${END}`, "g"), (_m, head: string, inner: string) => head + bare(inner) + END);
const TEXT = new RegExp(`${OPEN}(\\d+)${BODY}([^${CLOSE}]*)${CLOSE}`, "g");
const valuesIn = (s: string) => Object.fromEntries([...s.matchAll(new RegExp(`${VALUE}(\\d+)${IS}([^${END}]*)${END}`, "g"))].map((m) => [NAMES[Number(m[1])], bare(m[2])]));

export async function buildPreviews(): Promise<Record<Page, Preview>> {
  const dir = mkdtempSync(join(tmpdir(), "previews-")), file = join(dir, "scenes.mjs");
  try {
    await build({
      entryPoints: [join(ROOT, "scripts/previews/scenes.tsx")], outfile: file, bundle: true, platform: "browser", format: "esm", jsx: "automatic", logLevel: "error", tsconfig: join(ROOT, "tsconfig.json"),
      define: { "process.env.NODE_ENV": '"development"', "process.env.NEXT_PUBLIC_MAIL_PROVIDERS": '"gmail"' },
      plugins: [{ name: "outside", setup: (b) => { b.onResolve({ filter: OUTSIDE }, () => ({ path: STUBS })); } }],
    });
    const dom = new JSDOM("<!doctype html><body></body>", { url: "https://preview.example/", pretendToBeVisual: true }), w = dom.window;
    const now = Date.parse(`${TODAY}T09:00:00Z`), RealDate = Date;
    class FixedDate extends RealDate { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(now); } static now() { return now; } }
    const globals: Record<string, unknown> = { window: w, document: w.document, localStorage: w.localStorage, HTMLElement: w.HTMLElement, Element: w.Element, Node: w.Node, Event: w.Event, CustomEvent: w.CustomEvent, KeyboardEvent: w.KeyboardEvent, MouseEvent: w.MouseEvent, FileReader: w.FileReader, HTMLInputElement: w.HTMLInputElement, DOMParser: w.DOMParser,
      navigator: w.navigator, requestAnimationFrame: w.requestAnimationFrame.bind(w), cancelAnimationFrame: w.cancelAnimationFrame.bind(w), getComputedStyle: w.getComputedStyle.bind(w), fetch: null, CSS: { escape: (s: string) => s },
      IS_REACT_ACT_ENVIRONMENT: true, Date: FixedDate, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
    // Timers a screen leaves behind ("Copied" for two seconds) must not fire once the page is gone.
    const timers: NodeJS.Timeout[] = [], later = globalThis.setTimeout, every = globalThis.setInterval;
    globals.setTimeout = (...a: Parameters<typeof later>) => { const t = later(...a); timers.push(t); return t; };
    globals.setInterval = (...a: Parameters<typeof every>) => { const t = every(...a); timers.push(t); return t; };
    // React's act() opens a message port per call and leaves it open, which would keep this process running.
    const channels: MessageChannel[] = [], Channel = globalThis.MessageChannel;
    globals.MessageChannel = class extends Channel { constructor() { super(); channels.push(this); } };
    const before = Object.fromEntries(Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
    // The same dates and numbers whatever this computer's language and time zone.
    const zone = process.env.TZ, plain = LOCAL.map(([proto, name]) => [proto, name, proto[name]] as const);
    process.env.TZ = "UTC";
    for (const [proto, name, was] of plain) proto[name] = function (this: unknown, locale?: unknown, o?: unknown) { return was.call(this, locale ?? "en-US", o); };
    for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    Object.assign(w, { matchMedia: globals.matchMedia }); w.Element.prototype.scrollIntoView = () => {}; Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async () => {} } }); w.scrollTo = (() => {}) as typeof w.scrollTo;
    try {
      const { SCENES, draw } = (await import(pathToFileURL(file).href)) as typeof import("./scenes");
      const out = {} as Record<Page, Preview>;
      for (const page of PAGES) {
        const keys: string[] = [], home: number[] = [], shots: Preview["shots"] = [];
        for (const s of SCENES.filter((x) => x.page === page)) {
          const known = keys.length;
          const index = (i: string) => { const k = KEYS[Number(i)], at = keys.indexOf(k); return at >= 0 ? at : (home.push(shots.length), keys.push(k) - 1); };
          const html = await draw(s, marked, (el) => keep(el.cloneNode(true) as HTMLElement, index));
          if (keys.length > known) shots.push({ name: s.name, html }); // a scene that adds no text isn't kept
        }
        out[page] = { keys, home, shots };
      }
      return out;
    } finally {
      if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
      for (const [proto, name, was] of plain) proto[name] = was;
      for (const t of timers) clearTimeout(t);
      for (const c of channels) c.port1.close();
      for (const [k, d] of Object.entries(before)) if (d) Object.defineProperty(globalThis, k, d); else delete (globalThis as Record<string, unknown>)[k];
      w.close();
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The drawn page as HTML that does nothing: no links, no fields to type in, no pictures to fetch, each text in a marked span. */
function keep(root: HTMLElement, index: (i: string) => number): string {
  const doc = root.ownerDocument, body = doc.createElement("div");
  if (root.getAttribute("role") === "dialog") body.append(root); else body.append(...root.childNodes);
  for (const el of body.querySelectorAll("script, style, img, iframe, link")) el.remove();
  // An open sheet scrolls inside itself; here it is drawn at its full height.
  if (root.getAttribute("role") === "dialog") for (const el of [root, ...root.querySelectorAll("*")]) for (const c of [...el.classList]) if (/^(\w+:)?(overflow-y-auto|min-h-0|max-h-.*|h-(full|screen|dvh))$/.test(c)) el.classList.remove(c);
  // Boxes that size themselves to their text measured nothing here: give them their lines instead.
  for (const el of body.querySelectorAll("textarea")) if (el.style.height) { el.style.height = ""; el.rows = Math.max(3, el.value.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 80)), 0)); }
  for (const el of body.querySelectorAll("form")) { const div = doc.createElement("div"); div.className = el.className; div.append(...el.childNodes); el.replaceWith(div); }
  for (const el of body.querySelectorAll<HTMLElement>("*")) {
    if ("value" in el && el.matches("input, textarea")) { const v = bare(String((el as HTMLInputElement).value)); if (el.tagName === "TEXTAREA") el.textContent = v; else if (!el.matches("[type=checkbox], [type=radio], [type=file]")) el.setAttribute("value", v); el.setAttribute("readonly", ""); }
    if (el.matches("a, button, input, textarea, select, summary, [tabindex]")) el.setAttribute("tabindex", "-1");
    for (const { name, value: raw } of [...el.attributes]) {
      const value = flat(raw);
      if (/^(href|on.*|id|for|name|role|form|autofocus|aria-.*|action|target|rel|src|srcset)$/.test(name) || name.startsWith("data-")) { el.removeAttribute(name); if (name !== "placeholder") continue; }
      const m = [...value.matchAll(TEXT)][0];
      if (m && (name === "placeholder" || name === "title")) { el.setAttribute(name === "title" ? "data-h" : "data-p", String(index(m[1]))); const v = valuesIn(m[2]); if (Object.keys(v).length) el.setAttribute("data-v", JSON.stringify(v)); }
      if (name === "title") el.removeAttribute(name); else if (raw !== bare(value)) el.setAttribute(name, bare(value));
    }
  }
  const walk = doc.createTreeWalker(body, 4), nodes: Text[] = [];
  while (walk.nextNode()) nodes.push(walk.currentNode as Text);
  for (const n of nodes) {
    if (!n.data.includes(OPEN)) continue;
    n.data = flat(n.data);
    const parts: (string | Node)[] = [];
    let from = 0;
    for (const m of n.data.matchAll(TEXT)) {
      if (m.index > from) parts.push(bare(n.data.slice(from, m.index)));
      from = m.index + m[0].length;
      const option = n.parentElement!.tagName === "OPTION", el = option ? n.parentElement! : doc.createElement("span"), values = valuesIn(m[2]);
      el.setAttribute("data-t", String(index(m[1])));
      if (Object.keys(values).length) el.setAttribute("data-v", JSON.stringify(values));
      if (!option) el.textContent = bare(m[2]);
      parts.push(option ? bare(m[2]) : el);
    }
    if (from < n.data.length) parts.push(bare(n.data.slice(from)));
    n.replaceWith(...parts);
  }
  return bare(body.innerHTML);
}
