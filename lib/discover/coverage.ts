import { GAPS, atsFromUrl, careersUrlFor, companyKey } from "@/lib/discover/careerops/coverage-check.mjs";
import { normalizeUrl } from "@/lib/discover/careerops/upstream/url-key.mjs";
import { scanInputFor } from "@/lib/discover/scanInput";
import { resolveJobBoards } from "@/lib/discover/jobBoards";
import { makeScanFilter, scanFilterConfig } from "@/lib/discover/scanFilters";
import { titlePasses } from "@/lib/posting/ats";
import type { Workbook } from "@/lib/pipeline/types";
import type { SearchArchetype } from "@/lib/search/archetypes";

// career-ops' coverage-check.mjs: when you bring in a posting the scan didn't surface, say WHY — from a closed set of
// verdicts (GAPS, vendored) — and propose the one Portals change that would have caught it. It proposes, never edits.
// Upstream reads portals.yml, data/scan-history.tsv, the pipeline and the tracker; here the same questions go to
// Target companies (tracked companies, job boards, posting age), the Targets archetypes and location, the scan's candidates, the roles you skipped and
// the tracker. diagnose() is upstream's, step for step; what the app doesn't keep is said, not guessed: the scan stores
// no record of the postings a filter dropped, so the "filtered" verdict comes back as "tracked, but the title / location
// filter drops it" from the filters themselves, and there is no reverse-sweep company list.

export type Gap = keyof typeof GAPS;
export interface Posting { url: string; company: string; title: string; location?: string }
export interface Verdict { gap: Gap; label: string; evidence: string[]; fix: string }
export interface CoverageContext {
  workbook: Workbook;
  /** The member's AI-read archetypes — the title match the scan uses (none: Targets › Primary role). */
  archetypes?: SearchArchetype[];
  /** Every posting the app knows: scan candidates (with their status), tracker rows. */
  known: { url: string; company: string; source: "scan" | "tracker"; status?: string }[];
  /** Roles you skipped in a scan, by seen key (lib/discover/scanInput.ts seenKey). */
  skipped: Set<string>;
  /** upstream resolveProvider over the provider layer (server-side: lib/server/careerops/readers.ts readerFor). */
  resolve: (entry: { name: string; careers_url?: string }) => { id: string } | { error: string } | null;
  /** Every provider id, for the "named after a label of the host" rule. */
  providerIds: string[];
}

type Target = { ats: string | null; slug?: string; host: string | null; workdayHost?: string };
type Entry = { name: string; careers_url?: string; [k: string]: unknown };

const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; } };
const key = (url: string) => { try { return normalizeUrl(url) as string; } catch { return url.trim().toLowerCase(); } };
const entryBoards = (e: Entry) => (typeof e.careers_url === "string" ? [atsFromUrl(e.careers_url) as Target] : []);
const PORTALS = "Target companies › Tracked companies";

/** findTrackedEntry: a board match wins over a name match. */
function findTrackedEntry(entries: Entry[], t: Target, company: string): Entry | null {
  const k = companyKey(company);
  return (t.slug && entries.find((e) => entryBoards(e).some((b) => b.ats === t.ats && b.slug === t.slug))) || (k && entries.find((e) => companyKey(e.name) === k)) || null;
}

/** siteProvider: a provider that reads this site — by detect(), or one named after a label of the host. */
function siteProvider(p: Posting, host: string, ctx: CoverageContext): string | null {
  const r = ctx.resolve({ name: p.company, careers_url: p.url });
  if (r && !("error" in r)) return r.id;
  const labels = host.split(".");
  return ctx.providerIds.find((id) => labels.includes(id)) ?? null;
}

const MAX_NAMED_COMPANIES = 5;
/** siteVerdict: for a site no job-site rule knows, what else is known on that host, and whether a provider is the better fix. */
function siteVerdict(p: Posting, t: Target, ctx: CoverageContext) {
  if (t.ats || !t.host) return { provider: null as string | null, reads: "", count: "", lead: "" };
  const host = hostOf(p.url) ?? t.host;
  const self = key(p.url), selfCompany = companyKey(p.company);
  const postings = new Set<string>(), sources = new Set<string>(), companies = new Map<string, string>();
  for (const k of ctx.known) {
    if (hostOf(k.url) !== host || key(k.url) === self) continue;
    postings.add(key(k.url)); sources.add(k.source === "scan" ? "scan" : "tracker");
    const c = companyKey(k.company);
    if (c && c !== selfCompany && !companies.has(c)) companies.set(c, k.company.trim());
  }
  const provider = siteProvider(p, host, ctx);
  const reads = provider ? `provider ${provider} looks like it reads ${host}` : `no provider reads ${host}`;
  const names = [...companies.values()];
  const named = names.slice(0, MAX_NAMED_COMPANIES).join(", ");
  const more = names.length > MAX_NAMED_COMPANIES ? `, +${names.length - MAX_NAMED_COMPANIES} more` : "";
  const count = postings.size > 0 ? `${postings.size} other posting${postings.size === 1 ? "" : "s"} on ${host} (${[...sources].join(", ")})${named ? `: ${named}${more}` : ""}` : "";
  const others = names.length === 1 ? "1 other company posts" : `${names.length} other companies post`;
  const lead = names.length && !provider ? `${others} on ${host} too: one provider could cover all of them, if the site has a public, no-auth source. For "${p.company}" alone: ` : "";
  return { provider, reads, count, lead };
}

