import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { CANDIDATES_COLLECTION } from "@/lib/discover/candidates";
import { seenKey } from "@/lib/discover/scanInput";
import { diagnose, type Posting, type Verdict } from "@/lib/discover/coverage";
import { readerFor } from "@/lib/server/careerops/readers";
import { PROVIDERS } from "@/lib/discover/careerops/providers-index.mjs";
import type { Workbook } from "@/lib/pipeline/types";
import { searchProfileFor } from "@/lib/server/searchProfile";
import { toSearchArchetypes } from "@/lib/search/expand";

export const runtime = "nodejs";
export const maxDuration = 30;

// career-ops' coverage-check.mjs, run for one posting you found by hand: zero network, zero tokens — it reads your
// Portals, the scan's candidates, the roles you skipped and your tracker, and loads the providers only for their offline
// detect(). It proposes a Portals change; it never makes one.

export type CoverageResponse = Verdict;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return new Response("Send JSON: { url, company, title, location? }", { status: 400 }); }
  const posting: Posting = { url: str(body.url, 2000), company: str(body.company, 200), title: str(body.title, 300), location: str(body.location, 200) || undefined };
  if (!/^https?:\/\//i.test(posting.url)) return new Response("The posting URL must start with http:// or https://.", { status: 400 });
  if (!posting.company || !posting.title) return new Response("The company and the job title are both needed.", { status: 400 });
  try {
    const db = adminDb(), base = `users/${user.uid}`;
    const [wb, apps, cands, seen] = await Promise.all([
      db.doc(`${base}/workbook/sections`).get(),
      db.collection(`${base}/applications`).select("url", "company").get(),
      db.collection(`${base}/${CANDIDATES_COLLECTION}`).select("url", "company", "status").get(),
      db.doc(`${base}/discover/seen`).get(),
    ]);
    const known = [
      ...cands.docs.map((d) => ({ url: String(d.get("url") ?? ""), company: String(d.get("company") ?? ""), source: "scan" as const, status: String(d.get("status") ?? "") })),
      ...apps.docs.map((d) => ({ url: String(d.get("url") ?? ""), company: String(d.get("company") ?? ""), source: "tracker" as const })),
    ].filter((k) => k.url);
    const skipped = new Set(Object.keys((seen.data()?.dismissed ?? {}) as Record<string, unknown>));
    const workbook = (wb.data() ?? {}) as Workbook;
    const archetypes = toSearchArchetypes(await searchProfileFor(user.uid, workbook, user.email).catch(() => null));
    const verdict = diagnose(posting, { workbook, archetypes, known, skipped, resolve: readerFor, providerIds: [...(PROVIDERS as Map<string, unknown>).keys()] }, seenKey);
    return Response.json(verdict satisfies CoverageResponse, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't run the coverage check: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
