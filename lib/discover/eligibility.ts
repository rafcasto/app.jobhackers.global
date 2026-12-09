// career-ops' country_eligibility_filter (scan.mjs, #2093): many companies tag every remote role "Remote" whatever the
// countries it hires from, and the real restriction ("US-based candidates only") sits only in the description. This
// reads that text and flags a role restricted to somewhere the member doesn't list.
//
// buildCountryEligibilityFilter and countryEligibilityText are upstream's (career-ops-hq/career-ops scan.mjs @
// 6dbc19c4464dbbd53326deda877342c9899c241d, MIT License, Copyright (c) 2026 Santiago Fernández de Valderrama), ported
// to TypeScript with the same semantics. What's ours:
//   - The phrases. portals.yml ships the block commented out with three of each; those come first, then the common
//     phrasings seen on the boards the scan reads.
//   - Several countries. Upstream takes one `location.country`; a member here lists several, and a role passes when it
//     passes for any of them. No country listed → nothing is flagged (we don't know where the member is).
//   - Where it runs. Descriptions only exist on the server while a board is read, so the scan stores the matched phrase
//     on the job (BoardJob.restricted) and Explore hides flagged roles while the member's switch is on.

/** Upstream's normalizeKeywordList (scan.mjs): strings only, lowercased, trimmed, empties dropped. */
function normalizeKeywordList(value: unknown): string[] {
  if (value == null) return [];
  const arr = Array.isArray(value) ? value : [value];
  return arr.filter((k): k is string => typeof k === "string").map((k) => k.toLowerCase().trim()).filter(Boolean);
}

export interface CountryEligibilityConfig { exclusionary?: string[]; inclusive?: string[] }

/** Upstream's buildCountryEligibilityFilter: (description) => true to keep the role. */
export function buildCountryEligibilityFilter(config: CountryEligibilityConfig | null | undefined, candidateCountry: string): (description: unknown) => boolean {
  if (!config) return () => true;
  const candidateCountryLower = typeof candidateCountry === "string" ? candidateCountry.toLowerCase().trim() : "";
  if (candidateCountryLower === "united states") return () => true;
  const exclusionary = normalizeKeywordList(config.exclusionary);
  const inclusive = normalizeKeywordList(config.inclusive);
  return (description) => {
    if (typeof description !== "string" || description.trim() === "") return true;
    const lower = description.toLowerCase();
    if (exclusionary.length === 0) return true;
    if (!exclusionary.some((k) => lower.includes(k))) return true;
    if (inclusive.length > 0 && inclusive.some((k) => lower.includes(k))) return true;
    if (candidateCountryLower && lower.includes(candidateCountryLower)) return true;
    return false;
  };
}

/** Upstream's countryEligibilityText: description and eligibilityText, each when non-empty, joined by a newline. */
export function countryEligibilityText(job: { description?: unknown; eligibilityText?: unknown }): string {
  return [job?.description, job?.eligibilityText].filter((t): t is string => typeof t === "string" && t.trim() !== "").join("\n");
}

export const ELIGIBILITY_PHRASES: Required<CountryEligibilityConfig> = {
  exclusionary: [
    // templates/portals.example.yml
    "must be located in the united states", "us-based candidates only", "authorized to work in the us without sponsorship",
    // ours
    "must be based in the united states", "must reside in the united states", "must be located in the us", "must be based in the us",
    "must reside in the us", "u.s.-based candidates only", "us-based only", "u.s. only", "open to us residents only",
    "only open to candidates in the united states", "only considering candidates in the united states", "remote (us only)", "remote - us only",
    "authorized to work in the united states", "legally authorized to work in the united states", "eligible to work in the united states",
    "must be located in canada", "must be based in canada", "canada only", "must be located in the uk", "must be based in the uk", "uk only",
    "must have the right to work in the uk", "eu work permit required", "must be eligible to work in the eu",
  ],
  inclusive: [
    // templates/portals.example.yml
    "united states or canada", "north america", "canada eligible",
    // ours
    "work from anywhere", "remote worldwide", "anywhere in the world", "visa sponsorship available", "we sponsor visas",
  ],
};

const US_ALIASES = /^(us|u\.s\.?|usa|u\.s\.a\.?|united states of america|america)$/i;
/** A member's country as upstream compares it: the US's other spellings become "united states". */
const asCountry = (c: string) => (US_ALIASES.test(c.trim()) ? "united states" : c.trim().toLowerCase());

/**
 * For a scan: (job) => the exclusionary phrase that restricts it away from every listed country, or "" to keep it.
 * Empty `countries` → never flags.
 */
export function makeEligibilityJudge(countries: string[], config: CountryEligibilityConfig = ELIGIBILITY_PHRASES): (job: { description?: unknown; eligibilityText?: unknown }) => string {
  const list = [...new Set(countries.map(asCountry).filter(Boolean))];
  if (!list.length) return () => "";
  const filters = list.map((c) => buildCountryEligibilityFilter(config, c));
  const exclusionary = normalizeKeywordList(config.exclusionary);
  return (job) => {
    const text = countryEligibilityText(job);
    if (!text || filters.some((f) => f(text))) return "";
    const lower = text.toLowerCase();
    return exclusionary.find((k) => lower.includes(k)) ?? "restricted";
  };
}
