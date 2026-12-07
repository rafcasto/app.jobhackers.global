import { adminAuth } from "@/lib/firebase/admin";
import { safeFetchJson } from "@/lib/server/safeFetch";
import { MAX_BYTES } from "@/lib/server/boardRead";
import { ATS_LABEL, boardCandidates, parseBoardJobs, type Board } from "@/lib/posting/ats";

export const runtime = "nodejs";
export const maxDuration = 120;

// career-ops' discover mode (discover-ats.mjs): a list of company names → the public ATS board each one answers on,
// previewed for the member to tick into Portals › Tracked companies (upstream's `--write`). Only the vendors that
// resolve from a name alone are probed (Greenhouse, Ashby, Lever, Workable, SmartRecruiters); a short name matches
// other companies' boards too easily and is not probed.
const MAX_NAMES = 20, PARALLEL = 4, PROBE_TIMEOUT = 8_000;

/** The board's public careers page — the URL a tracked-company line carries and the scan recognises. */
function careersUrlOf(b: Board): string {
  switch (b.ats) {
    case "greenhouse": return `https://boards.greenhouse.io/${b.slug}`;
    case "ashby": return `https://jobs.ashbyhq.com/${b.slug}`;
    case "lever": return `https://jobs.lever.co/${b.slug}`;
    case "workable": return `https://apply.workable.com/${b.slug}`;
    case "smartrecruiters": return `https://jobs.smartrecruiters.com/${b.slug}`;
    default: return b.listUrl;
  }
}

interface NameResult { name: string; found: { vendor: string; slug: string; url: string; openRoles: number } | null; note?: string }

async function probe(name: string): Promise<NameResult> {
  if (name.replace(/[^A-Za-z0-9]/g, "").length < 4) return { name, found: null, note: "too short to probe safely — add its careers URL by hand" };
  for (const b of boardCandidates(name).slice(0, 10)) {
    try {
      const { status, json } = await safeFetchJson(b.listUrl, { timeoutMs: PROBE_TIMEOUT, maxBytes: MAX_BYTES });
      const jobs = status === 200 ? parseBoardJobs(b, json) : [];
      if (jobs.length > 0) return { name, found: { vendor: ATS_LABEL[b.ats], slug: b.slug, url: careersUrlOf(b), openRoles: jobs.length } };
    } catch { /* next candidate */ }
  }
  return { name, found: null, note: "no public board answered under this name" };
}

export async function POST(req: Request) {
  const authz = req.headers.get("authorization") ?? "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return new Response("Sign in.", { status: 401 });
  try { await adminAuth().verifyIdToken(token); } catch { return new Response("Your session expired. Sign in again.", { status: 401 }); }
  const body = await req.json().catch(() => null) as { names?: unknown } | null;
  const names = [...new Set((Array.isArray(body?.names) ? body.names : []).filter((n): n is string => typeof n === "string").map((n) => n.trim()).filter(Boolean))].slice(0, MAX_NAMES);
  if (!names.length) return new Response("Give at least one company name.", { status: 400 });
  const results: NameResult[] = new Array(names.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, names.length) }, async () => { for (;;) { const i = next++; if (i >= names.length) return; results[i] = await probe(names[i]); } }));
  return Response.json({ results });
}
