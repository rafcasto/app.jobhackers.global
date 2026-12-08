import { stringify as dump } from "yaml";
import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { CANDIDATES_COLLECTION } from "@/lib/discover/candidates";
import { scanInputFor } from "@/lib/discover/scanInput";
import { confirmAtEmployer } from "@/lib/discover/careerops/upstream/confirm-at-employer.mjs";
import type { Workbook } from "@/lib/pipeline/types";

export const runtime = "nodejs";
export const maxDuration = 45;

// career-ops' confirm-at-employer.mjs, run for one posting: an aggregator listing (or a posting that names no employer
// link) looked up on the employer's own ATS board, zero tokens — through upstream's own code (vendored): the boards your
// Portals and scans already tie to that company first, slug probing over the public ATS APIs otherwise, then the title
// matched across every board read. Read-only.

export interface ConfirmResponse {
  verdict: "employer_url" | "found" | "board_without_role" | "no_board" | "unidentified";
  match: "" | "origin" | "exact" | "near" | "contained";
  employerUrl: string; board: string; live: "open" | "closed" | "unknown"; complete: boolean;
  near: { title: string; url: string }[]; evidence: string;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return new Response("Send JSON: { url, company, title, origin? }", { status: 400 }); }
  const posting = { url: str(body.url, 2000), company: str(body.company, 200), title: str(body.title, 300), origin: str(body.origin, 2000) };
  if (!/^https?:\/\//i.test(posting.url)) return new Response("The posting URL must start with http:// or https://.", { status: 400 });
  try {
    const db = adminDb(), base = `users/${user.uid}`;
    const [wb, cands] = await Promise.all([
      db.doc(`${base}/workbook/sections`).get(),
      db.collection(`${base}/${CANDIDATES_COLLECTION}`).select("url", "company", "role", "source", "foundAt").get(),
    ]);
    // portals.yml's tracked_companies and data/scan-history.tsv, as upstream reads them, from Portals and the scan's candidates.
    const boards = scanInputFor((wb.data() ?? {}) as Workbook).boards.filter((b) => b.name && b.url);
    const portalsText = dump({ tracked_companies: boards.map((b) => ({ name: b.name, careers_url: /^https?:\/\//i.test(b.url) ? b.url : `https://${b.url}` })) });
    const cell = (v: unknown) => String(v ?? "").replace(/[\t\r\n]+/g, " ");
    const historyText = ["url\tfirst_seen\tportal\ttitle\tcompany\tstatus", ...cands.docs.map((d) => [d.get("url"), new Date(Number(d.get("foundAt")) || 0).toISOString().slice(0, 10), d.get("source"), d.get("role"), d.get("company"), "added"].map(cell).join("\t"))].join("\n");
    const r = (await confirmAtEmployer(posting, { portalsText, historyText })) as ConfirmResponse;
    return Response.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't check at the employer: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
