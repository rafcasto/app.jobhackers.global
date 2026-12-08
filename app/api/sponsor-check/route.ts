import { requireUser, isResponse } from "@/lib/server/auth";
import { UNCONFIRMED_FOOTER, annotateCompanies, lookupSponsor } from "@/lib/discover/careerops/sponsor-check.mjs";
import { SWEEP_MAX } from "@/lib/pipeline/sponsorTracker";
import { registerAgeDays, sponsorRegister, type RegisterMeta } from "@/lib/server/sponsorRegister";

export const runtime = "nodejs";
export const maxDuration = 60;

// career-ops' sponsor-check.mjs for one employer: is it on the Home Office "Register of licensed sponsors: workers",
// and for which route? Advisory only — `not-found` means unconfirmed, never "does not sponsor".

export interface SponsorOrg { name: string; town: string | null; county: string | null; routes: string[]; ratings: string[]; skilledWorker: boolean }
export interface SponsorResponse {
  query: string; verdict: "licensed" | "ambiguous" | "not-found"; matchTier: string | null; skilledWorker: boolean | null;
  organisations: SponsorOrg[]; candidates?: (SponsorOrg & { relation: string; sharedWords?: number })[]; candidateCount: number; note: string;
  register: RegisterMeta & { ageDays: number };
}

// --tracker: annotateCompanies over the employers the client grouped (sponsor-check.mjs extractTrackerCompanies' rule,
// lib/pipeline/sponsorTracker.ts). Only names travel; the rows stay in the browser.
export interface SponsorSweepEmployer { query: string; verdict: SponsorResponse["verdict"]; matchTier: string | null; skilledWorker: boolean | null; organisations: SponsorOrg[]; candidates: (SponsorOrg & { relation: string })[]; candidateCount: number; note: string }
export interface SponsorSweepResponse {
  employers: SponsorSweepEmployer[];
  totals: { employers: number; licensed: number; licensedSkilledWorker: number; licensedOtherRouteOnly: number; ambiguous: number; notFound: number; byTier: Record<string, number>; resolvedRate: number };
  footer: string; register: RegisterMeta & { ageDays: number };
}

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  let company = "";
  let companies: string[] | null = null;
  try {
    const b = (await req.json()) as { company?: unknown; companies?: unknown };
    company = typeof b.company === "string" ? b.company.trim().slice(0, 200) : "";
    if (Array.isArray(b.companies)) companies = b.companies.filter((c): c is string => typeof c === "string" && c.trim() !== "").map((c) => c.trim().slice(0, 200)).slice(0, SWEEP_MAX);
  } catch { /* below */ }
  if (!company && !companies?.length) return new Response("Send JSON: { company } or { companies: [...] }", { status: 400 });
  try {
    const { index, meta } = await sponsorRegister();
    const register = { ...meta, ageDays: Math.round(registerAgeDays(meta) * 10) / 10 };
    if (companies) {
      const r = annotateCompanies(index as object, companies.map((c) => ({ company: c, rows: [] }))) as { employers: (SponsorSweepEmployer & { rows: unknown })[]; totals: SponsorSweepResponse["totals"] };
      const employers = r.employers.map(({ rows: _rows, ...e }) => ({ ...e, organisations: (e.organisations ?? []).slice(0, 5), candidates: (e.candidates ?? []).slice(0, 5) }));
      return Response.json({ employers, totals: r.totals, footer: UNCONFIRMED_FOOTER as string, register } satisfies SponsorSweepResponse, { headers: { "cache-control": "no-store" } });
    }
    const r = lookupSponsor(index as object, company) as Omit<SponsorResponse, "register">;
    return Response.json({ ...r, organisations: (r.organisations ?? []).slice(0, 25), candidates: (r.candidates ?? []).slice(0, 25), register } satisfies SponsorResponse, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`The sponsor register isn't available right now: ${e instanceof Error ? e.message : "unknown error"}`, { status: 503 });
  }
}
