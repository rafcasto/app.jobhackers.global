import { parseDocument } from "yaml";
import { findSection } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";
import type { Proposal, SourceKind } from "./targets";

// career-ops' two YAML files, read key by key in the browser — no model. profile.yml fills Narrative and Targets
// (career-ops' config/profile.yml keys, plus a few for fields career-ops keeps in _profile.md); portals.yml fills
// Target companies. The key map is docs/CAREEROPS_MAPPING.md; the templates in public/templates/ show every key.
// A value copied from the member's own file is high confidence. A file that isn't valid YAML proposes nothing:
// the member gets the parser's line and column instead.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const scalar = (v: unknown): string => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "Yes" : "No") : "";
/** The first key present, so career-ops' name and the template's alias both work. */
const pick = (o: unknown, ...keys: string[]): unknown => { if (!isObj(o)) return undefined; for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k]; return undefined; };
/** A list as lines: a YAML list, or a block of text already one item per line. */
const lines = (v: unknown, item: (x: unknown) => string = scalar): string => {
  if (Array.isArray(v)) return v.map(item).filter(Boolean).join("\n");
  return scalar(v);
};
const enabled = (x: unknown) => !isObj(x) || x.enabled !== false;

export class YamlImportError extends Error {}

function parseYaml(text: string, file: string): Obj {
  const doc = parseDocument(text, { prettyErrors: true });
  if (doc.errors.length) throw new YamlImportError(`${file} isn't valid YAML, so nothing was read from it: ${doc.errors[0].message.split("\n")[0].replace(/:\s*$/, "")}. Fix that line and add the file again.`);
  const root = doc.toJS() as unknown;
  if (!isObj(root)) throw new YamlImportError(`${file} has no keys in it. Start from the template.`);
  return root;
}

// ---- profile.yml ----

const FIT: Record<string, string> = { primary: "my main target", main: "my main target", secondary: "a backup option", backup: "a backup option", adjacent: "an adjacent option" };
/** One archetype as the Archetypes field's own style: name, level, main target or backup, the titles it covers, what's not wanted. */
function archetypeLine(a: unknown): string {
  if (!isObj(a)) return scalar(a);
  const name = scalar(pick(a, "name", "archetype"));
  const level = scalar(pick(a, "level"));
  const fitRaw = scalar(pick(a, "fit", "priority"));
  const fit = FIT[fitRaw.toLowerCase()] ?? fitRaw;
  const titles = lines(pick(a, "titles", "analog_titles", "roles")).split("\n").filter(Boolean);
  const avoid = lines(pick(a, "not", "avoid", "exclude")).split("\n").filter(Boolean);
  const notes = scalar(pick(a, "notes", "description"));
  let out = [name, level, fit].filter(Boolean).join(", ");
  if (titles.length) out += `: roles like ${titles.join(", ")}`;
  out += ".";
  if (avoid.length) out += ` Not ${avoid.join(", ")}.`;
  if (notes) out += ` ${notes}`;
  return out === "." ? "" : out;
}
const proofLine = (p: unknown): string => {
  if (!isObj(p)) return scalar(p);
  return [scalar(pick(p, "name", "title")), scalar(pick(p, "hero_metric", "metric")), scalar(pick(p, "url", "link"))].filter(Boolean).join(" — ");
};
const framingLine = (f: unknown): string => {
  if (!isObj(f)) return scalar(f);
  const arch = scalar(pick(f, "archetype", "name")), emph = scalar(pick(f, "emphasise", "emphasize", "emphasis")), proof = scalar(pick(f, "proof"));
  return arch ? `${arch}: ${emph}${proof ? ` (proof: ${proof})` : ""}` : "";
};
const blacklistLine = (b: unknown): string => {
  if (!isObj(b)) return scalar(b);
  const c = scalar(pick(b, "company", "name")), r = scalar(pick(b, "reason"));
  return c ? (r ? `${c} — ${r}` : c) : "";
};
const placeLine = (p: unknown): string => {
  if (!isObj(p)) return scalar(p);
  return [scalar(pick(p, "city")), scalar(pick(p, "country"))].filter(Boolean).join(", ");
};

