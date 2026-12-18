import { domainOf, isFreemail, registrableDomain } from "./domains";

// Which of the member's people or applications a message belongs to. Pure — tested in tests/mailMatch.test.ts.
//   contact  — to or from a saved contact's address (either direction).
//   company  — inbound from anyone at a company the member applied to, even a stranger or an ATS robot: matched by the
//              company's email domain, a sender domain that is the company's name, the company name in the sender's
//              display name, or an ATS sender (Greenhouse, Lever…) naming the company. It has to read like hiring
//              mail (or name the role) and arrive after the member applied, so newsletters and job alerts stay out.
//   suggest  — inbound from someone at a contact's company domain that no application claims: offer to add them.
//   lead     — inbound hiring mail from a person at a company not on the pipeline at all (a recruiter's cold note):
//              a possible hidden-market opportunity, kept for the member to track or dismiss. Only with `leads` on.
// Job boards' own mail (LinkedIn, Indeed alerts…) never matches a company.

export const ATS_SENDER_DOMAINS = [
  "greenhouse.io", "greenhouse-mail.io", "lever.co", "ashbyhq.com", "workable.com", "workablemail.com", "myworkday.com", "myworkdayjobs.com",
  "workday.com", "smartrecruiters.com", "icims.com", "jobvite.com", "bamboohr.com", "recruitee.com", "teamtailor.com", "teamtailor-mail.com",
  "personio.de", "personio.com", "breezy.hr", "jazzhr.com", "applytojob.com", "successfactors.com", "taleo.net", "oraclecloud.com",
  "rippling.com", "dover.com", "gem.com", "pinpointhq.com", "comeet.com", "hire.lever.co", "recruiterflow.com", "freshteam.com",
  "zohorecruit.com", "manatal.com", "homerun.co", "join.com", "goodtime.io", "calendly.com", "modernloop.io", "hackerrank.com",
  "codesignal.com", "codility.com", "testgorilla.com", "hirevue.com", "karat.com", "coderbyte.com", "brighthire.ai", "metaview.ai",
];
const JOB_BOARDS = ["linkedin.com", "indeed.com", "glassdoor.com", "ziprecruiter.com", "monster.com", "dice.com", "wellfound.com", "angel.co", "otta.com", "welcometothejungle.com", "builtin.com", "remoteok.com", "weworkremotely.com", "seek.com.au", "seek.co.nz", "reed.co.uk", "totaljobs.com", "stepstone.de", "xing.com", "hired.com", "jobleads.com"];
const under = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));
export const isAtsSender = (host: string) => under(host, ATS_SENDER_DOMAINS);
const isJobBoard = (host: string) => under(host, JOB_BOARDS);

const SUFFIXES = /\b(incorporated|inc|llc|l\.l\.c|ltd|limited|gmbh|ag|sa|sas|sarl|srl|spa|bv|nv|plc|pty|pte|co|corp|corporation|company|group|holdings?|oy|ab|as|aps|kk|ug)\b\.?/g;
const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** "Acme Robotics, Inc." → phrase "acme robotics", slug "acmerobotics". */
export function companyKeys(name: string): { phrase: string; slug: string } {
  const phrase = fold(name).replace(/\b([a-z])\.([a-z])\.?(?![a-z])/g, "$1$2").replace(/&/g, " and ").replace(/\([^)]*\)/g, " ").replace(SUFFIXES, " ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  return { phrase, slug: phrase.replace(/ /g, "") };
}

const contains = (text: string, phrase: string) => phrase.length >= 2 && new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(fold(text));

const JOB_SIGNAL = /\b(appl(y|ied|ying|ication)s?|interview\w*|candida\w*|position|role|opportunit\w*|recruit\w*|hiring|talent|offer|assessment|screening|schedul\w*|next steps?|availability|your interest|unfortunately|move forward|moving forward|hiring manager|job|vacanc\w*|onsite|phone screen|take-home|coding challenge)\b/i;

/** The label a company domain is "named": acme.com → acme, acme-robotics.co.uk → acmerobotics. */
const label = (domain: string) => registrableDomain(domain).split(".")[0].replace(/-/g, "");

export interface MatchApp { id: string; company: string; role?: string; /** ms — mail before the member applied doesn't count. */ since: number; /** Known company email domains (contacts, company-hosted posting). */ domains: string[] }
export interface MatchContact { id: string; applicationId: string | null; applicationIds?: string[] }
export interface MatcherInput {
  me: string;
  /** Saved contacts by lowercased address. */
  contacts: Map<string, MatchContact>;
  apps: MatchApp[];
  /** Contact domains with no application: inbound from a stranger there becomes a suggestion. */
  suggestDomains: Map<string, { company: string }>;
  /** Look for hiring mail from companies not on the pipeline (hidden-market leads). */
  leads?: boolean;
}
export interface ScanMeta { direction: "in" | "out"; from: string; fromName: string; recipients: string[]; subject: string; snippet: string; receivedAt: number }
export type Hit =
  | { kind: "contact"; contactAddress: string; counterpart: string[] }
  | { kind: "company"; applicationId: string; counterpart: string[]; reason: "domain" | "name-domain" | "ats" | "sender-name" }
  | { kind: "suggest"; domain: string; counterpart: string[] }
  | { kind: "lead"; domain: string; counterpart: string[] };

