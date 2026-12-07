import { MARKETS } from "./careerops/markets.generated";

// career-ops' `language.output` and `language.modes_dir` (config/profile.yml; modes/_markets.md), from the profile's
// Narrative › Language section. Output picks the prose language; markets layer each declared market's _shared.md on
// the English canon (English workflow rules win conflicts; the first market is primary). Nothing set → nothing added,
// so the cached half of the prompt stays shared.

/** `es`, `zh-CN`, `pt-BR` — an ISO language code, as profile.yml takes it. */
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;

export interface LanguageSettings { output: string; markets: string[]; unknownMarkets: string[] }

export function languageSettings(context: Record<string, unknown> | null | undefined): LanguageSettings {
  const sec = (context?.language ?? {}) as Record<string, unknown>;
  const raw = typeof sec.output === "string" ? sec.output.trim() : "";
  const output = LANG_RE.test(raw) ? raw : "en";
  const lines = (typeof sec.markets === "string" ? sec.markets : "").split("\n").map((l) => l.trim().replace(/^modes\//, "").replace(/\/$/, "")).filter(Boolean);
  const markets: string[] = [], unknownMarkets: string[] = [];
  for (const l of lines) {
    const key = Object.keys(MARKETS).find((k) => k.toLowerCase() === l.toLowerCase());
    if (key) { if (!markets.includes(key)) markets.push(key); } else unknownMarkets.push(l);
  }
  return { output, markets, unknownMarkets };
}

/** The system block for a member's output language and markets, or null when both are the defaults. */
export function languageBlock(context: Record<string, unknown> | null | undefined, opts: { markets: boolean }): string | null {
  const { output, markets } = languageSettings(context);
  const useMarkets = opts.markets && markets.length > 0;
  if (output === "en" && !useMarkets) return null;
  const parts: string[] = ["# Output language and markets — career-ops' `language.output` and `language.modes_dir`"];
  if (output !== "en") parts.push(`\`language.output\` is \`${output}\`. Write every human-facing part of your answer — report prose, letters, emails, messages, answers, notes — in that language, whatever the posting's language; keep the posting's market terms and explain them in that language when needed (\`modes/_shared.md\`, Global Rules 6). Keep everything the portal reads exactly as the mode defines it, in English: section headings and markers the mode fixes, table headers, labels, enum values, the TRIAGE line, and every Machine Summary key and value.`);
  if (useMarkets) {
    parts.push(`\`language.modes_dir\`: ${markets.map((m) => `\`modes/${m}\` (${MARKETS[m].label})`).join(", ")}. Each market's \`_shared.md\` follows, layered on the English canon: read the English files first; English workflow rules win any conflict. ${markets.length > 1 ? `The first, \`modes/${markets[0]}\`, is primary. For each posting, which declared market's concepts apply comes from the posting's own market signals — the hiring entity's jurisdiction, the currency, the benefits and legal vocabulary; when that is genuinely ambiguous, say so in the answer and apply the primary.` : ""}`.trim());
    for (const m of markets) parts.push(`---\n\n# career-ops \`modes/${m}/_shared.md\`\n\n${MARKETS[m].shared}`);
  }
  return parts.join("\n\n");
}
