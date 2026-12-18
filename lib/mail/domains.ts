import type { Application, Contact } from "@/lib/pipeline/types";
import { isExit } from "@/lib/pipeline/stages";
import { contactAppIds } from "@/lib/pipeline/contacts";

// Which email domains belong to the companies on the member's pipeline — so mail from someone who isn't a saved
// contact yet (a new recruiter, a coordinator) can be suggested as one. Two sources: the domains of the contacts the
// member already saved, and the company's own site when a posting lives there (not on an ATS or a job board).
// Freemail and ATS/board domains never count. Pure — tested in tests/mailDomains.test.ts.

const FREEMAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com", "ymail.com", "icloud.com", "me.com", "mac.com",
  "aol.com", "proton.me", "protonmail.com", "pm.me", "gmx.com", "gmx.net", "gmx.de", "mail.com", "yandex.com", "yandex.ru", "zoho.com", "fastmail.com",
  "hey.com", "tutanota.com", "qq.com", "163.com", "web.de", "free.fr", "orange.fr", "btinternet.com", "comcast.net", "verizon.net", "att.net",
]);
const NOT_THE_COMPANY = [
  "greenhouse.io", "lever.co", "ashbyhq.com", "workable.com", "myworkdayjobs.com", "workday.com", "smartrecruiters.com", "icims.com", "jobvite.com",
  "bamboohr.com", "recruitee.com", "teamtailor.com", "personio.de", "personio.com", "breezy.hr", "jazzhr.com", "applytojob.com", "successfactors.com",
  "taleo.net", "oraclecloud.com", "linkedin.com", "indeed.com", "glassdoor.com", "wellfound.com", "angel.co", "ycombinator.com", "workatastartup.com",
  "otta.com", "welcometothejungle.com", "builtin.com", "dice.com", "monster.com", "ziprecruiter.com", "google.com", "remoteok.com", "weworkremotely.com",
  "rippling.com", "dover.com", "gem.com", "join.com", "pinpointhq.com", "comeet.com", "jobs.lever.co",
];
const SECOND_LEVEL = /^(co|com|org|net|ac|gov|edu)\.[a-z]{2}$/;

export const isFreemail = (domain: string) => FREEMAIL.has(domain.toLowerCase());
const notCompany = (d: string) => NOT_THE_COMPANY.some((x) => d === x || d.endsWith(`.${x}`));

/** careers.acme.co.uk → acme.co.uk; jobs.acme.com → acme.com. */
export function registrableDomain(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, "").replace(/\.$/, "").split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const last2 = parts.slice(-2).join(".");
  return SECOND_LEVEL.test(last2) ? parts.slice(-3).join(".") : last2;
}

export const domainOf = (email: string) => registrableDomain(email.split("@")[1] ?? "");

export interface CompanyDomain { domain: string; company: string; applicationId: string | null }

/** Company email domains to watch, from saved contacts and from postings on the company's own site. Active applications only. */
export function companyDomains(contacts: Contact[], applications: Application[]): CompanyDomain[] {
  const out = new Map<string, CompanyDomain>();
  const active = new Map(applications.filter((a) => !isExit(a.state)).map((a) => [a.id, a]));
  for (const c of contacts) {
    const d = c.email?.includes("@") ? domainOf(c.email.trim()) : "";
    if (!d || isFreemail(d) || notCompany(d) || out.has(d)) continue;
    const ids = contactAppIds(c);
    const app = ids.map((id) => active.get(id)).find(Boolean) ?? null;
    if (ids.length && !app) continue; // every application they're on is closed
    out.set(d, { domain: d, company: app?.company || c.company, applicationId: app?.id ?? null });
  }
  for (const a of active.values()) {
    let host = "";
    try { host = a.url ? new URL(a.url).hostname : ""; } catch { /* not a URL */ }
    const d = host ? registrableDomain(host) : "";
    if (!d || isFreemail(d) || notCompany(d) || out.has(d)) continue;
    out.set(d, { domain: d, company: a.company, applicationId: a.id });
  }
  return [...out.values()];
}