const ROBOT = /no-?reply|donotreply|do-not-reply|notifications?@|mailer-daemon|postmaster|bounce/i;
/** Shared and marketing inboxes: never a person reaching out. */
const NOT_A_PERSON = /newsletter|news@|marketing@|hello@|info@|team@|support@|digest|updates?@|events?@/i;
/** A subject that reads like a person reaching out about a job — stricter than JOB_SIGNAL, since nothing else vouches for it. */
export const LEAD_SUBJECT = /\b(opportunit(y|ies)|role|position|opening|vacanc(y|ies)|hiring|recruit\w*|headhunt\w*|your (profile|background|experience)|career move|job offer|join (our|the) team|interview)\b/i;
const BULK = /unsubscribe|view (this|it) in your browser|manage (your )?preferences|webinar|% off|sale ends/i;
const RANK = { domain: 0, "name-domain": 1, ats: 2, "sender-name": 3 } as const;

export function buildMatcher(input: MatcherInput): (m: ScanMeta) => Hit | null {
  const apps = input.apps.map((a) => ({ ...a, keys: companyKeys(a.company), role: a.role ? fold(a.role).replace(/[^a-z0-9 ]+/g, " ").trim() : "" })).filter((a) => a.keys.slug.length >= 2);
  return (m) => {
    const from = m.from.toLowerCase();
    const host = from.split("@")[1] ?? "";
    if (m.direction === "out") {
      const c = m.recipients.map((r) => r.toLowerCase()).filter((r) => input.contacts.has(r) && !isAtsSender(r.split("@")[1] ?? ""));
      return c.length ? { kind: "contact", contactAddress: c[0], counterpart: c } : null;
    }
    if (!from || from === input.me || isJobBoard(host)) return null;
    // A saved contact — unless it's a shared ATS address, which has to be matched to an application by name.
    if (input.contacts.has(from) && !isAtsSender(host)) return { kind: "contact", contactAddress: from, counterpart: [from] };

    const text = `${m.subject}\n${m.snippet}`;
    const domain = registrableDomain(host);
    let best: { app: (typeof apps)[number]; reason: keyof typeof RANK } | null = null;
    for (const a of apps) {
      if (m.receivedAt < a.since) continue;
      let reason: keyof typeof RANK | null = null;
      if (a.domains.some((d) => host === d || host.endsWith(`.${d}`))) reason = "domain";
      else if (!isFreemail(domain) && !isAtsSender(host)) {
        const l = label(host);
        if (l.length >= 3 && (l === a.keys.slug || (l.length >= 4 && a.keys.slug.startsWith(l)) || (a.keys.slug.length >= 4 && l.startsWith(a.keys.slug)))) reason = "name-domain";
        else if (contains(m.fromName, a.keys.phrase)) reason = "sender-name";
      } else if (isAtsSender(host) && (contains(m.fromName, a.keys.phrase) || contains(m.subject, a.keys.phrase))) reason = "ats";
      if (!reason) continue;
      // It must read like hiring mail, or name the role — so a company's newsletter or receipts don't land as replies.
      if (!JOB_SIGNAL.test(text) && !(a.role && contains(text, a.role))) continue;
      if (!best || RANK[reason] < RANK[best.reason] || (RANK[reason] === RANK[best.reason] && a.since > best.app.since)) best = { app: a, reason };
    }
    if (best) return { kind: "company", applicationId: best.app.id, counterpart: [from], reason: best.reason };

    const s = input.suggestDomains.get(domain) ?? input.suggestDomains.get(domainOf(from));
    if (s && !ROBOT.test(from)) return { kind: "suggest", domain, counterpart: [from] };
    if (input.leads && !ROBOT.test(from) && !NOT_A_PERSON.test(from) && !isAtsSender(host) && !isFreemail(domain) && LEAD_SUBJECT.test(m.subject) && !BULK.test(m.snippet)) return { kind: "lead", domain, counterpart: [from] };
    return null;
  };
}

/** Server-side search terms for the companies: names (for From/Subject) and domains (for From). */
export function companySearchTerms(apps: MatchApp[]): { phrases: string[]; domains: string[] } {
  const phrases = new Set<string>(), domains = new Set<string>();
  for (const a of apps) {
    const p = companyKeys(a.company).phrase;
    if (p.length >= 3) phrases.add(p);
    for (const d of a.domains) domains.add(d);
  }
  return { phrases: [...phrases], domains: [...domains] };
}
