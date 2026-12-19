// The member's profile, CV and story bank, as the modes receive them: JSON with every key in a stable order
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

/** The stored section keys, named as career-ops' files name them — so every mode reads the JSON in career-ops' terms. */
export const PROFILE_KEY_LEGEND = [
  "contact.* = profile.yml candidate (name, email, phone, linkedin, github, portfolio, location)",
  "headline.headline = narrative.headline",
  "story.story = narrative.exit_story (_profile.md: Your Exit Narrative)",
  "competencies.competencies = narrative.superpowers",
  "proof.proof = narrative.proof_points (one per line: Name — hero metric — URL)",
  "digest.digest = article-digest.md (Markdown, one ## per project: hero metrics, architecture, key decisions, role — for a project's metrics it takes precedence over cv.md)",
  "roles.role / roles.archetypes / roles.framing = target_roles.primary / target_roles.archetypes / _profile.md Your Adaptive Framing",
  "seniority.seniority / seniority.calibration = _profile.md Your Natural Level & Company-Stage Calibration",
  "salary.range / salary.currency / salary.floor / salary.script = compensation.target_range / currency / minimum / _profile.md Your Negotiation Scripts",
  "location.city / location.timezone / location.policy = location.city (every place the member would be based, one per line, home first; empty → contact.location) / location.timezone / _profile.md Your Location Policy",
  "work-rights.authorizedIn / needsSponsorship / rights = location.authorized_in / needs_sponsorship / visa_status",
  "company-type.culture = culture_screen.require",
  "boundaries.never / boundaries.redFlags / boundaries.blacklist = dealbreakers / red flags / data/blacklist.md",
  "priority.companies = _brief.md Priority Override List",
  "master-cv.cv = cv.md (Markdown)",
  "story-bank.stories = interview-prep/story-bank.md",
  "voice-dna.dna = voice-dna.md (optional; modes/_writing.md's Voice DNA)",
  "language.output / language.markets = profile.yml language.output / language.modes_dir (one market directory per line, primary first)",
].join("\n");

/** Sections kept out of every mode's context: the LinkedIn profile is no longer part of the portal (stored data is left as it is). */
const NOT_SENT = ["linkedin-profile"];

export function contextText(context: Record<string, unknown>, maxChars: number): string {
  const { json, trimmed } = fitContext(Object.fromEntries(Object.entries(context ?? {}).filter(([k]) => !NOT_SENT.includes(k))), maxChars);
  return `The member's profile, cv.md and story bank, as JSON (every section is an object of field → text; empty strings are blanks). Key legend — stored key = career-ops name:\n${PROFILE_KEY_LEGEND}\n\n${json}${trimmed.length ? `\n\n(Fields shortened to fit: ${trimmed.join(", ")}.)` : ""}`;
}
