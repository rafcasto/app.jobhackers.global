// A .docx, read as Markdown rather than raw text. career-ops' files (cv.md, article-digest.md, _profile.md) are
// Markdown, and members often keep them as Word documents: mammoth's raw text drops the headings cv.md's parsers
// read ("## Experience", "### Company"), and its own Markdown writer flattens every table into one paragraph per
// cell. So the document goes through mammoth's HTML, whose tag set is small and well-formed, and this turns that
// HTML into GitHub-flavoured Markdown: headings, bold / italic, links, nested lists, and tables as pipe tables.

interface El { tag: string; attrs: string; children: Node[] }
type Node = El | string;

const VOID = new Set(["br", "img", "hr"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function parse(html: string): El {
  const root: El = { tag: "root", attrs: "", children: [] };
  const stack: El[] = [root];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const top = stack[stack.length - 1];
    if (m[4] !== undefined) { top.children.push(decodeEntities(m[4])); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      // Close the nearest open element of this tag; ignore a stray closer.
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    const el: El = { tag, attrs: m[3] ?? "", children: [] };
    top.children.push(el);
    if (!VOID.has(tag) && !/\/\s*$/.test(el.attrs)) stack.push(el);
  }
  return root;
}

const attr = (el: El, name: string) => decodeEntities(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i").exec(el.attrs)?.[1] ?? "");

/** Wrap with a marker, keeping the whitespace outside it ("**Note: **x" is not bold in Markdown). */
function wrap(text: string, mark: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : text;
}

const STYLES = new Set(["strong", "b", "em", "i", "s", "del"]);
/** Word splits one bold phrase into several runs; mammoth writes each as its own <strong>. Join neighbours of one style. */
function coalesce(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (typeof n !== "string" && typeof prev !== "string" && prev && STYLES.has(n.tag) && n.tag === prev.tag) out[out.length - 1] = { ...prev, children: [...prev.children, ...n.children] };
    else out.push(n);
  }
  return out;
}

function inline(nodes: Node[], inCell = false): string {
  let out = "";
  for (const n of coalesce(nodes)) {
    if (typeof n === "string") { out += n; continue; }
    const body = () => inline(n.children, inCell);
    switch (n.tag) {
      case "strong": case "b": out += wrap(body(), "**"); break;
      case "em": case "i": out += wrap(body(), "*"); break;
      case "s": case "del": out += wrap(body(), "~~"); break;
      case "br": out += inCell ? " " : "\n"; break;
      case "img": break;
      case "a": {
        const href = attr(n, "href"), text = body();
        out += href && !href.startsWith("#") && text.trim() && text.trim() !== href ? `[${text.trim()}](${href})` : text;
        break;
      }
      // A paragraph or list inside an inline context (a table cell, a list item): its text, separated.
      case "p": out += (out && !/\s$/.test(out) ? " " : "") + body(); break;
      default: out += body();
    }
  }
  // Adjacent runs of the same style ("**a****b**") read as one.
  return out.replace(/\*\*\*\*/g, "").replace(/~~~~/g, "");
}

const clean = (s: string) => s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();

function list(el: El, depth: number): string {
  const ordered = el.tag === "ol";
  const lines: string[] = [];
  let i = 0;
  for (const li of el.children) {
    if (typeof li === "string" || li.tag !== "li") continue;
    i++;
    const own = li.children.filter((c) => typeof c === "string" || (c.tag !== "ul" && c.tag !== "ol"));
    const text = clean(inline(own)).replace(/\n/g, " ");
    lines.push(`${"  ".repeat(depth)}${ordered ? `${i}.` : "-"} ${text}`);
    for (const c of li.children) if (typeof c !== "string" && (c.tag === "ul" || c.tag === "ol")) lines.push(list(c, depth + 1));
  }
  return lines.join("\n");
}

function table(el: El): string {
  const rows: string[][] = [];
  const walk = (e: El) => {
    for (const c of e.children) {
      if (typeof c === "string") continue;
      if (c.tag === "tr") rows.push(c.children.filter((x): x is El => typeof x !== "string" && (x.tag === "td" || x.tag === "th")).map((cell) => clean(inline(cell.children, true)).replace(/\n/g, " ").replace(/\|/g, "\\|")));
      else walk(c);
    }
  };
  walk(el);
  if (rows.length === 0) return "";
  const cols = Math.max(...rows.map((r) => r.length));
  const line = (r: string[]) => `| ${Array.from({ length: cols }, (_, i) => r[i] ?? "").join(" | ")} |`;
  return [line(rows[0]), `|${" --- |".repeat(cols)}`, ...rows.slice(1).map(line)].join("\n");
}

function blocks(el: El): string[] {
  const out: string[] = [];
  let run: Node[] = [];
  const flush = () => { const t = clean(inline(run)); if (t) out.push(t); run = []; };
  for (const n of el.children) {
    if (typeof n === "string" || !/^(h[1-6]|p|ul|ol|table|thead|tbody|div|blockquote|hr)$/.test(n.tag)) { run.push(n); continue; }
    flush();
    const h = /^h([1-6])$/.exec(n.tag);
    if (h) { const t = clean(inline(n.children)).replace(/\n/g, " "); if (t) out.push(`${"#".repeat(Number(h[1]))} ${t}`); }
    else if (n.tag === "p") { const t = clean(inline(n.children)); if (t) out.push(t); }
    else if (n.tag === "ul" || n.tag === "ol") { const t = list(n, 0); if (t) out.push(t); }
    else if (n.tag === "table") { const t = table(n); if (t) out.push(t); }
    else if (n.tag === "hr") out.push("---");
    else if (n.tag === "blockquote") { const t = blocks(n).join("\n\n"); if (t) out.push(t.split("\n").map((l) => `> ${l}`).join("\n")); }
    else out.push(...blocks(n));
  }
  flush();
  return out;
}

/** mammoth's HTML → Markdown. */
export function htmlToMarkdown(html: string): string {
  return blocks(parse(html)).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
