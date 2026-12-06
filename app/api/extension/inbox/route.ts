import { after } from "next/server";
import { requireUser, isResponse } from "@/lib/server/auth";
import { triageMany } from "@/lib/server/triage";
import { adminDb } from "@/lib/firebase/admin";
import { CONTRACT_VERSION, INBOX_MAX_ITEMS, type InboxItem, type InboxRequest, type InboxResponse } from "@/lib/extension/contract";
import { normalizeUrl } from "@/lib/posting/capture";
import { applicationFromItem, eventForCapture, isIsoDay, urlKey } from "@/lib/extension/inbox";

export const runtime = "nodejs";
export const maxDuration = 120;

// Roles into the inbox — one from a posting, several from a listing — as Discover's "Inbox" writes them: a row in
// `discovered`, a line in the status ledger. Idempotent on the URL: a role already on the tracker (by normalised URL)
// is reported as existing, not duplicated, so a double-click or a second capture of the same page is harmless.

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function sanitise(raw: unknown): InboxItem | null {
  const r = raw as Partial<InboxItem> | null;
  if (!r || typeof r !== "object") return null;
  const url = normalizeUrl(str(r.url, 2000)); const title = str(r.title, 300);
  if (!url || !title) return null;
  const item: InboxItem = { url, title, company: str(r.company, 200), location: str(r.location, 200), postedAt: isIsoDay(r.postedAt) ? r.postedAt : null, text: str(r.text, 40_000) };
  const l = r.liveness as Partial<NonNullable<InboxItem["liveness"]>> | undefined;
  if (l && (l.result === "active" || l.result === "closed" || l.result === "uncertain")) item.liveness = { result: l.result, code: str(l.code, 60), evidence: str(l.evidence, 300) };
  return item;
}

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (isResponse(user)) return user;
  const body = (await req.json().catch(() => null)) as Partial<InboxRequest> | null;
  const items = (Array.isArray(body?.items) ? body.items : []).slice(0, INBOX_MAX_ITEMS).map(sanitise).filter((x): x is InboxItem => !!x);
  if (!items.length) return new Response("Nothing to add — each role needs a URL and a title.", { status: 400 });
  const today = isIsoDay(body?.today) ? body.today : new Date().toISOString().slice(0, 10);
  const via = body?.via === "share" ? "share" : "extension";

  const db = adminDb();
  try {
    const existingByKey = new Map<string, string>();
    for (const d of (await db.collection(`users/${user.uid}/applications`).select("url").get()).docs) { const u = d.get("url"); if (typeof u === "string" && u.trim()) existingByKey.set(urlKey(u), d.id); }

    const out: InboxResponse = { v: CONTRACT_VERSION, added: [], existing: [] };
    const batch = db.batch();
    const seen = new Set<string>();
    for (const item of items) {
      const key = urlKey(item.url);
      if (seen.has(key)) continue; seen.add(key);
      const have = existingByKey.get(key);
      if (have) { out.existing.push({ url: item.url, id: have }); continue; }
      const appRef = db.collection(`users/${user.uid}/applications`).doc();
      batch.set(appRef, applicationFromItem(item, today, Date.now(), via));
      batch.set(db.collection(`users/${user.uid}/statusEvents`).doc(), eventForCapture(appRef.id, item.url, today, Date.now(), via));
      out.added.push({ url: item.url, id: appRef.id });
    }
    if (out.added.length) await batch.commit();
    console.info(JSON.stringify({ at: "extension.inbox", uid: user.uid, via, added: out.added.length, existing: out.existing.length }));
    // career-ops' first pass on every new inbox row — after the answer goes back, so the popup never waits on the model.
    if (out.added.length) { const ids = out.added.map((a) => a.id); after(() => triageMany(user.uid, user.email, ids).then(() => undefined)); }
    return Response.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new Response(`Couldn't write to your tracker: ${e instanceof Error ? e.message : "unknown error"}`, { status: 500 });
  }
}
