import { requireUser, isResponse } from "@/lib/server/auth";
import { lookupSponsor } from "@/lib/discover/careerops/sponsor-check.mjs";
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

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  let company = "";
  try { const b = (await req.json()) as { company?: unknown }; company = typeof b.company === "string" ? b.company.trim().slice(0, 200) : ""; } catch { /* below */ }
  if (!company) return new Response("Send JSON: { company }", { status: 400 });
  try {
    const { index, meta } = await sponsorRegister();
    const r = lookupSponsor(index as object, company) as Omit<SponsorResponse, "register">;
    return Response.json({ ...r, organisations: (r.organisations ?? []).slice(0, 25), candidates: (r.candidates ?? []).slice(0, 25), register: { ...meta, ageDays: Math.round(registerAgeDays(meta) * 10) / 10 } } satisfies SponsorResponse, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`The sponsor register isn't available right now: ${e instanceof Error ? e.message : "unknown error"}`, { status: 503 });
  }
}
