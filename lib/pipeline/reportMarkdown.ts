// Display-only tidy-up of an evaluation report's markdown. The report text the model wrote is stored untouched;
// this runs just before rendering.
//
// 1. The Importance column shows the level alone — "critical (structural)" reads "critical".
// 2. The note under a capped requirements table ("+7 lower-importance requirements not listed") becomes the
//    table's last row instead of a stray sentence after it.

const isRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isDivider = (line: string) => /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(line);
const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const row = (cs: string[]) => `| ${cs.join(" | ")} |`;

const LOWER = /lower[-\s]importance/i;

/** "`+7 lower-importance requirements not listed`" → { count: "7", rest: "" }; "Lower-importance: A, B" → { rest: "A, B" }. */
function parseLowerNote(line: string): { count: string | null; rest: string } | null {
  const plain = line.trim().replace(/^[>*_\s-]+|[*_\s]+$/g, "").replace(/`/g, "").replace(/^\(|\)$/g, "").trim();
  if (!LOWER.test(plain) || plain.length > 400) return null;
  const count = plain.match(/\+?\s*(\d+)/)?.[1] ?? null;
  const afterColon = plain.includes(":") ? plain.slice(plain.indexOf(":") + 1).trim() : "";
  return { count, rest: afterColon.replace(/\|/g, "\\|") };
}

export function tidyReport(markdown: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    // A table starts with a header row followed by a divider.
    if (!(isRow(lines[i]) && i + 1 < lines.length && isDivider(lines[i + 1]))) { out.push(lines[i]); i++; continue; }
    const header = cells(lines[i]);
    const imp = header.findIndex((h) => /^importance$/i.test(h.replace(/[*_]/g, "")));
    out.push(lines[i], lines[i + 1]);
    i += 2;
    while (i < lines.length && isRow(lines[i])) {
      if (imp < 0) { out.push(lines[i]); i++; continue; }
      const cs = cells(lines[i]);
      if (cs[imp] !== undefined) cs[imp] = cs[imp].replace(/\s*\([^)]*\)\s*$/, "").trim();
      out.push(row(cs));
      i++;
    }
    if (imp < 0) continue;

    // The capped-table note: the next non-blank line, if it is about lower-importance requirements.
    let j = i;
    while (j < lines.length && lines[j].trim() === "") j++;
    const note = j < lines.length ? parseLowerNote(lines[j]) : null;
    if (!note) continue;
    const cs = header.map(() => "—");
    cs[0] = note.rest || (note.count ? `+${note.count} more requirements` : "More requirements");
    cs[imp] = "lower";
    const evidence = header.findIndex((h) => /evidence|gap/i.test(h));
    if (evidence > 0 && evidence !== imp) cs[evidence] = "Not assessed in detail";
    out.push(row(cs));
    i = j + 1;
  }
  return out.join("\n");
}
