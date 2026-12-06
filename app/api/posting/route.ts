import { requireUser, isResponse } from "@/lib/server/auth";
import { fetchFailure, fetchPosting } from "@/lib/server/postingFetch";

export type { PostingFetch } from "@/lib/posting/posting";

export const runtime = "nodejs";
export const maxDuration = 60;

// Paste a URL, get the posting — career-ops' fetch-jd.mjs and check-liveness.mjs in one call (lib/server/postingFetch:
// the ATS API, else the page's JobPosting data, else its text, then the liveness verdict). Nothing is stored: the text
// goes back to the browser, which holds it until the member saves a row.

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;

  const body = await req.json().catch(() => null) as { url?: string } | null;
  const raw = (body?.url ?? "").trim();
  if (!raw) return new Response("Give me the posting's URL.", { status: 400 });
  try {
    return Response.json(await fetchPosting(raw));
  } catch (e) {
    const f = fetchFailure(e);
    return new Response(f.message, { status: f.status });
  }
}