/** profile.yml → section.field values (empty values left out). */
export function profileYmlValues(text: string, file = "profile.yml"): Record<string, string> {
  const y = parseYaml(text, file);
  const c = pick(y, "candidate"), n = pick(y, "narrative"), t = pick(y, "target_roles"), comp = pick(y, "compensation"), loc = pick(y, "location"), lang = pick(y, "language");
  const level = pick(y, "level");
  const primary = pick(t, "primary");
  // Locations: location.cities (one per line, home first), else location.city with its country.
  const cityList = pick(loc, "cities");
  const city = cityList !== undefined ? lines(cityList, placeLine) : [scalar(pick(loc, "city")), scalar(pick(loc, "country"))].filter(Boolean).join(", ");
  const sponsorship = pick(loc, "needs_sponsorship");
  const v: Record<string, string> = {
    "contact.name": scalar(pick(c, "full_name", "name")),
    "contact.email": scalar(pick(c, "email")),
    "contact.phone": scalar(pick(c, "phone")),
    "contact.location": scalar(pick(c, "location")),
    "contact.linkedin": scalar(pick(c, "linkedin")),
    "contact.github": scalar(pick(c, "github")),
    "contact.portfolio": scalar(pick(c, "portfolio_url", "portfolio", "website")),
    "headline.headline": scalar(pick(n, "headline")),
    "story.story": scalar(pick(n, "exit_story", "story")),
    "competencies.competencies": lines(pick(n, "superpowers")),
    "proof.proof": lines(pick(n, "proof_points"), proofLine),
    "language.output": scalar(pick(lang, "output")),
    "language.markets": lines(pick(lang, "markets")),
    "roles.role": Array.isArray(primary) ? scalar(primary[0]) : scalar(primary),
    "roles.archetypes": Array.isArray(pick(t, "archetypes")) ? lines(pick(t, "archetypes"), archetypeLine) : scalar(pick(t, "archetypes")),
    "roles.framing": lines(pick(t, "adaptive_framing", "framing"), framingLine),
    "seniority.seniority": scalar(pick(level, "natural") ?? pick(t, "level")),
    "seniority.calibration": scalar(pick(level, "calibration")),
    "salary.range": scalar(pick(comp, "target_range", "range")),
    "salary.currency": scalar(pick(comp, "currency")),
    "salary.floor": scalar(pick(comp, "minimum", "floor")),
    "salary.script": scalar(pick(comp, "negotiation_scripts", "scripts")),
    "location.city": city,
    "location.timezone": scalar(pick(loc, "timezone")),
    "location.policy": scalar(pick(loc, "policy", "location_policy") ?? pick(comp, "location_flexibility")),
    "work-rights.authorizedIn": lines(pick(loc, "authorized_in")),
    "work-rights.needsSponsorship": scalar(sponsorship),
    "work-rights.rights": scalar(pick(loc, "visa_status")),
    "company-type.culture": lines(pick(pick(y, "culture_screen"), "require")),
    "boundaries.never": lines(pick(y, "dealbreakers")),
    "boundaries.redFlags": lines(pick(y, "red_flags")),
    "boundaries.blacklist": lines(pick(y, "blacklist"), blacklistLine),
  };
  // Several primary titles: the first is the primary role; the rest are worth seeing, not dropping silently.
  if (Array.isArray(primary) && primary.length > 1) v["__note.roles.role"] = `Your profile.yml lists ${primary.length} primary titles; the first is used. The others: ${primary.slice(1).map(scalar).join(", ")}.`;
  return v;
}

// ---- portals.yml ----

const WORKPLACE: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", "on-site": "On-site", on_site: "On-site", office: "On-site" };
const EMPLOYMENT: Record<string, string> = { full_time: "Full time", fulltime: "Full time", "full-time": "Full time", "full time": "Full time", part_time: "Part time", "part-time": "Part time", "part time": "Part time", contract: "Contract", contractor: "Contract", temporary: "Temporary", temp: "Temporary", internship: "Internship", intern: "Internship" };
const mapWord = (table: Record<string, string>) => (x: unknown) => { const s = scalar(x); return table[s.toLowerCase()] ?? s; };

/** portals.yml → section.field values (empty values left out). */
export function portalsYmlValues(text: string, file = "portals.yml"): Record<string, string> {
  const y = parseYaml(text, file);
  const tracked = pick(y, "tracked_companies"), boards = pick(y, "job_boards"), priority = pick(y, "priority_companies");
  const age = pick(y, "max_posting_age_days");
  return {
    "tracked.companies": Array.isArray(tracked) ? tracked.filter(enabled).map((x) => {
      if (!isObj(x)) return scalar(x);
      const name = scalar(pick(x, "name")), url = scalar(pick(x, "careers_url", "url"));
      return name && url ? `${name} — ${url}` : name || url;
    }).filter(Boolean).join("\n") : "",
    "job-boards.boards": Array.isArray(boards) ? boards.filter(enabled).map((x) => isObj(x) ? scalar(pick(x, "name")) : scalar(x)).filter(Boolean).join("\n") : "",
    "scan-filters.maxAgeDays": scalar(age),
    "job-filters.workplace": lines(pick(pick(y, "workplace_filter"), "allow"), mapWord(WORKPLACE)),
    "job-filters.employment": lines(pick(pick(y, "employment_type_filter"), "allow"), mapWord(EMPLOYMENT)),
    "priority.companies": lines(priority, (x) => isObj(x) ? blacklistLine(x) : scalar(x)),
  };
}

// ---- Proposals ----

/** The YAML files among the sources, as proposals: one per filled key, skipping a value already saved as-is. Throws YamlImportError. */
export function yamlProposals(sources: { name: string; kind: SourceKind; text: string }[], current: Workbook | null | undefined): Proposal[] {
  const out: Proposal[] = [];
  for (const s of sources) {
    const values = s.kind === "careerops-profile-yml" ? profileYmlValues(s.text, s.name) : s.kind === "careerops-portals" ? portalsYmlValues(s.text, s.name) : null;
    if (!values) continue;
    for (const [key, value] of Object.entries(values)) {
      if (key.startsWith("__note.") || !value) continue;
      const [section, field] = key.split(".");
      if ((current?.[section]?.[field] ?? "").trim() === value) continue;
      const limit = findSection(section)?.fields.find((f) => f.key === field)?.limit;
      const notes = [values[`__note.${key}`], limit && value.length > limit ? `${value.length} characters — over this field's ${limit}-character limit. Shorten it here or in your ${s.name}.` : ""].filter(Boolean);
      out.push({ section, field, value, source: s.name, confidence: "high", note: notes.length ? notes.join(" ") : `Copied from your ${s.name}.` });
    }
  }
  return out;
}
