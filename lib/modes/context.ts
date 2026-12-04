// The member's Compass and Artefacts, as the modes receive them: JSON with every key in a stable order
// (so the cached half of the prompt stays byte-identical across calls) and a size cap that trims the
// longest fields first instead of cutting the JSON off mid-way.

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** Recursively sort object keys. `JSON.stringify(v, keysArray)` must NOT be used for this: a key array is an allow-list applied at every level. */
export function stableStringify(value: unknown, indent = 1): string {
  const sort = (v: unknown): Json => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]));
    if (v === undefined) return null;
    return v as Json;
  };
  return JSON.stringify(sort(value), null, indent);
}

/** Trim the longest string fields until the whole fits in `maxChars`, marking each cut. Never cuts the JSON itself. */
export function fitContext(context: Record<string, unknown>, maxChars: number): { json: string; trimmed: string[] } {
  const trimmed: string[] = [];
  const copy = JSON.parse(JSON.stringify(context ?? {})) as Record<string, Record<string, unknown>>;
  let json = stableStringify(copy);
  for (let guard = 0; json.length > maxChars && guard < 50; guard++) {
    // The longest string field anywhere two levels deep (section.field).
    let longest: { s: string; f: string; len: number } | null = null;
    for (const [s, fields] of Object.entries(copy)) {
      if (!fields || typeof fields !== "object") continue;
      for (const [f, v] of Object.entries(fields)) if (typeof v === "string" && (!longest || v.length > longest.len)) longest = { s, f, len: v.length };
    }
    if (!longest || longest.len < 2_000) break;
    const over = json.length - maxChars;
    const keep = Math.max(1_000, longest.len - over - 80);
    copy[longest.s][longest.f] = `${(copy[longest.s][longest.f] as string).slice(0, keep)}\n\n[… cut here for length: ${longest.len - keep} characters of ${longest.s}.${longest.f} not shown]`;
    trimmed.push(`${longest.s}.${longest.f}`);
    json = stableStringify(copy);
  }
  return { json, trimmed };
}

export function contextText(context: Record<string, unknown>, maxChars: number): string {
  const { json, trimmed } = fitContext(context, maxChars);
  return `The member's Compass and Artefacts, as JSON (every section is an object of field → text; empty strings are blanks; "master-cv.cv" is the Master CV in Markdown):\n${json}${trimmed.length ? `\n\n(Fields shortened to fit: ${trimmed.join(", ")}.)` : ""}`;
}
