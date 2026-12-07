import { MARKETS } from "./careerops/markets.generated";

// career-ops' `language.output` and `language.modes_dir` (config/profile.yml; modes/_markets.md), from the profile's
// Narrative › Language section. Output picks the prose language; markets layer each declared market's _shared.md on
// the English canon (English workflow rules win conflicts; the first market is primary), and the primary market's own
// evaluation mode (`angebot.md`, `offre.md`, …) or apply mode (`bewerben.md`, …) on top of the English one, as
// modes/_markets.md says: read the English file first, then the market's; English workflow rules win conflicts. The
// report format the portal reads stays the English one. Nothing set → nothing added, so the cached half stays shared.

/** `es`, `zh-CN`, `pt-BR` — an ISO language code, as profile.yml takes it. */
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;

export interface LanguageSettings { output: string; markets: string[]; unknownMarkets: string[] }

/** modes/_markets.md: `modes` itself is a valid list entry — the default/global rules for a target market with no
 *  localized directory. It counts as a declared market; first, it keeps `modes/oferta.md`; `_shared.md` is the baseline
 *  already loaded, never added again. */
export const GLOBAL_MARKET = "modes";
const isGlobal = (m: string) => m === GLOBAL_MARKET;
const marketName = (m: string) => (isGlobal(m) ? "`modes` (the global rules — a market with no localized set)" : `\`modes/${m}\` (${MARKETS[m].label})`);

export function languageSettings(context: Record<string, unknown> | null | undefined): LanguageSettings {
  const sec = (context?.language ?? {}) as Record<string, unknown>;
  const raw = typeof sec.output === "string" ? sec.output.trim() : "";
  const output = LANG_RE.test(raw) ? raw : "en";
  const lines = (typeof sec.markets === "string" ? sec.markets : "").split("\n").map((l) => l.trim().replace(/\/$/, "").replace(/^modes\//, "")).filter(Boolean);
  const markets: string[] = [], unknownMarkets: string[] = [];
  for (const l of lines) {
    const key = l.toLowerCase() === GLOBAL_MARKET ? GLOBAL_MARKET : Object.keys(MARKETS).find((k) => k.toLowerCase() === l.toLowerCase());
    if (key) { if (!markets.includes(key)) markets.push(key); } else unknownMarkets.push(l);
  }
  return { output, markets, unknownMarkets };
}

/** The system block for a member's output language and markets, or null when both are the defaults. */
export function languageBlock(context: Record<string, unknown> | null | undefined, opts: { markets: boolean; modeFile?: "evaluation" | "apply" }): string | null {
  const { output, markets } = languageSettings(context);
  // A lone `modes` is the default itself: nothing to layer.
  const useMarkets = opts.markets && markets.length > 0 && !(markets.length === 1 && isGlobal(markets[0]));
  if (output === "en" && !useMarkets) return null;
  const parts: string[] = ["# Output language and markets — career-ops' `language.output` and `language.modes_dir`"];
  if (output !== "en") parts.push(`\`language.output\` is \`${output}\`. Write every human-facing part of your answer — report prose, letters, emails, messages, answers, notes — in that language, whatever the posting's language; keep the posting's market terms and explain them in that language when needed (\`modes/_shared.md\`, Global Rules 6). Keep everything the portal reads exactly as the mode defines it, in English: section headings and markers the mode fixes, table headers, labels, enum values, the TRIAGE line, and every Machine Summary key and value.`);
  if (useMarkets) {
    parts.push(`\`language.modes_dir\`: ${markets.map(marketName).join(", ")}. Each localized market's \`_shared.md\` follows, layered on the English canon: read the English files first; English workflow rules win any conflict.${markets.some(isGlobal) ? " `modes` is the global rules for a declared market with no localized set: the English `modes/_shared.md` above is its baseline, not added again." : ""} ${markets.length > 1 ? `The first, ${isGlobal(markets[0]) ? "`modes`" : `\`modes/${markets[0]}\``}, is primary. For each posting, which declared market's concepts apply comes from the posting's own market signals — the hiring entity's jurisdiction, the currency, the benefits and legal vocabulary; when that is genuinely ambiguous, say so in the answer and apply the primary.` : ""}`.trim());
    for (const m of markets) if (!isGlobal(m)) parts.push(`---\n\n# career-ops \`modes/${m}/_shared.md\`\n\n${MARKETS[m].shared}`);
    // `modes` first supplies `modes/oferta.md` (and `apply.md`) — the English mode already above.
    if (opts.modeFile && !isGlobal(markets[0])) {
      const primary = markets[0];
      const f = MARKETS[primary][opts.modeFile];
      const english = opts.modeFile === "evaluation" ? "`modes/oferta.md`" : "`modes/apply.md`";
      parts.push(`---\n\n# career-ops \`modes/${primary}/${f.file}\` — the primary market's ${opts.modeFile === "evaluation" ? "evaluation" : "apply"} mode\n\nLayered on ${english} above, as \`modes/_markets.md\` says: apply its market rules — local vocabulary, employment law, contract types, compensation conventions, what to check in a posting from this market — when the posting's own market signals point to \`modes/${primary}\`. The English file wins any conflict on workflow, and on everything the portal reads: the report format, section headings, tables, labels, the Machine Summary and its keys and values stay exactly as the English mode defines them. Never write a section this file adds in place of one the English format requires; fold its checks into the English blocks.\n\n${f.text}`);
    }
  }
  return parts.join("\n\n");
}
