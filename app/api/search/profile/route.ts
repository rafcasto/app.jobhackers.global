import { requireUser, isResponse } from "@/lib/server/auth";
import { adminDb } from "@/lib/firebase/admin";
import { searchProfileFor } from "@/lib/server/searchProfile";
import { previewLines } from "@/lib/search/archetypes";
import type { ExpandedArchetype, SearchProfile } from "@/lib/search/expand";

export const runtime = "nodejs";
export const maxDuration = 30;

// The Compass page calls this after True North › Target roles (or Seniority, or Target industry) is saved: the archetypes
// text is read again if it changed — one Haiku call, cached in users/{uid}/extension/searchProfile — and the page gets
// the preview to show under the box. The extension's /me reads the same cache.

export interface SearchProfileResponse { archetypes: ExpandedArchetype[]; preview: string[]; source: SearchProfile["source"]; updatedAt: number; error?: string }

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  try {
    const workbook = (await adminDb().doc(`users/${user.uid}/workbook/sections`).get()).data() ?? {};
    const p = await searchProfileFor(user.uid, workbook as Record<string, Record<string, string> | undefined>, user.email);
    const out: SearchProfileResponse = { archetypes: p.archetypes, preview: previewLines(p.archetypes), source: p.source, updatedAt: p.updatedAt, ...(p.error ? { error: p.error } : {}) };
    console.info(JSON.stringify({ at: "search.profile", uid: user.uid, source: p.source, archetypes: p.archetypes.length }));
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't read your archetypes: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
