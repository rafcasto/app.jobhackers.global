import "server-only";
import { createHmac } from "node:crypto";
import { adminDb } from "../firebase/admin";
import { summarizeOutbound, type OutboundClick, type OutboundFrom, type OutboundReport } from "../access/outbound";

// `outboundClicks` — server-only, one line per click from the landing page to jobhackers.global. No cookie and no IP
// address is kept: the visitor is a keyed hash of address and browser, enough to tell repeat clicks from new people.

const DAY = 86_400_000, KEEP_DAYS = 90, MAX_ROWS = 20_000;
const col = () => adminDb().collection("outboundClicks");

export async function recordOutbound(from: OutboundFrom, h: Headers): Promise<void> {
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const visitor = createHmac("sha256", process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ?? "").update(`outbound|${ip}|${h.get("user-agent") ?? ""}`).digest("hex").slice(0, 32);
  const click: OutboundClick = { at: Date.now(), from, visitor };
  await col().add(click);
}

export async function outboundReport(days: number): Promise<OutboundReport> {
  const rows = (await col().where("at", ">=", Date.now() - days * DAY).orderBy("at", "desc").limit(MAX_ROWS).get()).docs.map((d) => d.data() as OutboundClick);
  return summarizeOutbound(rows, rows.length === MAX_ROWS);
}

/** Drop what is past the 90 days the Privacy Policy states, a batch at a time. */
export async function pruneOutbound(): Promise<void> {
  const old = await col().where("at", "<", Date.now() - KEEP_DAYS * DAY).limit(400).get();
  if (old.empty) return;
  const batch = adminDb().batch();
  for (const d of old.docs) batch.delete(d.ref);
  await batch.commit();
}
