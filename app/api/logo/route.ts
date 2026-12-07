import type { NextRequest } from "next/server";
import { curatedCompanyDomain } from "@/lib/shell/careerops/company";
import { companyDomains } from "@/lib/shell/careerops/core/company-domains.mjs";
import { resolveLogo } from "@/lib/shell/careerops/core/logo-fetch.mjs";

export const runtime = "nodejs";

// career-ops' web /api/logo: a company name → a handful of likely domains (company-domains.mjs, with the curated map in
// company.ts) → the first real favicon from Google's tokenless service (logo-fetch.mjs's lookup) — all vendored
// verbatim. The browser never talks to Google; the server does. Upstream caches each answer on disk forever; here the
// CDN keeps it: a hit or a definite miss for a week, a failed lookup (timeout, 429, 5xx) not at all, so the next
// request asks again — the same rule. On any miss → 404, and the card shows its monogram.

const DOMAIN_RE = /^[a-z0-9.-]{1,253}\.[a-z]{2,}$/i;
const KEEP = "public, max-age=86400, s-maxage=604800";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const domain = (sp.get("domain") ?? "").trim().toLowerCase();
  const company = (sp.get("company") ?? "").trim().slice(0, 200);

  let candidates: string[];
  if (domain) {
    if (!DOMAIN_RE.test(domain) || domain.includes("..")) return new Response("bad domain", { status: 400 });
    candidates = [domain];
  } else if (company) {
    candidates = companyDomains(company, curatedCompanyDomain);
    if (candidates.length === 0) return new Response("no logo", { status: 404, headers: { "Cache-Control": KEEP } });
  } else {
    return new Response("need domain or company", { status: 400 });
  }

  const result = await resolveLogo(candidates);
  if (result.kind === "hit") return new Response(result.bytes, { status: 200, headers: { "Content-Type": "image/png", "Cache-Control": KEEP } });
  return new Response("no logo", { status: 404, headers: { "Cache-Control": result.kind === "miss" ? KEEP : "no-store" } });
}
