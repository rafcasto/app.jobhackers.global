import type { Application, Contact, Workbook } from "./types";
import { STATE_LABEL } from "./stages";
import { companyTokens, joinConnections, parseConnections } from "./careerops/web/linkedin-join.mjs";
import { normalizeTextKey } from "../discover/careerops/dedup.mjs";
import { trackedCompaniesText } from "../discover/starter";

// career-ops' linkedin-join.mjs: your LinkedIn Connections.csv joined against the companies live in your search — the
// tracker and Portals' tracked companies — so you see who you already know there. Upstream's matcher, CSV parser and
// join (vendored) do the work; this builds the two target lists as parseTrackerTargets / parsePortalTargets do (a row
// with no identifying tokens — "Stealth Startup", "?" — is skipped; a parenthetical in a tracker company is its own
// target) and marks connections already in your contacts. Operational only: never a scoring input, never a content
// source. The export is third-party data: it is read in the browser and never stored; only a person you add by hand
// becomes a contact.

type Tokens = { key: string; distinctive: string[]; parenthetical?: string | null };
export interface IntroConnection { name: string; title: string; linkedinCompany: string; linkedin: string; email: string | null; connectedOn: string | null; connectedYear: number | null; match: "exact" | "strong" | "weak"; alreadyInPhonebook: boolean }
export interface IntroTarget { company: string; source: "tracker" | "portals"; tracker: { appId: string; role: string; status: string; score: number | null; viaAlias?: boolean } | null; secondDegreeSearch: string; connections: IntroConnection[] }
export interface WarmIntros { targets: IntroTarget[]; matchedConnections: number; targetCount: number; skipped: { company: string; reason: string }[]; quality: { noHeader: boolean; noCompany: number; noName: number; unparsedDates: number }; connectionCount: number }

const lines = (v: string | undefined) => (v ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
/** A Portals company line's name: the part that isn't the careers URL. */
const portalName = (l: string) => l.split(/\s+[—–|]\s+|\s+-\s+/).map((s) => s.trim()).find((x) => x && !/^(https?:\/\/\S+|[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?)$/i.test(x)) ?? "";

export function warmIntros(csv: string, apps: Application[], workbook: Workbook | null | undefined, contacts: Contact[], o: { includeWeak?: boolean; since?: number | null; scope?: "all" | "tracker" | "portals" } = {}): WarmIntros {
  const { connections, quality } = parseConnections(csv) as { connections: { connectedYear: number | null }[]; quality: WarmIntros["quality"] };
  const targets: { company: string; source: "tracker" | "portals"; tokens: Tokens; tracker: IntroTarget["tracker"] }[] = [];
  const skipped: WarmIntros["skipped"] = [];
  if (o.scope !== "portals") for (const a of apps) {
    if (!a.company?.trim()) continue;
    const tokens = companyTokens(a.company) as Tokens;
    const meta = { appId: a.id, role: a.role, status: STATE_LABEL[a.state], score: a.score ?? null };
    if (tokens.distinctive.length) targets.push({ company: a.company, source: "tracker", tokens, tracker: meta });
    else skipped.push({ company: a.company, reason: "placeholder / no identifying tokens" });
    if (tokens.parenthetical) {
      const alias = companyTokens(tokens.parenthetical) as Tokens;
      if (alias.key && alias.distinctive.length) targets.push({ company: tokens.parenthetical, source: "tracker", tokens: alias, tracker: { ...meta, viaAlias: true } });
    }
  }
  if (o.scope !== "tracker") for (const l of lines(trackedCompaniesText(workbook?.tracked?.companies).text)) {
    const name = portalName(l);
    if (!name) continue;
    const tokens = companyTokens(name) as Tokens;
    if (!tokens.distinctive.length) { skipped.push({ company: name, reason: "placeholder / no identifying tokens" }); continue; }
    targets.push({ company: name, source: "portals", tokens, tracker: null });
  }
  const known = new Set(contacts.map((c) => `${normalizeTextKey(c.name)}::${normalizeTextKey(c.company)}`));
  const pool = typeof o.since === "number" ? connections.filter((c) => (c.connectedYear ?? 0) >= o.since!) : connections;
  const r = joinConnections(pool, targets, { known, includeWeak: !!o.includeWeak }) as Pick<WarmIntros, "targets" | "matchedConnections" | "targetCount">;
  return { ...r, skipped, quality, connectionCount: pool.length };
}