export function diagnose(p: Posting, ctx: CoverageContext, seenKey: (url: string) => string): Verdict {
  const v = (gap: Gap, evidence: string[], fix: string): Verdict => ({ gap, label: GAPS[gap] as string, evidence, fix });
  const input = scanInputFor(ctx.workbook, ctx.archetypes ?? []);
  const titleOk = (title: string) => titlePasses(title, input.include, input.exclude, input.archetypes);
  const locationOk = p.location ? makeScanFilter(scanFilterConfig(ctx.workbook))({ title: p.title, url: p.url, location: p.location, postedAt: null }) !== "location" : null;
  const target = atsFromUrl(p.url) as Target;
  const evidence: string[] = [];

  // Upstream's scan-history lookup: here, what the scan and the tracker already hold.
  const self = key(p.url);
  const seen = ctx.known.filter((k) => key(k.url) === self);
  if (seen.length || ctx.skipped.has(seenKey(p.url))) {
    for (const k of seen) evidence.push(k.source === "tracker" ? "already on your tracker" : `found by a scan${k.status ? ` (${k.status === "dismissed" ? "dismissed" : k.status === "closed" ? "closed" : k.status === "inbox" ? "in your inbox" : k.status === "decide" ? "waiting for your decision" : k.status})` : ""}`);
    if (ctx.skipped.has(seenKey(p.url))) evidence.push("a scan listed it and you skipped it");
    return v("surfaced", evidence, "none: the scan has it");
  }

  const entries: Entry[] = [
    ...input.boards.filter((b) => b.url).map((b) => ({ name: b.name || hostOf(/^https?:\/\//i.test(b.url) ? b.url : `https://${b.url}`) || b.url, careers_url: /^https?:\/\//i.test(b.url) ? b.url : `https://${b.url}` })),
    ...resolveJobBoards(input.jobBoards).entries.map((b) => ({ ...b }) as Entry),
  ];
  const entry = findTrackedEntry(entries, target, p.company);
  if (entry) {
    evidence.push(`Target companies entry "${entry.name}" (${entry.careers_url || "no careers URL"})`);
    const boards = entryBoards(entry);
    const otherBoard = Boolean(target.ats && target.slug) && !boards.some((b) => b.ats === target.ats && b.slug === target.slug);
    if (otherBoard) evidence.push(`posting is on ${target.ats}:${target.slug}, entry reads ${boards.filter((b) => b.ats).map((b) => `${b.ats}:${b.slug ?? "?"}`).join(", ") || entry.careers_url || "no board"}`);
    const resolved = ctx.resolve(entry);
    if (resolved && !("error" in resolved)) evidence.push(`provider: ${resolved.id}`);
    else {
      evidence.push(resolved && "error" in resolved ? resolved.error : `no provider detects ${entry.careers_url || entry.name}`);
      const better = careersUrlFor(target as never) as string | null;
      if (better) return v("tracked-no-provider", evidence, `point "${entry.name}" in ${PORTALS} at ${better} (the posting lives on ${target.ats})`);
      if (target.ats === "workable") return v("tracked-no-provider", evidence, `point "${entry.name}" in ${PORTALS} at https://apply.workable.com/<account> (a share link carries no account slug)`);
      const site = siteVerdict(p, target, ctx);
      if (site.count) evidence.push(site.count);
      return v("tracked-no-provider", evidence, site.provider ? `point "${entry.name}" in ${PORTALS} at its careers page on ${target.host}: provider ${site.provider} looks like it reads that site` : `${site.lead}none zero-token: no provider reads this site`);
    }
    if (!titleOk(p.title)) return v("tracked-title-filter", evidence, `title: none of your archetypes (Targets › Target roles) matches "${p.title}", or one of their exclusions drops it — add the title to the archetype it belongs to`);
    if (locationOk === false) return v("tracked-location-filter", evidence, `location: Targets › Location drops "${p.location}"`);
    if (otherBoard) return v("tracked-not-seen", evidence, `the entry reads another board: point "${entry.name}" in ${PORTALS} at ${careersUrlFor(target as never)}, or add that board as a second line`);
    return v("tracked-not-seen", evidence, "none: newer than the last scan, or the provider did not return it (check its board once)");
  }

  // Untracked. Would anything that already runs have caught it?
  const seenCompany = ctx.known.find((k) => companyKey(k.company) === companyKey(p.company));
  if (seenCompany) evidence.push(`company seen before (${seenCompany.source === "scan" ? "in a scan" : "on your tracker"})`);
  const wouldPass = titleOk(p.title);
  evidence.push(`as a tracked company, the title filter would ${wouldPass ? "keep" : "drop"} this title`);
  if (locationOk === false) evidence.push(`the scan filters drop "${p.location}"`);
  const caveat = locationOk === false ? " (the scan filters would still drop this posting)" : "";
  const careersUrl = careersUrlFor(target as never) as string | null;
  if (!careersUrl) {
    const site = siteVerdict(p, target, ctx);
    evidence.push(target.ats ? (target.ats === "workable" ? "workable share link, account slug not in URL" : `${target.ats} posting on a custom domain, board token unknown`) : site.reads || "no provider reads this URL");
    if (site.count) evidence.push(site.count);
    return v("untracked-unsupported-ats", evidence, `${site.lead}add "${p.company}" with its careers page to ${PORTALS}; if no provider reads it, the scan can't either${caveat}`);
  }
  const resolves = ctx.resolve({ name: p.company, careers_url: careersUrl });
  evidence.push(resolves && !("error" in resolves) ? `that careers URL resolves to provider ${resolves.id}` : "that careers URL resolves to no provider");
  return v("untracked", evidence, wouldPass ? `add to ${PORTALS}: ${p.company} — ${careersUrl}${caveat}` : `add the company only once an archetype in Targets › Target roles covers "${p.title}", or not at all`);
}
